-- Run only in a development/scratch RankUp database after the migrations.
-- This test creates disposable fixtures and rolls back the entire transaction.
begin;
do $$
declare
  pupil uuid := gen_random_uuid();
  supervisor uuid := gen_random_uuid();
  unassigned uuid := gen_random_uuid();
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  code text;
begin
  perform set_config('rankup.test_student',pupil::text,true);
  perform set_config('rankup.test_supervisor',supervisor::text,true);
  perform set_config('rankup.test_unassigned',unassigned::text,true);
  perform set_config('rankup.test_room',b::text,true);
  insert into auth.users(id,aud,role) values (pupil,'authenticated','authenticated'),(supervisor,'authenticated','authenticated'),(unassigned,'authenticated','authenticated');
  insert into public.rankup_classrooms(id,school_name,grade_label,classroom_label,period_key,accepting_requests)
    values(a,'[QA] Roles','9','A','qa-role-exclusivity',true),(b,'[QA] Roles','9','B','qa-role-exclusivity',true);
  insert into public.rankup_classroom_reviewers(reviewer_id,classroom_id) values(supervisor,a);
  insert into public.rankup_enrollments(student_id,classroom_id,period_key) values(pupil,a,'qa-role-exclusivity');
  begin
    insert into public.rankup_classroom_reviewers(reviewer_id,classroom_id) values(pupil,b);
    raise exception 'An enrolled student became a reviewer';
  exception when check_violation then
    get stacked diagnostics code = constraint_name;
    if code <> 'rankup_academic_role_exclusive' then raise; end if;
  end;
  insert into public.rankup_classroom_reviewers(reviewer_id,classroom_id) values(supervisor,b);
  delete from public.rankup_classroom_reviewers where reviewer_id=supervisor and classroom_id=b;
end;
$$;
set local role authenticated;
do $$
declare code text;
begin
  perform set_config('request.jwt.claim.sub',current_setting('rankup.test_supervisor'),true);
  if (select array_agg(role) from public.rankup_academic_roles) is distinct from array['reviewer'] then
    raise exception 'Supervisor role is not scoped to current account';
  end if;
  begin
    insert into public.rankup_enrollments(classroom_id,period_key)
      values(current_setting('rankup.test_room')::uuid,'qa-role-exclusivity');
    raise exception 'Supervisor could enroll in another classroom';
  exception when check_violation then
    get stacked diagnostics code = constraint_name;
    if code <> 'rankup_academic_role_exclusive' then raise; end if;
  end;
  perform set_config('request.jwt.claim.sub',current_setting('rankup.test_student'),true);
  if (select array_agg(role) from public.rankup_academic_roles) is distinct from array['student'] then
    raise exception 'Student role is not scoped to current account';
  end if;
  perform set_config('request.jwt.claim.sub',current_setting('rankup.test_unassigned'),true);
  if exists(select role from public.rankup_academic_roles) then
    raise exception 'Unassigned account can read someone else’s role';
  end if;
  insert into public.rankup_enrollments(classroom_id,period_key)
    values(current_setting('rankup.test_room')::uuid,'qa-role-exclusivity');
  if (select array_agg(role) from public.rankup_academic_roles) is distinct from array['student'] then
    raise exception 'First request did not assign the student role';
  end if;
end;
$$;
rollback;
select not exists(select 1 from public.rankup_classrooms where period_key='qa-role-exclusivity') as rolled_back;
