-- RU-007: exactly one systematic assessment per month for newly activated plans.
-- Retain the existing ranking requirements for older plans and do not rewrite grades.
alter table rankup_ranking_internal.plans
  add column systematic_minimum smallint not null default 2
  check (systematic_minimum in (1, 2));

create or replace function rankup_ranking_internal.catalog_validate(p_plan jsonb, p_complete boolean)
returns void language plpgsql immutable set search_path = '' as $$
declare
  m jsonb; s jsonb; n jsonb;
  month_list text[] := array[]::text[];
  subject_list text[] := array[]::text[];
  label text;
begin
  if p_plan is null or jsonb_typeof(p_plan) <> 'object'
    or jsonb_typeof(p_plan->'months') is distinct from 'array'
    or jsonb_typeof(p_plan->'subjects') is distinct from 'array' then
    raise exception 'Invalid catalog plan' using errcode = '22023';
  end if;
  if jsonb_array_length(p_plan->'months') not between 1 and 12
    or jsonb_array_length(p_plan->'subjects') not between 1 and 20 then
    raise exception 'Invalid catalog plan size' using errcode = '22023';
  end if;
  for m in select value from jsonb_array_elements(p_plan->'months') loop
    label := m #>> '{}';
    if jsonb_typeof(m) <> 'string' or label !~ '^[1-9][0-9]{3}-(0[1-9]|1[0-2])$'
      or label = any(month_list) then
      raise exception 'Invalid or duplicate academic month' using errcode = '22023';
    end if;
    month_list := array_append(month_list, label);
  end loop;
  for s in select value from jsonb_array_elements(p_plan->'subjects') loop
    label := s->>'label';
    if jsonb_typeof(s) <> 'object' or jsonb_typeof(s->'label') is distinct from 'string'
      or length(label) not between 1 and 100 or label <> btrim(label)
      or label ~ '[[:cntrl:]]' or lower(label) = any(subject_list)
      or jsonb_typeof(s->'systematics') is distinct from 'array'
      or jsonb_typeof(s->'partials') is distinct from 'number'
      or jsonb_typeof(s->'final') is distinct from 'boolean' then
      raise exception 'Invalid or duplicate catalog subject' using errcode = '22023';
    end if;
    subject_list := array_append(subject_list, lower(label));
    if jsonb_array_length(s->'systematics') <> cardinality(month_list)
      or (s->>'partials') !~ '^[0-2]$' then
      raise exception 'Invalid catalog assessment count' using errcode = '22023';
    end if;
    for n in select value from jsonb_array_elements(s->'systematics') loop
      if jsonb_typeof(n) <> 'number' or n::text !~ '^[0-8]$' then
        raise exception 'Invalid systematic count' using errcode = '22023';
      end if;
      if p_complete and n::text <> '1' then
        raise exception 'Exactly one systematic per month is required' using errcode = '23514';
      end if;
    end loop;
    if p_complete and ((s->>'partials') = '0' or not (s->>'final')::boolean) then
      raise exception 'Each subject needs one or two partials and one final' using errcode = '23514';
    end if;
  end loop;
end;
$$;

create or replace function rankup_ranking_internal.catalog_manage(
  p_action text, p_grade text, p_period text, p_plan jsonb, p_revision integer
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  d rankup_ranking_internal.catalog_drafts%rowtype;
  subjects text[];
  months date[];
  s jsonb; i integer; j integer; count_i integer;
begin
  if not rankup_ranking_internal.catalog_allowed() then
    raise exception 'Catalog administrator required' using errcode = '42501';
  end if;
  if p_action = 'list' then
    return coalesce((select jsonb_agg(to_jsonb(v) order by v.saved_at desc, v.grade_label, v.period_key)
      from (select * from rankup_ranking_internal.catalog_drafts
        order by saved_at desc, grade_label, period_key limit 100) v), '[]'::jsonb);
  end if;
  if p_action is null or p_action not in ('save', 'activate')
    or p_grade is null or length(p_grade) not between 1 and 60 or p_grade <> btrim(p_grade)
    or p_grade ~ '[[:cntrl:]]'
    or p_period is null or p_period !~ '^[a-z0-9][a-z0-9_-]{0,39}$'
    or p_revision is null or p_revision < 0
    or (p_action = 'save' and (p_plan is null or octet_length(p_plan::text) > 32000)) then
    raise exception 'Invalid catalog request' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtext(p_grade), hashtext(p_period));
  select * into d from rankup_ranking_internal.catalog_drafts
    where grade_label = p_grade and period_key = p_period for update;
  if d.activated_at is not null
    or exists (select 1 from rankup_ranking_internal.plans where grade_label = p_grade and period_key = p_period)
    or exists (select 1 from public.rankup_exams where grade_label = p_grade and period_key = p_period)
    or exists (select 1 from public.rankup_classrooms where grade_label = p_grade and period_key = p_period) then
    raise exception 'This grade and period already have an academic catalog' using errcode = '23505';
  end if;
  if coalesce(d.revision, 0) <> p_revision or (p_action = 'activate' and p_revision = 0) then
    raise exception 'Catalog draft revision has changed' using errcode = '40001';
  end if;

  if p_action = 'save' then
    perform rankup_ranking_internal.catalog_validate(p_plan, false);
    insert into rankup_ranking_internal.catalog_drafts(grade_label, period_key, plan)
      values (p_grade, p_period, p_plan)
      on conflict (grade_label, period_key) do update
        set plan = excluded.plan, revision = catalog_drafts.revision + 1, saved_at = now()
      returning * into d;
    return to_jsonb(d);
  end if;

  perform rankup_ranking_internal.catalog_validate(d.plan, true);
  select array_agg(value->>'label' order by seq) into subjects
    from jsonb_array_elements(d.plan->'subjects') with ordinality as t(value,seq);
  select array_agg((value || '-01')::date order by seq) into months
    from jsonb_array_elements_text(d.plan->'months') with ordinality as t(value,seq);
  insert into rankup_ranking_internal.plans(grade_label, period_key, subjects, academic_months, systematic_minimum)
    values (p_grade, p_period, subjects, months, 1);

  for s in select value from jsonb_array_elements(d.plan->'subjects') loop
    for i in 1..cardinality(months) loop
      count_i := (s->'systematics'->>(i-1))::integer;
      for j in 1..count_i loop
        insert into public.rankup_exams(grade_label, period_key, subject_label, exam_label, max_score, ranking_kind, ranking_month)
          values(p_grade, p_period, s->>'label', 'Sistemática ' || to_char(months[i], 'YYYY-MM') || ' / ' || j, 20, 'systematic', months[i]);
      end loop;
    end loop;
    for j in 1..(s->>'partials')::integer loop
      insert into public.rankup_exams(grade_label, period_key, subject_label, exam_label, max_score, ranking_kind)
        values(p_grade, p_period, s->>'label', 'Control parcial ' || j, 100, 'partial');
    end loop;
    insert into public.rankup_exams(grade_label, period_key, subject_label, exam_label, max_score, ranking_kind)
      values(p_grade, p_period, s->>'label', 'Prueba final', 100, 'final');
  end loop;

  update rankup_ranking_internal.catalog_drafts
    set activated_at = now(), saved_at = now()
    where grade_label = p_grade and period_key = p_period
    returning * into d;
  return to_jsonb(d);
end;
$$;

create or replace function rankup_ranking_internal.classrooms_scored(p_grade text,p_period text,p_classrooms uuid[])
returns table (classroom_id uuid,alias text,score numeric)
language sql stable set search_path = '' as $scoring$
  with plan as (
    select p.grade_label, p.period_key, p.subjects, p.academic_months, p.systematic_minimum
    from rankup_ranking_internal.plans p
    where p.grade_label=p_grade and p.period_key=p_period
  ),
  exams as (
    select x.id, x.subject_label, x.ranking_kind, x.ranking_month, x.max_score
    from public.rankup_exams x join plan p using (grade_label, period_key)
  ),
  valid as (
    select p.* from plan p
    where cardinality(p.subjects) = (select count(distinct s) from unnest(p.subjects) s)
      and cardinality(p.academic_months) = (select count(distinct m) from unnest(p.academic_months) m)
      and not exists (select 1 from unnest(p.subjects) s where length(btrim(s)) not between 1 and 100)
      and not exists (select 1 from unnest(p.academic_months) m where extract(day from m) <> 1)
      and not exists (
        select 1 from exams x
        where x.ranking_kind is null or x.subject_label <> all(p.subjects)
          or (x.ranking_kind = 'systematic' and x.ranking_month <> all(p.academic_months))
      )
      and not exists (
        select 1 from unnest(p.subjects) s
        where (select count(*) from exams x where x.subject_label = s and x.ranking_kind = 'partial') not between 1 and 2
           or (select count(*) from exams x where x.subject_label = s and x.ranking_kind = 'final') <> 1
           or exists (
             select 1 from unnest(p.academic_months) m
             where (select count(*) from exams x
                    where x.subject_label = s and x.ranking_kind = 'systematic' and x.ranking_month = m) < p.systematic_minimum
           )
      )
  ),
  per_subject as (
    select e.id as enrollment_id, c.id as classroom_id, pref.alias, x.subject_label,
      avg(n.score) filter (where x.ranking_kind = 'systematic')
        + 0.3 * avg(n.score) filter (where x.ranking_kind = 'partial')
        + 0.5 * max(n.score) filter (where x.ranking_kind = 'final') as grade
    from valid p
    join public.rankup_classrooms c on c.id = any(p_classrooms) and c.grade_label = p.grade_label and c.period_key = p.period_key
    join public.rankup_enrollments e on e.classroom_id = c.id and e.period_key = p.period_key and e.status = 'approved'
    join public.rankup_ranking_preferences pref on pref.enrollment_id = e.id and pref.opted_in
    cross join exams x
    left join public.rankup_grade_submissions n
      on n.enrollment_id = e.id and n.exam_id = x.id and n.status = 'certified' and n.max_score = x.max_score
    group by e.id, c.id, pref.alias, x.subject_label
    having count(n.id) = count(*)
  ),
  totals as (
    select g.classroom_id, g.alias, round(avg(g.grade), 2) as score
    from per_subject g
    group by g.enrollment_id, g.classroom_id, g.alias
    having count(*) = (select cardinality(subjects) from valid)
  )
  select t.classroom_id,t.alias,t.score from totals t;
$scoring$;
