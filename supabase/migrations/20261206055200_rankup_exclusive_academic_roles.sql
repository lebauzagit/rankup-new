begin;

-- Freeze both sources while assigning existing accounts their exclusive role.
lock table public.rankup_enrollments, public.rankup_classroom_reviewers in share row exclusive mode;

do $$
begin
  if exists (
    select 1 from public.rankup_enrollments e
    join public.rankup_classroom_reviewers r on r.reviewer_id = e.student_id
  ) then
    raise exception 'Resolve existing RankUp role conflicts before migrating';
  end if;
end;
$$;

create table public.rankup_academic_roles (
  account_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('student', 'reviewer'))
);
alter table public.rankup_academic_roles enable row level security;
revoke all on public.rankup_academic_roles from public, anon, authenticated;
grant select (role) on public.rankup_academic_roles to authenticated;
create policy rankup_read_own_academic_role on public.rankup_academic_roles
  for select to authenticated using (account_id = (select auth.uid()));

insert into public.rankup_academic_roles (account_id, role)
  select distinct student_id, 'student' from public.rankup_enrollments
  union all
  select distinct reviewer_id, 'reviewer' from public.rankup_classroom_reviewers;

create function rankup_ranking_internal.claim_academic_role() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  account uuid;
  desired_role text;
begin
  if tg_table_name = 'rankup_enrollments' then
    account := new.student_id;
    desired_role := 'student';
  else
    account := new.reviewer_id;
    desired_role := 'reviewer';
  end if;

  -- The unique account key also serializes simultaneous attempts to use opposite roles.
  insert into public.rankup_academic_roles as existing (account_id, role)
  values (account, desired_role)
  on conflict (account_id) do update set role = excluded.role
    where existing.role = excluded.role;
  if not found then
    raise exception 'RankUp academic role conflict' using errcode = '23514',
      constraint = 'rankup_academic_role_exclusive';
  end if;
  return new;
end;
$$;
revoke all on function rankup_ranking_internal.claim_academic_role() from public, anon, authenticated;

create trigger rankup_claim_student_role
  before insert or update of student_id on public.rankup_enrollments
  for each row execute function rankup_ranking_internal.claim_academic_role();
create trigger rankup_claim_reviewer_role
  before insert or update of reviewer_id on public.rankup_classroom_reviewers
  for each row execute function rankup_ranking_internal.claim_academic_role();

commit;
