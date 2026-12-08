
-- Reuse the two canonical schools and their reviewer list fixture.
insert into auth.users (id,email,invited_at,raw_user_meta_data) values
 ('00000000-0000-0000-0044-000000000060','new-school@example.test',now(),'{"display_name":"Revisor Invitado"}'),
 ('00000000-0000-0000-0044-000000000061','ordinary@example.test',now(),null),
 ('00000000-0000-0000-0044-000000000062','expired-school@example.test',now(),null),
 ('00000000-0000-0000-0044-000000000063','student-school@example.test',now(),null);
insert into public.rankup_academic_roles values ('00000000-0000-0000-0044-000000000063','student');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0044-000000000021',true);
do $$
begin
  begin
    perform public.rankup_register_school_reviewer_invitation('00000000-0000-0000-0044-000000000002','00000000-0000-0000-0044-000000000060','new-school@example.test');
    raise exception 'A student could register a school invitation';
  exception when insufficient_privilege then null; end;
end;
$$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0044-000000000050',true);
do $$
declare s uuid:='00000000-0000-0000-0044-000000000002';
  other uuid:='00000000-0000-0000-0044-000000000003';
  u uuid:='00000000-0000-0000-0044-000000000060';
  pending_room uuid:='00000000-0000-0000-0044-000000000005';
begin
  if not public.rankup_register_school_reviewer_invitation(s,u,'NEW-SCHOOL@example.test')
    or public.rankup_register_school_reviewer_invitation(other,null,'new-school@example.test')
    or public.rankup_register_school_reviewer_invitation(other,u,'new-school@example.test')
    or public.rankup_register_school_reviewer_invitation(s,u,'wrong@example.test')
    or public.rankup_register_school_reviewer_invitation(s,'00000000-0000-0000-0044-000000000063','student-school@example.test')
    then raise exception 'Invitation email, school, or role was not pinned'; end if;
  if not public.rankup_register_school_reviewer_invitation(s,'00000000-0000-0000-0044-000000000062','expired-school@example.test')
    then raise exception 'Expired fixture could not be registered'; end if;
  if jsonb_array_length(public.rankup_school_reviewers(pending_room)->'reviewers')<>0
    then raise exception 'A pending invitation appeared before activation'; end if;
end;
$$;
reset role;

update rankup_ranking_internal.school_reviewer_invitations set expires_at=now()-interval '1 second'
where account_id='00000000-0000-0000-0044-000000000062';
update auth.users set email_confirmed_at=now() where id in (
 '00000000-0000-0000-0044-000000000060','00000000-0000-0000-0044-000000000061','00000000-0000-0000-0044-000000000062');
do $$
begin
  if exists (select 1 from public.rankup_academic_roles where account_id='00000000-0000-0000-0044-000000000060')
   then raise exception 'Only opening the link activated the reviewer role'; end if;
end;
$$;
update auth.users set encrypted_password='fixture-only' where id in (
 '00000000-0000-0000-0044-000000000060','00000000-0000-0000-0044-000000000061','00000000-0000-0000-0044-000000000062');
do $$
begin
  if exists (select 1 from public.rankup_classroom_reviewers where reviewer_id='00000000-0000-0000-0044-000000000060') then
    raise exception 'Accepting automatically grants access to a classroom'; end if;
  if exists (select 1 from public.rankup_academic_roles where account_id in ('00000000-0000-0000-0044-000000000061','00000000-0000-0000-0044-000000000062')) then
    raise exception 'An ordinary or expired invitation granted the reviewer role'; end if;
end;
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0044-000000000060',true);
do $$
begin
  if (select role from public.rankup_academic_roles) is distinct from 'reviewer'
    or exists (select 1 from public.rankup_enrollments)
    or exists (select 1 from public.rankup_grade_submissions)
    then raise exception 'A school reviewer without an aula obtained academic records'; end if;
end;
$$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0044-000000000050',true);
do $$
declare target uuid:='00000000-0000-0000-0044-000000000005';
  other_target uuid:='00000000-0000-0000-0044-000000000006';
  reviewer uuid:='00000000-0000-0000-0044-000000000060';
begin
  if not exists (select 1 from jsonb_array_elements(public.rankup_school_reviewers(target)->'reviewers') r where r->>'id'=reviewer::text)
    or exists (select 1 from jsonb_array_elements(public.rankup_school_reviewers(other_target)->'reviewers') r where r->>'id'=reviewer::text)
    then raise exception 'New reviewer was not limited to the selected school'; end if;
  if public.rankup_school_reviewers(target,reviewer)->>'id'<>target::text then
    raise exception 'First school reviewer could not be assigned'; end if;
end;
$$;
reset role;
