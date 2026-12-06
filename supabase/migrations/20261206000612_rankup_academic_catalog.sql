-- Academic catalog editor: new cohorts only, no ranking publication.
create table rankup_ranking_internal.catalog_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

create table rankup_ranking_internal.catalog_drafts (
  grade_label text not null,
  period_key text not null,
  plan jsonb not null,
  revision integer not null default 1,
  saved_at timestamptz not null default now(),
  activated_at timestamptz,
  primary key (grade_label, period_key)
);

alter table rankup_ranking_internal.catalog_admins enable row level security;
alter table rankup_ranking_internal.catalog_drafts enable row level security;
revoke all on rankup_ranking_internal.catalog_admins, rankup_ranking_internal.catalog_drafts from public, anon, authenticated;

create function rankup_ranking_internal.catalog_allowed()
returns boolean language sql stable security definer set search_path = '' as $$
  select (select auth.uid()) is not null and exists (
    select 1 from rankup_ranking_internal.catalog_admins a where a.user_id = (select auth.uid())
  );
$$;

-- Check shape and bounds even when the RPC is called without the web form.
-- An incomplete plan is a valid draft, but cannot be activated.
create function rankup_ranking_internal.catalog_validate(p_plan jsonb, p_complete boolean)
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
      if p_complete and n::text in ('0', '1') then
        raise exception 'At least two systematics per month are required' using errcode = '23514';
      end if;
    end loop;
    if p_complete and ((s->>'partials') = '0' or not (s->>'final')::boolean) then
      raise exception 'Each subject needs one or two partials and one final' using errcode = '23514';
    end if;
  end loop;
end;
$$;

create function rankup_ranking_internal.catalog_manage(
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
  insert into rankup_ranking_internal.plans(grade_label, period_key, subjects, academic_months)
    values (p_grade, p_period, subjects, months);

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

create function public.rankup_catalog_allowed()
returns boolean language sql stable security invoker set search_path = '' as $$
  select rankup_ranking_internal.catalog_allowed();
$$;

create function public.rankup_catalog_manage(
  p_action text, p_grade text default null, p_period text default null,
  p_plan jsonb default null, p_revision integer default null
) returns jsonb language sql security invoker set search_path = '' as $$
  select rankup_ranking_internal.catalog_manage(p_action, p_grade, p_period, p_plan, p_revision);
$$;

revoke all on function rankup_ranking_internal.catalog_validate(jsonb, boolean),
  rankup_ranking_internal.catalog_allowed(), public.rankup_catalog_allowed(),
  rankup_ranking_internal.catalog_manage(text, text, text, jsonb, integer),
  public.rankup_catalog_manage(text, text, text, jsonb, integer) from public, anon, authenticated;
grant execute on function rankup_ranking_internal.catalog_allowed(), public.rankup_catalog_allowed(),
  rankup_ranking_internal.catalog_manage(text, text, text, jsonb, integer),
  public.rankup_catalog_manage(text, text, text, jsonb, integer) to authenticated;
