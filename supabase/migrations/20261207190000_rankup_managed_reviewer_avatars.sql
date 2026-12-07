-- Only catalog administrators can list identities and access private avatars of
-- active reviewers assigned to managed classrooms.
create function rankup_ranking_internal.managed_classroom_reviewer(p_user uuid)
returns boolean language sql stable set search_path = '' as $$
  select exists (
    select 1 from public.rankup_classroom_reviewers r
    join rankup_ranking_internal.managed_classrooms m on m.classroom_id = r.classroom_id
    join auth.users u on u.id = r.reviewer_id
    where r.reviewer_id = p_user
      and u.email_confirmed_at is not null and not u.is_anonymous and u.deleted_at is null
      and (u.banned_until is null or u.banned_until <= now())
  );
$$;

create function rankup_ranking_internal.may_read_managed_reviewer_avatar(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select case
    when rankup_ranking_internal.catalog_allowed()
      and p_name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/avatar$'
    then rankup_ranking_internal.managed_classroom_reviewer(split_part(p_name, '/', 1)::uuid)
    else false
  end;
$$;

create policy rankup_catalog_read_managed_reviewer_avatar on storage.objects for select to authenticated
  using (bucket_id = 'rankup-avatars' and rankup_ranking_internal.may_read_managed_reviewer_avatar(name));

create function rankup_ranking_internal.list_classrooms_with_reviewers()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  existing jsonb;
begin
  existing := rankup_ranking_internal.manage_classrooms('list',null,null,null,null,null,null,false);
  return jsonb_set(existing, '{classrooms}', coalesce((
    select jsonb_agg(c.room || jsonb_build_object('reviewers', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', u.id, 'name', profile.name, 'has_avatar', a.name is not null
      ) order by profile.name nulls last, u.id), '[]'::jsonb)
      from public.rankup_classroom_reviewers r
      join auth.users u on u.id = r.reviewer_id
      left join storage.objects a on a.bucket_id = 'rankup-avatars' and a.name = u.id::text || '/avatar'
      left join lateral (
        select btrim(v.name) as name from (
          values (1, u.raw_user_meta_data->>'display_name'), (2, u.raw_user_meta_data->>'full_name'),
                 (3, u.raw_user_meta_data->>'name')
        ) as v(priority, name)
        where length(btrim(v.name)) between 2 and 120 and v.name !~ '[@[:cntrl:]]'
        order by v.priority limit 1
      ) profile on true
      where r.classroom_id = (c.room->>'id')::uuid
        and u.email_confirmed_at is not null and not u.is_anonymous and u.deleted_at is null
        and (u.banned_until is null or u.banned_until <= now())
    )) order by c.ordinality)
    from jsonb_array_elements(existing->'classrooms') with ordinality as c(room, ordinality)
  ), '[]'::jsonb));
end;
$$;

create or replace function public.rankup_manage_classrooms(
  p_action text, p_grade text default null, p_period text default null, p_school text default null,
  p_label text default null, p_classroom uuid default null, p_reviewer_email text default null, p_open boolean default null
) returns jsonb language sql security invoker set search_path = '' as $$
  select case when p_action = 'list' then rankup_ranking_internal.list_classrooms_with_reviewers()
    else rankup_ranking_internal.manage_classrooms(p_action,p_grade,p_period,p_school,p_label,p_classroom,p_reviewer_email,p_open)
  end;
$$;

revoke all on function rankup_ranking_internal.managed_classroom_reviewer(uuid),
  rankup_ranking_internal.may_read_managed_reviewer_avatar(text),
  rankup_ranking_internal.list_classrooms_with_reviewers() from public, anon, authenticated;
grant execute on function rankup_ranking_internal.may_read_managed_reviewer_avatar(text),
  rankup_ranking_internal.list_classrooms_with_reviewers() to authenticated;
