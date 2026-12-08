
-- This fixture extends the initial approval, with a destination in both periods.
insert into public.rankup_classrooms (id,school_name,grade_label,classroom_label,period_key,accepting_requests)
values ('00000000-0000-0000-0044-000000000041','Escuela QA','9','A','qa-year-first',true),
       ('00000000-0000-0000-0044-000000000042','Escuela QA','9','B','qa-year-second',true);
insert into rankup_ranking_internal.managed_classrooms(classroom_id)
select id from public.rankup_classrooms where id in ('00000000-0000-0000-0044-000000000041','00000000-0000-0000-0044-000000000042');
insert into rankup_ranking_internal.classroom_schools(classroom_id,school_id)
values ('00000000-0000-0000-0044-000000000041','00000000-0000-0000-0044-000000000003'),
       ('00000000-0000-0000-0044-000000000042','00000000-0000-0000-0044-000000000003');
insert into rankup_ranking_internal.annual_classrooms(id,start_year,school_id,grade_label,cohort_code)
values ('00000000-0000-0000-0044-000000000043',2031,'00000000-0000-0000-0044-000000000003','9','B');
insert into rankup_ranking_internal.annual_classroom_periods
values ('00000000-0000-0000-0044-000000000041','00000000-0000-0000-0044-000000000010',2031,'qa-year-first','00000000-0000-0000-0044-000000000003','9'),
       ('00000000-0000-0000-0044-000000000042','00000000-0000-0000-0044-000000000043',2031,'qa-year-second','00000000-0000-0000-0044-000000000003','9');
insert into public.rankup_classroom_reviewers (reviewer_id,classroom_id)
values ('00000000-0000-0000-0044-000000000023','00000000-0000-0000-0044-000000000042');

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0044-000000000021',true);
with submitted as (
  insert into public.rankup_grade_submissions (enrollment_id, exam_id)
  select id,'00000000-0000-0000-0044-000000000032'
  from public.rankup_enrollments where annual_origin_enrollment_id = current_setting('rankup.test.annual_enrollment')::uuid
  returning id
)
select set_config('rankup.test.original_grade', id::text, true) from submitted;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0044-000000000025',true);
update public.rankup_grade_submissions set status='certified' where id=current_setting('rankup.test.original_grade')::uuid;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0044-000000000021',true);
with submitted as (
  insert into public.rankup_grade_submissions (enrollment_id, exam_id)
  values (current_setting('rankup.test.annual_enrollment')::uuid,'00000000-0000-0000-0044-000000000031')
  returning id
)
select set_config('rankup.test.first_grade', id::text, true) from submitted;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0044-000000000022',true);
update public.rankup_grade_submissions set status='certified' where id=current_setting('rankup.test.first_grade')::uuid;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0044-000000000021',true);
do $$
begin
  begin
    insert into public.rankup_enrollments(classroom_id,period_key,student_name)
    values ('00000000-0000-0000-0044-000000000042','qa-year-second','Estudiante Ficticio');
    raise exception 'Accepted destination with incomplete period mappings';
  exception when check_violation then null; end;
end;
$$;
-- Make the rejection destination complete too.
reset role;
insert into public.rankup_classrooms(id,school_name,grade_label,classroom_label,period_key,accepting_requests)
values ('00000000-0000-0000-0044-000000000044','Escuela QA','9','B','qa-year-first',false);
insert into rankup_ranking_internal.managed_classrooms values ('00000000-0000-0000-0044-000000000044');
insert into rankup_ranking_internal.classroom_schools(classroom_id,school_id)
values ('00000000-0000-0000-0044-000000000044','00000000-0000-0000-0044-000000000003');
insert into rankup_ranking_internal.annual_classroom_periods
values ('00000000-0000-0000-0044-000000000044','00000000-0000-0000-0044-000000000043',2031,'qa-year-first','00000000-0000-0000-0044-000000000003','9');
set local role authenticated;

do $$
declare
  request_id uuid;
  approved_request uuid;
  pupil constant text := '00000000-0000-0000-0044-000000000021';
  destination_reviewer constant text := '00000000-0000-0000-0044-000000000023';
  origin_reviewer constant text := '00000000-0000-0000-0044-000000000022';
begin
  insert into public.rankup_enrollments(classroom_id,period_key,student_name)
  values ('00000000-0000-0000-0044-000000000042','qa-year-second','Estudiante Ficticio') returning id into request_id;
  if (select count(*) from public.rankup_enrollments where status='approved') <> 2 then
    raise exception 'Pending transfer interrupted access to the source'; end if;
  begin
    insert into public.rankup_enrollments(classroom_id,period_key,student_name)
    values ('00000000-0000-0000-0044-000000000041','qa-year-first','Estudiante Ficticio');
    raise exception 'Accepted a concurrent transfer in a different period';
  exception when unique_violation then null; end;
  perform set_config('request.jwt.claim.sub',destination_reviewer,true);
  if public.rankup_decide_enrollment(request_id,'rejected',false) <> 'decided' then
    raise exception 'Destination reviewer could not reject'; end if;
  perform set_config('request.jwt.claim.sub',pupil,true);
  if (select count(*) from public.rankup_enrollments where status='approved'
    and classroom_id in ('00000000-0000-0000-0044-000000000004','00000000-0000-0000-0044-000000000005')) <> 2 then
    raise exception 'Rejected transfer changed the active link'; end if;
  insert into public.rankup_enrollments(classroom_id,period_key,student_name)
  values ('00000000-0000-0000-0044-000000000006','qa-year-second','Estudiante Ficticio') returning id into approved_request;
  perform set_config('request.jwt.claim.sub',origin_reviewer,true);
  if public.rankup_decide_enrollment(approved_request,'approved',true) <> 'unavailable' then
    raise exception 'Origin reviewer approved for the destination'; end if;
  perform set_config('request.jwt.claim.sub',destination_reviewer,true);
  if public.rankup_decide_enrollment(approved_request,'approved',false) <> 'confirmation_required'
    or public.rankup_decide_enrollment(approved_request,'approved',true) <> 'decided'
    or public.rankup_decide_enrollment(approved_request,'approved',true) <> 'unavailable' then
    raise exception 'Transfer confirmation or replay protection was lost'; end if;
  perform set_config('request.jwt.claim.sub',pupil,true);
  if (select count(*) from public.rankup_enrollments where status='approved'
      and classroom_id in ('00000000-0000-0000-0044-000000000041','00000000-0000-0000-0044-000000000006')) <> 2
    or (select count(*) from public.rankup_enrollments where status='transferred') <> 2 then
    raise exception 'Transfer did not switch both periods while retaining history'; end if;
  if (select count(*) from public.rankup_grade_submissions where enrollment_id=approved_request
      and status='certified' and score=93 and recognized_from_transfer) <> 1
    or (select count(*) from public.rankup_grade_submissions s join public.rankup_enrollments e on e.id=s.enrollment_id
      where e.classroom_id='00000000-0000-0000-0044-000000000041' and e.status='approved'
        and s.status='certified' and s.score=81 and s.recognized_from_transfer) <> 1
    or (select count(*) from public.rankup_grade_submissions where id in
      (current_setting('rankup.test.original_grade')::uuid,current_setting('rankup.test.first_grade')::uuid) and status='certified') <> 2
    or exists (select 1 from public.rankup_grade_drafts d join public.rankup_enrollments e on e.id=d.enrollment_id where e.status='approved') then
    raise exception 'Certified grade was not recognized once, or a draft moved'; end if;
end;
$$;
reset role;

-- A mapping can change after the request. A failed approval must not retire
-- even the source row that the period-specific decision touched first.
update public.rankup_classrooms set accepting_requests=true where id='00000000-0000-0000-0044-000000000005';
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0044-000000000021',true);
with requested as (
  insert into public.rankup_enrollments(classroom_id,period_key,student_name)
  values ('00000000-0000-0000-0044-000000000005','qa-year-second','Estudiante Ficticio') returning id
)
select set_config('rankup.test.return_transfer',id::text,true) from requested;
reset role;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0044-000000000025',true);
do $$
declare r uuid := current_setting('rankup.test.return_transfer')::uuid;
begin
  begin
    delete from rankup_ranking_internal.annual_classroom_periods
    where classroom_id='00000000-0000-0000-0044-000000000004';
    perform public.rankup_decide_enrollment(r,'approved',true);
    raise exception 'Approved after a destination mapping disappeared';
  exception when check_violation then null; end;
  if (select status from public.rankup_enrollments where id=r) <> 'pending'
    or (select count(*) from public.rankup_enrollments where student_id='00000000-0000-0000-0044-000000000021'
      and status='approved' and classroom_id in ('00000000-0000-0000-0044-000000000041','00000000-0000-0000-0044-000000000006')) <> 2 then
    raise exception 'A failed approval partially changed the active annual link';
  end if;
end;
$$;
