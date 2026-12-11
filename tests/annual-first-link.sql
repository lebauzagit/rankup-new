-- Reuse the catalog fixture in the same disposable transaction.
-- The first period accepts applications; the second does not need to.
update rankup_ranking_internal.academic_years set annual_first_link_enabled = true where start_year = 2031;
update public.rankup_classrooms set accepting_requests = true
  where id in ('00000000-0000-0000-0044-000000000004','00000000-0000-0000-0044-000000000006');
insert into auth.users (id,email_confirmed_at) values
  ('00000000-0000-0000-0044-000000000021',now()),
  ('00000000-0000-0000-0044-000000000022',now()),
  ('00000000-0000-0000-0044-000000000023',now()),
  ('00000000-0000-0000-0044-000000000024',now()),
  ('00000000-0000-0000-0044-000000000025',now());

insert into public.rankup_classroom_reviewers (reviewer_id,classroom_id) values
  ('00000000-0000-0000-0044-000000000022','00000000-0000-0000-0044-000000000004'),
  ('00000000-0000-0000-0044-000000000023','00000000-0000-0000-0044-000000000006'),
  ('00000000-0000-0000-0044-000000000025','00000000-0000-0000-0044-000000000005');
insert into public.rankup_exams(id,grade_label,period_key,subject_label,exam_label,max_score) values
  ('00000000-0000-0000-0044-000000000031','9','qa-year-first','Matemática','Prueba QA',100),
  ('00000000-0000-0000-0044-000000000032','9','qa-year-second','Matemática','Prueba QA',100),
  ('00000000-0000-0000-0044-000000000033','9','qa-other-year','Matemática','Prueba QA',100);

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0044-000000000021',true);
with requested as (
  insert into public.rankup_enrollments (classroom_id,period_key,student_name)
  values ('00000000-0000-0000-0044-000000000004','qa-year-first','Estudiante Ficticio')
  returning id
)
select set_config('rankup.test.annual_enrollment',id::text,true) from requested;

do $$
begin
  if exists (select 1 from public.rankup_exams where period_key like 'qa-year-%') then
    raise exception 'Pending request opened access to assessments';
  end if;
  begin
    insert into public.rankup_enrollments (classroom_id,period_key,student_name)
      values ('00000000-0000-0000-0044-000000000005','qa-year-second','Estudiante Ficticio');
    raise exception 'Accepted two pending requests in the same school year';
  exception when unique_violation then null; end;
end;
$$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0044-000000000023',true);
do $$
begin
  if public.rankup_decide_enrollment(current_setting('rankup.test.annual_enrollment')::uuid,'approved',false) <> 'unavailable' then
    raise exception 'An unassigned reviewer was able to approve the link';
  end if;
end;
$$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0044-000000000022',true);
do $$
begin
  if public.rankup_decide_enrollment(current_setting('rankup.test.annual_enrollment')::uuid,'approved',false) <> 'decided' then
    raise exception 'Assigned reviewer could not approve the link';
  end if;
end;
$$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0044-000000000025',true);
do $$
begin
  if exists (
    select 1 from public.rankup_enrollments
    where classroom_id = '00000000-0000-0000-0044-000000000005' and status = 'pending'
      and student_id = '00000000-0000-0000-0044-000000000021'
  ) then raise exception 'A second-period review was generated'; end if;
end;
$$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0044-000000000021',true);
do $$
declare
  first_id uuid := current_setting('rankup.test.annual_enrollment')::uuid;
  second_id uuid;
begin
  select id into strict second_id from public.rankup_enrollments
  where annual_origin_enrollment_id = first_id and period_key = 'qa-year-second'
    and classroom_id = '00000000-0000-0000-0044-000000000005' and status = 'approved';
  if (select count(*) from public.rankup_exams where period_key like 'qa-year-%') <> 2
    or exists (select 1 from public.rankup_exams where period_key = 'qa-other-year')
    then raise exception 'One approval did not enable exactly the two mapped periods'; end if;
  perform public.rankup_save_grade_draft(first_id,'00000000-0000-0000-0044-000000000031',81);
  perform public.rankup_save_grade_draft(second_id,'00000000-0000-0000-0044-000000000032',93);
  begin
    perform public.rankup_save_grade_draft(second_id,'00000000-0000-0000-0044-000000000031',95);
    raise exception 'A note crossed the boundary between periods';
  exception when insufficient_privilege then null; end;
  if (select count(*) from public.rankup_grade_drafts where enrollment_id in (first_id,second_id)) <> 2
    then raise exception 'Period drafts were not kept separately'; end if;
  begin
    insert into public.rankup_enrollments (classroom_id,period_key,student_name)
      values ('00000000-0000-0000-0044-000000000005','qa-year-second','Estudiante Ficticio');
    raise exception 'Approved student could start a second first-link request';
  exception when unique_violation then null; end;
end;
$$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0044-000000000024',true);
do $$
begin
  if exists (select 1 from public.rankup_exams where period_key like 'qa-year-%')
    or exists (select 1 from public.rankup_enrollments where annual_origin_enrollment_id is not null)
    then raise exception 'Another student could read the annual link or its assessments'; end if;
end;
$$;
reset role;
