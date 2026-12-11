-- Create the classroom and its canonical school link in one transaction.
create function rankup_ranking_internal.create_classroom_for_school(
  p_school uuid, p_grade text, p_period text, p_label text
) returns jsonb language plpgsql security definer set search_path = '' as $school_classroom$
declare
  canonical_name text;
  new_id uuid;
  actor uuid := auth.uid();
begin
  if actor is null or not rankup_ranking_internal.catalog_allowed() then
    raise exception 'Catalog administrator required' using errcode = '42501';
  end if;
  if p_school is null or p_grade is null or length(p_grade) not between 1 and 60 or p_grade <> btrim(p_grade)
    or p_period is null or p_period !~ '^[a-z0-9][a-z0-9_-]{0,39}$'
    or p_label is null or length(p_label) not between 1 and 60 or p_label <> btrim(p_label)
    or concat(p_grade,p_label) ~ '[[:cntrl:]]' then
    raise exception 'Invalid classroom data' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtext(p_grade),hashtext(p_period));
  select s.name into canonical_name from rankup_ranking_internal.schools s where s.id=p_school for share;
  if not found then raise exception 'School unavailable' using errcode='P0002'; end if;

  if not exists (select 1 from rankup_ranking_internal.catalog_drafts d
    join rankup_ranking_internal.plans p using (grade_label,period_key)
    where d.grade_label=p_grade and d.period_key=p_period and d.activated_at is not null) then
    raise exception 'Activated catalog plan required' using errcode='23514';
  end if;
  if exists (select 1 from public.rankup_classrooms c
    left join rankup_ranking_internal.classroom_schools l on l.classroom_id=c.id
    where c.grade_label=p_grade and c.period_key=p_period and lower(c.classroom_label)=lower(p_label)
      and (l.school_id=p_school or (l.school_id is null and lower(c.school_name)=lower(canonical_name)))) then
    raise exception 'Classroom already exists' using errcode='23505';
  end if;

  insert into public.rankup_classrooms(school_name,grade_label,classroom_label,period_key,accepting_requests)
    values(canonical_name,p_grade,p_label,p_period,false) returning id into new_id;
  insert into rankup_ranking_internal.managed_classrooms(classroom_id,created_by) values(new_id,actor);
  insert into rankup_ranking_internal.classroom_schools(classroom_id,school_id,linked_by) values(new_id,p_school,actor);
  return jsonb_build_object('id',new_id);
end;
$school_classroom$;

create function public.rankup_create_classroom_for_school(p_school uuid, p_grade text, p_period text, p_label text)
returns jsonb language sql security invoker set search_path = '' as $$
  select rankup_ranking_internal.create_classroom_for_school(p_school,p_grade,p_period,p_label);
$$;
revoke all on function rankup_ranking_internal.create_classroom_for_school(uuid,text,text,text),
  public.rankup_create_classroom_for_school(uuid,text,text,text) from public, anon, authenticated;
grant execute on function rankup_ranking_internal.create_classroom_for_school(uuid,text,text,text),
  public.rankup_create_classroom_for_school(uuid,text,text,text) to authenticated;
