-- Assessment presentation is independent of ranking_kind and grade weights.
-- Preserve historical exam labels and grades. New rows record their format.
alter table public.rankup_exams add column assessment_format text
  check (assessment_format in ('exam', 'seminar', 'tickets', 'project', 'activity'));

create function rankup_ranking_internal.catalog_subject_key(p_label text)
returns text language sql immutable set search_path = '' as $subject_key$
  select lower(regexp_replace(translate(btrim(p_label),
    'ÁÉÍÓÚÜÑáéíóúüñ', 'AEIOUUNaeiouun'), '[[:space:]]+', ' ', 'g'));
$subject_key$;

create function rankup_ranking_internal.catalog_format_label(p_format text, p_partial boolean)
returns text language sql immutable set search_path = '' as $format_label$
  select case p_format
    when 'seminar' then 'Seminario integrador'
    when 'tickets' then 'Evaluación por boletas'
    when 'project' then 'Discusión de trabajo'
    when 'activity' then case when p_partial then 'Actividad parcial' else 'Actividad de cierre' end
    else case when p_partial then 'Control parcial' else 'Prueba final' end end;
$format_label$;

revoke all on function rankup_ranking_internal.catalog_subject_key(text),
  rankup_ranking_internal.catalog_format_label(text, boolean) from public, anon, authenticated;

-- One grade is captured and certified for a shared final seminar.
-- Secondary rows are slots for the internal score calculation, not student tasks.
alter table public.rankup_exams
  add column shared_source_id uuid references public.rankup_exams(id),
  add column shared_subjects text[],
  add constraint rankup_shared_assessment_shape check (
    (shared_source_id is null and shared_subjects is null) or
    (ranking_kind is not distinct from 'final' and assessment_format is not distinct from 'seminar'
      and ((shared_source_id is not null and shared_source_id <> id and shared_subjects is null)
        or (shared_source_id is null and shared_subjects is not null
            and cardinality(shared_subjects) between 2 and 20 and subject_label = any(shared_subjects))))
  );
create index rankup_exam_shared_source on public.rankup_exams(shared_source_id) where shared_source_id is not null;

create policy rankup_hide_shared_assessment_slots on public.rankup_exams
  as restrictive for select to authenticated using (shared_source_id is null);

create function rankup_ranking_internal.catalog_validate_final_seminars(p_plan jsonb)
returns void language plpgsql immutable set search_path = '' as $validate_seminars$
declare
  g jsonb; member jsonb; label text; subject text;
  seen_subjects text[] := array[]::text[];
  seen_labels text[] := array[]::text[];
begin
  if not (p_plan ? 'finalSeminars') then return; end if;
  if jsonb_typeof(p_plan->'finalSeminars') is distinct from 'array' then
    raise exception 'Invalid shared seminars' using errcode = '22023';
  end if;
  if jsonb_array_length(p_plan->'finalSeminars') > 10 then
    raise exception 'Too many shared seminars' using errcode = '22023';
  end if;
  for g in select value from jsonb_array_elements(p_plan->'finalSeminars') loop
    label := g->>'label';
    if jsonb_typeof(g) <> 'object' or (g - array['label','subjects']) <> '{}'::jsonb
      or jsonb_typeof(g->'label') is distinct from 'string' or length(label) not between 1 and 80
      or label <> btrim(label) or label ~ '[[:cntrl:]]' or lower(label) = any(seen_labels)
      or jsonb_typeof(g->'subjects') is distinct from 'array' then
      raise exception 'Invalid or duplicate shared seminar' using errcode = '22023';
    end if;
    seen_labels := array_append(seen_labels, lower(label));
    if jsonb_array_length(g->'subjects') not between 2 and 20 then
      raise exception 'A shared seminar needs at least two subjects' using errcode = '22023';
    end if;
    for member in select value from jsonb_array_elements(g->'subjects') loop
      subject := member #>> '{}';
      if jsonb_typeof(member) <> 'string' or subject = any(seen_subjects) or not exists (
        select 1 from jsonb_array_elements(p_plan->'subjects') s
        where s->>'label' = subject and s->>'finalFormat' = 'seminar' and (s->>'final')::boolean
      ) then
        raise exception 'A subject may use one compatible shared closure only' using errcode = '22023';
      end if;
      seen_subjects := array_append(seen_subjects, subject);
    end loop;
  end loop;
end;
$validate_seminars$;
revoke all on function rankup_ranking_internal.catalog_validate_final_seminars(jsonb) from public, anon, authenticated;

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
    if (s ? 'partialFormat' and (jsonb_typeof(s->'partialFormat') is distinct from 'string'
         or (s->>'partialFormat') not in ('exam', 'seminar', 'tickets', 'project', 'activity')))
      or (s ? 'finalFormat' and (jsonb_typeof(s->'finalFormat') is distinct from 'string'
         or (s->>'finalFormat') not in ('exam', 'seminar', 'tickets', 'project', 'activity'))) then
      raise exception 'Invalid assessment format' using errcode = '22023';
    end if;
    if rankup_ranking_internal.catalog_subject_key(label) in ('matematica','matematicas','espanol','historia')
      and (coalesce(s->>'finalFormat','exam') <> 'exam' or coalesce(s->>'partialFormat','exam') <> 'exam') then
      raise exception 'Prioritized subjects require a partial control and a final exam' using errcode = '23514';
    end if;
    if rankup_ranking_internal.catalog_subject_key(label) = 'educacion fisica'
      and (coalesce(s->>'partialFormat','activity') <> 'activity' or coalesce(s->>'finalFormat','activity') <> 'activity') then
      raise exception 'Physical education uses performance activities' using errcode = '23514';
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
    if p_complete and ((s->>'partials')::integer <> ceil(cardinality(month_list) / 6.0)::integer or not (s->>'final')::boolean) then
      raise exception 'Each subject needs one partial per block of up to six academic months and one final' using errcode = '23514';
    end if;
  end loop;
  perform rankup_ranking_internal.catalog_validate_final_seminars(p_plan);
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
  physical boolean; partial_format text; final_format text;
  seminar jsonb; seminar_subjects text[]; source_exam uuid;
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
    physical := rankup_ranking_internal.catalog_subject_key(s->>'label') = 'educacion fisica';
    partial_format := coalesce(s->>'partialFormat', case when physical then 'activity' else 'exam' end);
    final_format := coalesce(s->>'finalFormat', case when physical then 'activity' else 'exam' end);
    for i in 1..cardinality(months) loop
      count_i := (s->'systematics'->>(i-1))::integer;
      for j in 1..count_i loop
        insert into public.rankup_exams(grade_label, period_key, subject_label, exam_label, max_score, ranking_kind, ranking_month, assessment_format)
          values(p_grade, p_period, s->>'label', (case when physical then 'Actividad mensual ' else 'Sistemática ' end) || to_char(months[i], 'YYYY-MM') || ' / ' || j, 20, 'systematic', months[i], case when physical then 'activity' end);
      end loop;
    end loop;
    for j in 1..(s->>'partials')::integer loop
      insert into public.rankup_exams(grade_label, period_key, subject_label, exam_label, max_score, ranking_kind, assessment_format)
        values(p_grade, p_period, s->>'label', rankup_ranking_internal.catalog_format_label(partial_format, true) || ' ' || j, 100, 'partial', partial_format);
    end loop;
    insert into public.rankup_exams(grade_label, period_key, subject_label, exam_label, max_score, ranking_kind, assessment_format)
      values(p_grade, p_period, s->>'label', rankup_ranking_internal.catalog_format_label(final_format, false), 100, 'final', final_format);
  end loop;

  for seminar in select value from jsonb_array_elements(coalesce(d.plan->'finalSeminars','[]'::jsonb)) loop
    select array_agg(value order by seq) into seminar_subjects
      from jsonb_array_elements_text(seminar->'subjects') with ordinality as members(value,seq);

    update public.rankup_exams set shared_subjects = seminar_subjects, exam_label = 'Seminario: ' || (seminar->>'label')
      where grade_label = p_grade and period_key = p_period and ranking_kind = 'final'
        and subject_label = seminar_subjects[1]
      returning id into strict source_exam;

    update public.rankup_exams set shared_source_id = source_exam
      where grade_label = p_grade and period_key = p_period and ranking_kind = 'final'
        and subject_label = any(seminar_subjects) and id <> source_exam;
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
    select x.id, x.shared_source_id, x.subject_label, x.ranking_kind, x.ranking_month, x.max_score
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
      on n.enrollment_id = e.id and n.exam_id = coalesce(x.shared_source_id, x.id) and n.status = 'certified' and n.max_score = x.max_score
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
