-- A capture period is an academic checkpoint, independent of ranking cycles.
-- Existing activated plans and their exams are deliberately left unchanged.
create table public.rankup_capture_periods (
  id uuid primary key default gen_random_uuid(),
  grade_label text not null,
  period_key text not null,
  key text not null,
  label text not null,
  kind text not null check (kind in ('systematic','partial','final')),
  ranking_month date,
  ordinal integer,
  coverage_start date not null,
  coverage_end date not null,
  capture_date date not null,
  sequence integer not null check (sequence between 1 and 10),
  unique(grade_label,period_key,key),
  unique(grade_label,period_key,sequence),
  check (coverage_end >= coverage_start and capture_date >= coverage_start)
);
alter table public.rankup_capture_periods enable row level security;
revoke all on public.rankup_capture_periods from public,anon,authenticated;
grant select on public.rankup_capture_periods to authenticated;
create policy rankup_read_capture_periods on public.rankup_capture_periods
  for select to authenticated using (true);
alter table public.rankup_exams add column capture_period_id uuid references public.rankup_capture_periods(id);
create index rankup_exams_capture_period on public.rankup_exams(capture_period_id) where capture_period_id is not null;

create function rankup_ranking_internal.annual_capture_periods(p_months jsonb)
returns table (key text,label text,kind text,ranking_month date,ordinal integer,
  coverage_start date,coverage_end date,capture_date date,sequence integer)
language plpgsql immutable set search_path = '' as $$
declare
  y integer;
begin
  if jsonb_typeof(p_months) is distinct from 'array' or jsonb_array_length(p_months) <> 10 then
    raise exception 'Capture calendar requires an annual course' using errcode='22023';
  end if;
  y := left(p_months->>0,4)::integer;
  if p_months is distinct from rankup_ranking_internal.academic_course_months('curso-'||y||'-'||(y+1)) then
    raise exception 'Capture calendar requires September through June' using errcode='23514';
  end if;
  return query
    select 'systematic-'||to_char(m.d,'YYYY-MM'),
      'Sistemáticas de '||(array['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'])[extract(month from m.d)::integer]||' '||extract(year from m.d)::integer,
      'systematic'::text,m.d,null::integer,m.d,(m.d+interval '1 month - 1 day')::date,
      (m.d+interval '1 month - 1 day')::date,m.seq
    from (values (make_date(y,9,1),1),(make_date(y,10,1),2),(make_date(y,11,1),3),
      (make_date(y+1,1,1),5),(make_date(y+1,2,1),6),(make_date(y+1,3,1),7),(make_date(y+1,5,1),9)) m(d,seq)
    union all select 'partial-1','Primer parcial','partial',null::date,1,make_date(y,9,1),make_date(y,12,31),make_date(y,12,21),4
    union all select 'partial-2','Segundo parcial','partial',null::date,2,make_date(y+1,1,1),make_date(y+1,4,30),make_date(y+1,4,21),8
    union all select 'final','Evaluaciones finales','final',null::date,null::integer,make_date(y+1,5,1),make_date(y+1,6,30),make_date(y+1,7,5),10
    order by 9;
end;
$$;
revoke all on function rankup_ranking_internal.annual_capture_periods(jsonb) from public,anon,authenticated;

create function rankup_ranking_internal.validate_capture_dates(p_plan jsonb)
returns void language plpgsql immutable set search_path = '' as $$
declare
  p record; d date; previous_date date; entry jsonb;
begin
  if not (p_plan ? 'captureDates') then return; end if;
  if jsonb_typeof(p_plan->'captureDates') is distinct from 'array'
    or jsonb_array_length(p_plan->'captureDates') <> 10 then
    raise exception 'Ten capture dates are required' using errcode='22023';
  end if;
  for entry in select value from jsonb_array_elements(p_plan->'captureDates') loop
    if jsonb_typeof(entry) is distinct from 'object' or entry - array['key','date'] <> '{}'::jsonb
      or jsonb_typeof(entry->'key') is distinct from 'string' or jsonb_typeof(entry->'date') is distinct from 'string'
      or (entry->>'date') !~ '^[1-9][0-9]{3}-[0-9]{2}-[0-9]{2}$' then
      raise exception 'Invalid capture date' using errcode='22023';
    end if;
    -- A date cast rejects impossible dates, rather than rolling into another month.
    d := (entry->>'date')::date;
  end loop;
  for p in select * from rankup_ranking_internal.annual_capture_periods(p_plan->'months') loop
    if (select count(*) from jsonb_array_elements(p_plan->'captureDates') x where x->>'key'=p.key) <> 1 then
      raise exception 'Missing or repeated capture period' using errcode='22023';
    end if;
    select (x->>'date')::date into d from jsonb_array_elements(p_plan->'captureDates') x where x->>'key'=p.key;
    if d < p.coverage_start or d < previous_date
      or d > make_date(left(p_plan->'months'->>0,4)::integer+1,8,31) then
      raise exception 'Invalid capture date order or course' using errcode='23514';
    end if;
    previous_date := d;
  end loop;
end;
$$;
revoke all on function rankup_ranking_internal.validate_capture_dates(jsonb) from public,anon,authenticated;
create or replace function rankup_ranking_internal.catalog_validate(p_plan jsonb, p_complete boolean)
returns void language plpgsql immutable set search_path = '' as $$
declare
  m jsonb; s jsonb; n jsonb; idx integer; expected integer;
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
  perform rankup_ranking_internal.validate_capture_dates(p_plan);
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
    idx := 0;
    for n in select value from jsonb_array_elements(s->'systematics') loop
      idx := idx + 1;
      expected := case when p_plan ? 'captureDates' and right(month_list[idx],2) in ('12','04','06') then 0 else 1 end;
      if jsonb_typeof(n) <> 'number' or n::text !~ '^[0-8]$' then
        raise exception 'Invalid systematic count' using errcode = '22023';
      end if;
      if p_complete and n::text <> expected::text then
        raise exception 'Systematics must match the capture calendar' using errcode = '23514';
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
  if d.plan ? 'captureDates' then
    insert into public.rankup_capture_periods(grade_label,period_key,key,label,kind,ranking_month,ordinal,coverage_start,coverage_end,capture_date,sequence)
    select p_grade,p_period,c.key,c.label,c.kind,c.ranking_month,c.ordinal,c.coverage_start,c.coverage_end,(x->>'date')::date,c.sequence
    from rankup_ranking_internal.annual_capture_periods(d.plan->'months') c
    join jsonb_array_elements(d.plan->'captureDates') x on x->>'key'=c.key;
  end if;
  insert into rankup_ranking_internal.plans(grade_label, period_key, subjects, academic_months, systematic_minimum)
    values (p_grade, p_period, subjects,
      case when d.plan ? 'captureDates' then
        array(select ranking_month from rankup_ranking_internal.annual_capture_periods(d.plan->'months') where kind='systematic' order by sequence)
      else months end, 1);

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

  if d.plan ? 'captureDates' then
    update public.rankup_exams x set capture_period_id=c.id
      from public.rankup_capture_periods c
      where x.grade_label=p_grade and x.period_key=p_period and c.grade_label=p_grade and c.period_key=p_period
        and x.ranking_kind=c.kind and (
          (c.kind='systematic' and x.ranking_month=c.ranking_month)
          or (c.kind='partial' and substring(x.exam_label from ' ([12])$')::integer=c.ordinal)
          or c.kind='final');
  end if;
  update rankup_ranking_internal.catalog_drafts
    set activated_at = now(), saved_at = now()
    where grade_label = p_grade and period_key = p_period
    returning * into d;
  return to_jsonb(d);
end;
$$;
