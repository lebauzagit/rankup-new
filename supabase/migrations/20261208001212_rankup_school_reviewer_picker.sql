
-- School identity is canonical; schools with the same label never share candidates.
create function rankup_ranking_internal.school_reviewer_candidates(p_school uuid, p_classroom uuid)
returns table(id uuid, name text) language sql stable set search_path = '' as $$
  select u.id, profile.name
  from auth.users u
  join public.rankup_academic_roles ar on ar.account_id=u.id and ar.role='reviewer'
  left join lateral (
    select btrim(v.name) as name
    from (values (1,u.raw_user_meta_data->>'display_name'),(2,u.raw_user_meta_data->>'full_name'),
                 (3,u.raw_user_meta_data->>'name')) v(priority,name)
    where length(btrim(v.name)) between 2 and 120 and v.name !~ '[@[:cntrl:]]'
    order by v.priority limit 1
  ) profile on true
  where u.id <> auth.uid() and u.email_confirmed_at is not null and not u.is_anonymous
    and u.deleted_at is null and (u.banned_until is null or u.banned_until <= now())
    and exists (
      select 1 from public.rankup_classroom_reviewers r
      join rankup_ranking_internal.classroom_schools m on m.classroom_id=r.classroom_id
      join rankup_ranking_internal.managed_classrooms c on c.classroom_id=m.classroom_id
      where r.reviewer_id=u.id and m.school_id=p_school
    )
    and not exists (
      select 1 from public.rankup_classroom_reviewers r
      where r.classroom_id=p_classroom and r.reviewer_id=u.id
    );
$$;

create function rankup_ranking_internal.school_reviewers(p_classroom uuid, p_reviewer uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  school uuid;
begin
  if not rankup_ranking_internal.catalog_allowed() then
    raise exception 'Catalog administrator required' using errcode='42501';
  end if;
  if not exists (select 1 from rankup_ranking_internal.managed_classrooms where classroom_id=p_classroom) then
    raise exception 'Managed classroom not found' using errcode='P0002';
  end if;

  if p_reviewer is null then
    select school_id into school from rankup_ranking_internal.classroom_schools where classroom_id=p_classroom;
    return jsonb_build_object(
      'schoolLinked', school is not null,
      'reviewers', coalesce(
        (select jsonb_agg(to_jsonb(v) order by v.name nulls last,v.id)
          from rankup_ranking_internal.school_reviewer_candidates(school,p_classroom) v), '[]'::jsonb)
    );
  end if;

  select school_id into school from rankup_ranking_internal.classroom_schools
  where classroom_id=p_classroom for share;
  insert into public.rankup_classroom_reviewers(reviewer_id,classroom_id)
  select v.id,p_classroom from rankup_ranking_internal.school_reviewer_candidates(school,p_classroom) v
  where v.id=p_reviewer
  on conflict (reviewer_id,classroom_id) do nothing;
  if not found then raise exception 'School reviewer no longer available' using errcode='P0002'; end if;
  return jsonb_build_object('id',p_classroom);
end;
$$;

create function public.rankup_school_reviewers(p_classroom uuid, p_reviewer uuid default null)
returns jsonb language sql security invoker set search_path = '' as $$
  select rankup_ranking_internal.school_reviewers(p_classroom,p_reviewer);
$$;

revoke all on function rankup_ranking_internal.school_reviewer_candidates(uuid,uuid),
  rankup_ranking_internal.school_reviewers(uuid,uuid), public.rankup_school_reviewers(uuid,uuid)
  from public,anon,authenticated;
grant execute on function rankup_ranking_internal.school_reviewers(uuid,uuid),
  public.rankup_school_reviewers(uuid,uuid) to authenticated;
