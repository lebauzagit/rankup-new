-- A supervisor invitation is scoped to one canonical school and the pending
-- Auth user created for the invite. The password/OTP never enters this table.
create table rankup_ranking_internal.school_reviewer_invitations (
  account_id uuid primary key references auth.users(id) on delete cascade,
  school_id uuid not null references rankup_ranking_internal.schools(id),
  invited_email text not null,
  invited_by uuid references auth.users(id) on delete set null,
  expires_at timestamptz not null,
  accepted_at timestamptz
);
create index rankup_school_reviewer_invitations_school
  on rankup_ranking_internal.school_reviewer_invitations(school_id,account_id) where accepted_at is not null;
alter table rankup_ranking_internal.school_reviewer_invitations enable row level security;
revoke all on rankup_ranking_internal.school_reviewer_invitations from public, anon, authenticated;

create function rankup_ranking_internal.register_school_reviewer_invitation(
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
      where invited_email=lower(p_email) and school_id<>p_school and accepted_at is null);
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
  on conflict (account_id) do update set expires_at=excluded.expires_at
  where pending.school_id=excluded.school_id and pending.invited_email=excluded.invited_email and pending.accepted_at is null;
  return found;
end;
$$;

create function public.rankup_register_school_reviewer_invitation(
  p_school uuid,p_account uuid,p_email text
) returns boolean language sql security invoker set search_path = '' as $$
  select rankup_ranking_internal.register_school_reviewer_invitation(p_school,p_account,p_email);
$$;

-- The existing activation endpoint verifies the one-use invite with Auth
-- before setting a password. Grant the role and mark the school invitation
-- accepted together, only when a verified invited account saves its password.
create function rankup_ranking_internal.accept_school_reviewer_invitation()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from rankup_ranking_internal.school_reviewer_invitations i
    where i.account_id=new.id and i.invited_email=lower(new.email)
      and i.accepted_at is null and i.expires_at>now()
  ) then return new; end if;
  insert into public.rankup_academic_roles(account_id,role) values(new.id,'reviewer')
  on conflict (account_id) do nothing;
  update rankup_ranking_internal.school_reviewer_invitations i set accepted_at=statement_timestamp()
  where i.account_id=new.id and i.accepted_at is null
    and exists(select 1 from public.rankup_academic_roles r where r.account_id=new.id and r.role='reviewer');
  return new;
end;
$$;

create trigger rankup_accept_school_reviewer_invitation after update of encrypted_password on auth.users
  for each row when (
    new.encrypted_password is distinct from old.encrypted_password and new.encrypted_password is not null
    and new.encrypted_password <> '' and new.email_confirmed_at is not null and new.invited_at is not null
    and not new.is_anonymous and new.deleted_at is null
  ) execute function rankup_ranking_internal.accept_school_reviewer_invitation();

revoke all on function rankup_ranking_internal.accept_school_reviewer_invitation(),
  rankup_ranking_internal.register_school_reviewer_invitation(uuid,uuid,text),
  public.rankup_register_school_reviewer_invitation(uuid,uuid,text) from public,anon,authenticated;
grant execute on function rankup_ranking_internal.register_school_reviewer_invitation(uuid,uuid,text),
  public.rankup_register_school_reviewer_invitation(uuid,uuid,text) to authenticated;

-- School identity is canonical; schools with the same label never share candidates.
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
      select 1 from public.rankup_classroom_reviewers r
      where r.classroom_id=p_classroom and r.reviewer_id=u.id
    );
$$;