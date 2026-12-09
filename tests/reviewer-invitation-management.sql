-- Runs after reviewer-directory.sql fixtures.
insert into public.rankup_classroom_reviewers(reviewer_id,classroom_id) values
  ('00000000-0000-0000-0077-000000000060','00000000-0000-0000-0077-000000000006');
insert into public.rankup_enrollments (student_id,classroom_id,period_key,status,reviewed_by,reviewed_at) values
  ('00000000-0000-0000-0077-000000000021','00000000-0000-0000-0077-000000000005',
    'qa-reviewer-dir','approved','00000000-0000-0000-0077-000000000060',now());

update auth.users set invited_at=now() where id='00000000-0000-0000-0077-000000000062';

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0077-000000000060',true);
do $$
begin
  begin
    perform public.rankup_pending_school_reviewer_invitations('00000000-0000-0000-0077-000000000002');
    raise exception 'Reviewer read private email data';
  exception when insufficient_privilege then null; end;
  begin
    perform public.rankup_manage_school_reviewer_access('00000000-0000-0000-0077-000000000002','00000000-0000-0000-0077-000000000062','cancel');
    raise exception 'Reviewer could cancel an invitation';
  exception when insufficient_privilege then null; end;
end;
$$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0077-000000000050',true);
do $$
declare
  a uuid := '00000000-0000-0000-0077-000000000002';
  b uuid := '00000000-0000-0000-0077-000000000003';
  pending uuid := '00000000-0000-0000-0077-000000000062';
  reviewer uuid := '00000000-0000-0000-0077-000000000060';
  accepted uuid := '00000000-0000-0000-0077-000000000063';
begin
  if jsonb_array_length(public.rankup_pending_school_reviewer_invitations(a))<>1
    or jsonb_array_length(public.rankup_pending_school_reviewer_invitations(b))<>0 then
    raise exception 'Pending invitations leaked across schools or included accepted rows';
  end if;
  if public.rankup_manage_school_reviewer_access(b,pending,'cancel') then raise exception 'Cross-school cancellation'; end if;
  if public.rankup_manage_school_reviewer_access(a,accepted,'cancel') then raise exception 'Accepted invitation cancelled'; end if;
  if not public.rankup_manage_school_reviewer_access(a,pending,'cancel') then raise exception 'Cancellation failed'; end if;
  if jsonb_array_length(public.rankup_pending_school_reviewer_invitations(a))<>0 then raise exception 'Cancelled invitation is still listed'; end if;

  if not public.rankup_manage_school_reviewer_access(a,reviewer,'remove') then raise exception 'Removal failed'; end if;
  if exists(select 1 from jsonb_array_elements(public.rankup_reviewer_directory(a)) r where r->>'id'=reviewer::text)
    or not exists(select 1 from jsonb_array_elements(public.rankup_reviewer_directory(b)) r where r->>'id'=reviewer::text) then
    raise exception 'Removal was not scoped to school A';
  end if;
  if not public.rankup_manage_school_reviewer_access(a,accepted,'remove') then raise exception 'Unassigned reviewer removal failed'; end if;
  if jsonb_array_length(public.rankup_reviewer_directory(a))<>0 then raise exception 'Revoked invitation still grants access'; end if;
end;
$$;
reset role;

do $$
begin
  if not exists (
    select 1 from public.rankup_enrollments
    where reviewed_by='00000000-0000-0000-0077-000000000060' and status='approved'
  ) then raise exception 'Prior academic decision lost'; end if;
  if not exists (
    select 1 from rankup_ranking_internal.school_reviewer_access_removals
    where reviewer_id='00000000-0000-0000-0077-000000000060'
    and classrooms @> array['00000000-0000-0000-0077-000000000005'::uuid]
  ) then raise exception 'Assignment history missing'; end if;
  if not exists (
    select 1 from public.rankup_academic_roles
    where account_id='00000000-0000-0000-0077-000000000060' and role='reviewer'
  ) then raise exception 'Reviewer role incorrectly changed'; end if;
  if not exists (
    select 1 from rankup_ranking_internal.school_reviewer_invitations
    where account_id='00000000-0000-0000-0077-000000000063' and accepted_at is not null
  ) then raise exception 'Accepted invitation history deleted'; end if;

  begin
    update auth.users set encrypted_password='fixture',email_confirmed_at=now()
    where id='00000000-0000-0000-0077-000000000062';
    raise exception 'Cancelled invitation still activated';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.rankup_classroom_reviewers(reviewer_id,classroom_id) values
      ('00000000-0000-0000-0077-000000000060','00000000-0000-0000-0077-000000000005');
    raise exception 'Revoked reviewer could be reassigned';
  exception when insufficient_privilege then null; end;
end;
$$;
