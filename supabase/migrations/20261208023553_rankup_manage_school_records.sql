-- Keep the existing administrator RPC and UUIDs. Never cascade a school deletion.
create function rankup_ranking_internal.territorial_school_in_use(target_school uuid)
returns boolean language sql stable security invoker set search_path = '' as $$
  select exists(select 1 from rankup_ranking_internal.classroom_schools where school_id=target_school)
      or exists(select 1 from rankup_ranking_internal.annual_classrooms where school_id=target_school)
      or exists(select 1 from rankup_ranking_internal.school_reviewer_invitations where school_id=target_school);
$$;
revoke all on function rankup_ranking_internal.territorial_school_in_use(uuid) from public, anon, authenticated;

create or replace function rankup_ranking_internal.manage_territorial_catalog(p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $rankup_geo$
declare
  new_id uuid;
  classroom uuid;
  school uuid;
  previous_school uuid;
  classroom_name text;
  canonical_name text;
  registered_school jsonb;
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
          select s.id,s.municipality_id,s.school_code,s.name,s.source_reference,
            (select count(*) from rankup_ranking_internal.classroom_schools l where l.school_id=s.id) as linked_classroom_count,
            rankup_ranking_internal.territorial_school_in_use(s.id) as in_use
          from rankup_ranking_internal.schools s order by s.name,s.school_code,s.id limit 500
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
  if p_action = 'edit_school' then
    update rankup_ranking_internal.schools
    set name=btrim(p_data->>'name'), school_code=upper(btrim(p_data->>'schoolCode')),
      source_reference=btrim(p_data->>'source')
    where id=(p_data->>'schoolId')::uuid returning id into new_id;
    if not found then raise exception 'School unavailable' using errcode='P0002'; end if;
    return jsonb_build_object('id',new_id);
  end if;
  if p_action = 'delete_school' then
    if p_data->'confirmed' is distinct from 'true'::jsonb then
      raise exception 'Explicit confirmation required' using errcode='22023';
    end if;
    school := (p_data->>'schoolId')::uuid;
    perform 1 from rankup_ranking_internal.schools s where s.id=school for update;
    if not found then raise exception 'School unavailable' using errcode='P0002'; end if;
    if rankup_ranking_internal.territorial_school_in_use(school) then
      raise exception 'School is in use' using errcode='23503';
    end if;
    delete from rankup_ranking_internal.schools where id=school returning id into new_id;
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
  select s.name, jsonb_build_object('schoolCode',s.school_code,'municipalityId',s.municipality_id)
    into canonical_name,registered_school
  from rankup_ranking_internal.schools s where s.id=school;
  if not found then raise exception 'School unavailable' using errcode='P0002'; end if;
  if lower(btrim(classroom_name)) is distinct from lower(btrim(canonical_name))
    and p_data->'verifiedSchool' is distinct from registered_school then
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
