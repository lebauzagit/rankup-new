alter table rankup_ranking_internal.school_reviewer_invitations
  add column cancelled_at timestamptz,
  add column cancelled_by uuid references auth.users(id) on delete set null;

create table rankup_ranking_internal.school_reviewer_access_removals (
  school_id uuid not null references rankup_ranking_internal.schools(id),
  reviewer_id uuid not null references auth.users(id) on delete cascade,
  removed_by uuid references auth.users(id) on delete set null,
  removed_at timestamptz not null default now(),
  classrooms uuid[] not null,
  primary key(school_id, reviewer_id)
);
alter table rankup_ranking_internal.school_reviewer_access_removals enable row level security;
revoke all on rankup_ranking_internal.school_reviewer_access_removals from public, anon, authenticated;

create function rankup_ranking_internal.pending_school_reviewer_invitations(p_school uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not rankup_ranking_internal.catalog_allowed() then
    raise exception 'Catalog administrator required' using errcode='42501';
  end if;
  if not exists(select 1 from rankup_ranking_internal.schools where id=p_school) then
    raise exception 'School not found' using errcode='P0002';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', i.account_id, 'email', i.invited_email,
      'expiresAt', i.expires_at, 'expired', i.expires_at<=now()) order by i.expires_at desc, i.account_id)
    from (
      select account_id, invited_email, expires_at
      from rankup_ranking_internal.school_reviewer_invitations
      where school_id=p_school and accepted_at is null and cancelled_at is null
      order by expires_at desc, account_id limit 101
    ) i
  ), '[]'::jsonb);
end;
$$;

create function rankup_ranking_internal.manage_school_reviewer_access(p_school uuid,p_account uuid,p_action text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare removed_classrooms uuid[];
begin
  if not rankup_ranking_internal.catalog_allowed() then
    raise exception 'Catalog administrator required' using errcode='42501';
  end if;
  if p_account=auth.uid() or p_action is null or p_action not in ('cancel','remove') then
    raise exception 'Invalid action' using errcode='22023';
  end if;

  -- Serialize with Auth's password update and with classroom assignment inserts.
  perform 1 from auth.users where id=p_account for update;
  if not found then return false; end if;
  if p_action='cancel' then
    update rankup_ranking_internal.school_reviewer_invitations
      set cancelled_at=clock_timestamp(), cancelled_by=auth.uid()
    where school_id=p_school and account_id=p_account and accepted_at is null and cancelled_at is null;
    return found;
  end if;

  if not exists(select 1 from rankup_ranking_internal.school_reviewer_candidates(p_school,null) where id=p_account)
    then return false; end if;

  with removed as (
    delete from public.rankup_classroom_reviewers a
    using rankup_ranking_internal.classroom_schools c
    where c.classroom_id=a.classroom_id and c.school_id=p_school and a.reviewer_id=p_account
    returning a.classroom_id
  )
  select coalesce(array_agg(classroom_id order by classroom_id), '{}'::uuid[]) into removed_classrooms from removed;

  insert into rankup_ranking_internal.school_reviewer_access_removals(school_id,reviewer_id,removed_by,classrooms)
  values(p_school,p_account,auth.uid(),removed_classrooms);
  return true;
end;
$$;

-- An assignment must not restore revoked access, even via the older assignment path.
create function rankup_ranking_internal.guard_revoked_school_reviewer()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from auth.users where id=new.reviewer_id for update;
  if exists (
    select 1 from rankup_ranking_internal.classroom_schools c
    join rankup_ranking_internal.school_reviewer_access_removals r on r.school_id=c.school_id
    where c.classroom_id=new.classroom_id and r.reviewer_id=new.reviewer_id
  ) then raise exception 'Reviewer school access was removed' using errcode='42501'; end if;
  return new;
end;
$$;
create trigger rankup_guard_revoked_school_reviewer before insert or update on public.rankup_classroom_reviewers
  for each row execute function rankup_ranking_internal.guard_revoked_school_reviewer();

create function public.rankup_pending_school_reviewer_invitations(p_school uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select rankup_ranking_internal.pending_school_reviewer_invitations(p_school);
$$;

create function public.rankup_manage_school_reviewer_access(p_school uuid,p_account uuid,p_action text)
returns boolean language sql security invoker set search_path = '' as $$
  select rankup_ranking_internal.manage_school_reviewer_access(p_school,p_account,p_action);
$$;

revoke all on function rankup_ranking_internal.guard_revoked_school_reviewer(),
  rankup_ranking_internal.pending_school_reviewer_invitations(uuid),
  rankup_ranking_internal.manage_school_reviewer_access(uuid,uuid,text),
  public.rankup_pending_school_reviewer_invitations(uuid),
  public.rankup_manage_school_reviewer_access(uuid,uuid,text) from public,anon,authenticated;
grant execute on function rankup_ranking_internal.pending_school_reviewer_invitations(uuid),
  rankup_ranking_internal.manage_school_reviewer_access(uuid,uuid,text),
  public.rankup_pending_school_reviewer_invitations(uuid),
  public.rankup_manage_school_reviewer_access(uuid,uuid,text) to authenticated;

create or replace function rankup_ranking_internal.register_school_reviewer_invitation(
  p_school uuid,p_account uuid,p_email text
) returns boolean language plpgsql security definer set search_path = '' as $$
declare invited auth.users%rowtype;
begin
  if not rankup_ranking_internal.catalog_allowed() then
    raise exception 'Catalog administrator required' using errcode='42501';
  end if;
  if not exists(select 1 from rankup_ranking_internal.schools where id=p_school) then
    raise exception 'School not found' using errcode='P0002';
  end if;
  if p_account is null then
    return not exists(select 1 from rankup_ranking_internal.school_reviewer_invitations
      where invited_email=lower(p_email) and school_id<>p_school and accepted_at is null and cancelled_at is null and expires_at>now());
  end if;
  select u.* into invited from auth.users u
  where u.id=p_account and u.id<>auth.uid() and lower(u.email)=lower(p_email)
    and u.invited_at is not null and u.email_confirmed_at is null
    and not u.is_anonymous and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())
  for update;
  if not found then return false; end if;
  if exists(select 1 from public.rankup_academic_roles where account_id=p_account and role='student') then
    return false;
  end if;

  insert into rankup_ranking_internal.school_reviewer_invitations as pending
    (account_id,school_id,invited_email,invited_by,expires_at)
  values (p_account,p_school,lower(p_email),auth.uid(),now()+interval '24 hours')
  on conflict (account_id) do update set expires_at=excluded.expires_at, school_id=excluded.school_id, invited_by=excluded.invited_by, cancelled_at=null, cancelled_by=null
  where pending.invited_email=excluded.invited_email and pending.accepted_at is null and (pending.school_id=excluded.school_id or pending.cancelled_at is not null or pending.expires_at<=now());
  return found;
end;
$$;

create or replace function rankup_ranking_internal.accept_school_reviewer_invitation()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(old.encrypted_password,'')='' and exists (
    select 1 from rankup_ranking_internal.school_reviewer_invitations i
    where i.account_id=new.id and i.invited_email=lower(new.email)
      and i.accepted_at is null and i.cancelled_at is not null
  ) then
    raise exception 'Reviewer invitation was cancelled' using errcode='42501';
  end if;
  if not exists (
    select 1 from rankup_ranking_internal.school_reviewer_invitations i
    where i.account_id=new.id and i.invited_email=lower(new.email)
      and i.accepted_at is null and i.cancelled_at is null and i.expires_at>now()
  ) then return new; end if;
  insert into public.rankup_academic_roles(account_id,role) values(new.id,'reviewer')
  on conflict (account_id) do nothing;
  update rankup_ranking_internal.school_reviewer_invitations i set accepted_at=statement_timestamp()
  where i.account_id=new.id and i.accepted_at is null
    and exists(select 1 from public.rankup_academic_roles r where r.account_id=new.id and r.role='reviewer');
  return new;
end;
$$;

create or replace function rankup_ranking_internal.school_reviewer_candidates(p_school uuid, p_classroom uuid)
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
    and (
      exists (select 1 from rankup_ranking_internal.school_reviewer_invitations i
        where i.school_id=p_school and i.account_id=u.id and i.accepted_at is not null)
      or exists (
      select 1 from public.rankup_classroom_reviewers r
      join rankup_ranking_internal.classroom_schools m on m.classroom_id=r.classroom_id
      join rankup_ranking_internal.managed_classrooms c on c.classroom_id=m.classroom_id
      where r.reviewer_id=u.id and m.school_id=p_school
      )
    )
    and not exists (
      select 1 from rankup_ranking_internal.school_reviewer_access_removals rev
      where rev.school_id=p_school and rev.reviewer_id=u.id
    )
    and not exists (
      select 1 from public.rankup_classroom_reviewers r
      where r.classroom_id=p_classroom and r.reviewer_id=u.id
    );
$$;
