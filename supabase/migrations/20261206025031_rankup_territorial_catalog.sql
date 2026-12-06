-- Records are explicitly added by the catalog administrator, never inferred from classroom names.
create table rankup_ranking_internal.municipalities (
  id uuid primary key default gen_random_uuid(),
  country_code text not null check (country_code ~ '^[A-Z]{2}$'),
  region_code text not null check (region_code ~ '^[A-Z0-9][A-Z0-9._-]{0,29}$'),
  region_name text not null check (length(btrim(region_name)) between 1 and 100),
  municipality_code text not null check (municipality_code ~ '^[A-Z0-9][A-Z0-9._-]{0,29}$'),
  name text not null check (length(btrim(name)) between 1 and 120),
  source_reference text not null check (length(btrim(source_reference)) between 3 and 350),
  recorded_by uuid references auth.users(id) on delete set null,
  recorded_at timestamptz not null default now(),
  unique (country_code,region_code,municipality_code)
);

create table rankup_ranking_internal.schools (
  id uuid primary key default gen_random_uuid(),
  municipality_id uuid not null references rankup_ranking_internal.municipalities(id),
  school_code text not null check (school_code ~ '^[A-Z0-9][A-Z0-9._-]{0,39}$'),
  name text not null check (length(btrim(name)) between 1 and 160),
  source_reference text not null check (length(btrim(source_reference)) between 3 and 350),
  recorded_by uuid references auth.users(id) on delete set null,
  recorded_at timestamptz not null default now(),
  unique (municipality_id,school_code)
);

create table rankup_ranking_internal.classroom_schools (
  classroom_id uuid primary key references rankup_ranking_internal.managed_classrooms(classroom_id),
  school_id uuid not null references rankup_ranking_internal.schools(id),
  linked_by uuid references auth.users(id) on delete set null,
  linked_at timestamptz not null default now()
);
create index rankup_classrooms_by_canonical_school on rankup_ranking_internal.classroom_schools(school_id);

alter table rankup_ranking_internal.municipalities enable row level security;
alter table rankup_ranking_internal.schools enable row level security;
alter table rankup_ranking_internal.classroom_schools enable row level security;
revoke all on rankup_ranking_internal.municipalities, rankup_ranking_internal.schools,
  rankup_ranking_internal.classroom_schools from public, anon, authenticated;

create function rankup_ranking_internal.manage_territorial_catalog(p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $rankup_geo$
declare
  new_id uuid;
  classroom uuid;
  school uuid;
  previous_school uuid;
  classroom_name text;
  canonical_name text;
begin
  if not rankup_ranking_internal.catalog_allowed() then
    raise exception 'Catalog administrator required' using errcode = '42501';
  end if;
  if p_action = 'list' then
    return jsonb_build_object(
      'municipalities',coalesce((
        select jsonb_agg(to_jsonb(x) order by x.country_code,x.region_name,x.name,x.municipality_code) from (
          select id,country_code,region_code,region_name,municipality_code,name,source_reference
          from rankup_ranking_internal.municipalities
          order by country_code,region_name,name,municipality_code limit 500
        ) x
      ),'[]'::jsonb),
      'schools',coalesce((
        select jsonb_agg(to_jsonb(x) order by x.name,x.school_code,x.id) from (
          select id,municipality_id,school_code,name,source_reference
          from rankup_ranking_internal.schools order by name,school_code,id limit 500
        ) x
      ),'[]'::jsonb),
      'classrooms',coalesce((
        select jsonb_agg(to_jsonb(x) order by x.school_name,x.grade_label,x.classroom_label,x.id) from (
          select c.id,c.school_name,c.grade_label,c.classroom_label,c.period_key,l.school_id
          from public.rankup_classrooms c
          join rankup_ranking_internal.managed_classrooms m on m.classroom_id=c.id
          left join rankup_ranking_internal.classroom_schools l on l.classroom_id=c.id
          order by c.school_name,c.grade_label,c.classroom_label,c.id limit 500
        ) x
      ),'[]'::jsonb)
    );
  end if;

  if p_data is null or jsonb_typeof(p_data) <> 'object' then
    raise exception 'Invalid territorial data' using errcode='22023';
  end if;
  if p_action = 'municipality' then
    insert into rankup_ranking_internal.municipalities(
      country_code,region_code,region_name,municipality_code,name,source_reference,recorded_by
    ) values(
      upper(btrim(p_data->>'country')),upper(btrim(p_data->>'regionCode')),btrim(p_data->>'region'),
      upper(btrim(p_data->>'municipalityCode')),btrim(p_data->>'name'),btrim(p_data->>'source'),auth.uid()
    ) returning id into new_id;
    return jsonb_build_object('id',new_id);
  end if;
  if p_action = 'school' then
    insert into rankup_ranking_internal.schools(municipality_id,school_code,name,source_reference,recorded_by)
    values((p_data->>'municipalityId')::uuid,upper(btrim(p_data->>'schoolCode')),
      btrim(p_data->>'name'),btrim(p_data->>'source'),auth.uid())
    returning id into new_id;
    return jsonb_build_object('id',new_id);
  end if;
  if p_action is distinct from 'link' or p_data->'confirmed' is distinct from 'true'::jsonb then
    raise exception 'Explicit confirmation required' using errcode='22023';
  end if;
  classroom := (p_data->>'classroomId')::uuid;
  school := (p_data->>'schoolId')::uuid;
  select c.school_name into classroom_name
  from public.rankup_classrooms c join rankup_ranking_internal.managed_classrooms m on m.classroom_id=c.id
  where c.id=classroom for update of c;
  if not found then raise exception 'Managed classroom unavailable' using errcode='P0002'; end if;
  select s.name into canonical_name from rankup_ranking_internal.schools s where s.id=school;
  if not found then raise exception 'School unavailable' using errcode='P0002'; end if;
  if lower(btrim(classroom_name)) is distinct from lower(btrim(canonical_name)) then
    raise exception 'Canonical name does not match the recorded classroom school' using errcode='23514';
  end if;
  select l.school_id into previous_school from rankup_ranking_internal.classroom_schools l where l.classroom_id=classroom;
  if previous_school is not null and previous_school<>school then
    raise exception 'Classroom is already linked to another school' using errcode='23505';
  end if;
  insert into rankup_ranking_internal.classroom_schools(classroom_id,school_id,linked_by)
  values(classroom,school,auth.uid()) on conflict (classroom_id) do nothing;
  return jsonb_build_object('id',classroom);
end;
$rankup_geo$;
revoke all on function rankup_ranking_internal.manage_territorial_catalog(text,jsonb) from public, anon, authenticated;
grant execute on function rankup_ranking_internal.manage_territorial_catalog(text,jsonb) to authenticated;

create function public.rankup_manage_territorial_catalog(p_action text,p_data jsonb default '{}'::jsonb)
returns jsonb language sql security invoker set search_path = '' as $rankup_geo$
  select rankup_ranking_internal.manage_territorial_catalog(p_action,p_data);
$rankup_geo$;
revoke all on function public.rankup_manage_territorial_catalog(text,jsonb) from public, anon, authenticated;
grant execute on function public.rankup_manage_territorial_catalog(text,jsonb) to authenticated;
