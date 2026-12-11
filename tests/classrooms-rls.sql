insert into auth.users(id,email,email_confirmed_at) values
('979f1f7b-ed97-4de4-b337-4a7a368e0001','admin-rooms@example.test',now()),
('979f1f7b-ed97-4de4-b337-4a7a368e0002','reviewer-rooms@example.test',now()),
('979f1f7b-ed97-4de4-b337-4a7a368e0003','student-rooms@example.test',now()),
('979f1f7b-ed97-4de4-b337-4a7a368e0004','pending-rooms@example.test',null);
insert into rankup_ranking_internal.catalog_admins values ('979f1f7b-ed97-4de4-b337-4a7a368e0001');
insert into public.rankup_classrooms(id,school_name,grade_label,classroom_label,period_key)
  values ('979f1f7b-ed97-4de4-b337-4a7a368e0005','Anterior','11','A','classrooms-old-qa');

update auth.users set raw_user_meta_data = '{"full_name":"Ana Prado"}'
  where id = '979f1f7b-ed97-4de4-b337-4a7a368e0002';
insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data)
  values ('979f1f7b-ed97-4de4-b337-4a7a368e0006','reviewer-two@example.test',now(),'{"display_name":"Luis Vera"}');
insert into storage.objects(bucket_id,name) values
  ('rankup-avatars','979f1f7b-ed97-4de4-b337-4a7a368e0002/avatar'),
  ('rankup-avatars','979f1f7b-ed97-4de4-b337-4a7a368e0003/avatar');

set local role authenticated;
select set_config('request.jwt.claim.sub','979f1f7b-ed97-4de4-b337-4a7a368e0001',true);
do $test$
declare
  p text := 'classrooms-new-qa';
  plan jsonb := '{"months":["2027-02"],"subjects":[{"label":"Historia","systematics":[1],"partials":1,"final":true}]}';
  a uuid; b uuid;
begin
  perform public.rankup_catalog_manage('save','11',p,plan,0);
  begin
    perform public.rankup_manage_classrooms('create','11',p,'Escuela QA','A');
    raise exception 'Draft plan was allowed';
  exception when check_violation then null; end;
  perform public.rankup_catalog_manage('activate','11',p,null,1);
  a := (public.rankup_manage_classrooms('create','11',p,'Escuela QA','A')->>'id')::uuid;
  b := (public.rankup_manage_classrooms('create','11',p,'Escuela QA','B')->>'id')::uuid;
  perform set_config('rankup.test.room_a',a::text,true);
  perform set_config('rankup.test.room_b',b::text,true);
  if (select accepting_requests from public.rankup_classrooms where id=a) is distinct from false then
    raise exception 'New classroom was open'; end if;
  begin
    perform public.rankup_manage_classrooms('create','11',p,'escuela qa','a');
    raise exception 'Duplicate classroom allowed';
  exception when unique_violation then null; end;
  begin
    perform public.rankup_manage_classrooms('admissions',p_classroom=>a,p_open=>true);
    raise exception 'Opened without reviewer';
  exception when check_violation then null; end;
  begin
    perform public.rankup_manage_classrooms('assign',p_classroom=>a,p_reviewer_email=>'admin-rooms@example.test');
    raise exception 'Self-assignment allowed';
  exception when no_data_found then null; end;
  begin
    perform public.rankup_manage_classrooms('assign',p_classroom=>a,p_reviewer_email=>'pending-rooms@example.test');
    raise exception 'Unverified reviewer allowed';
  exception when no_data_found then null; end;
  begin
    perform public.rankup_manage_classrooms('assign',p_classroom=>'979f1f7b-ed97-4de4-b337-4a7a368e0005',p_reviewer_email=>'reviewer-rooms@example.test');
    raise exception 'Legacy classroom edited';
  exception when no_data_found then null; end;
  perform public.rankup_manage_classrooms('assign',p_classroom=>a,p_reviewer_email=>'REVIEWER-ROOMS@example.test');
  perform public.rankup_manage_classrooms('assign',p_classroom=>a,p_reviewer_email=>'reviewer-rooms@example.test');
  perform public.rankup_manage_classrooms('admissions',p_classroom=>a,p_open=>true);
  if not exists (select 1 from jsonb_array_elements(public.rankup_manage_classrooms('list')->'classrooms') x
    where x->>'id'=a::text and (x->>'reviewer_count')::int=1 and (x->>'accepting_requests')::boolean)
    then raise exception 'List did not show assigned reviewer and open admissions'; end if;
  perform public.rankup_manage_classrooms('assign',p_classroom=>a,p_reviewer_email=>'reviewer-two@example.test');
  if not exists (select 1 from jsonb_array_elements(public.rankup_manage_classrooms('list')->'classrooms') x
    where x->>'id'=a::text and (x->>'reviewer_count')::int=2 and
      x->'reviewers' = '[{"id":"979f1f7b-ed97-4de4-b337-4a7a368e0002","name":"Ana Prado","has_avatar":true},{"id":"979f1f7b-ed97-4de4-b337-4a7a368e0006","name":"Luis Vera","has_avatar":false}]'::jsonb)
    then raise exception 'List did not return both reviewer names with correct avatar availability'; end if;
  if not exists (select 1 from jsonb_array_elements(public.rankup_manage_classrooms('list')->'classrooms') x
    where x->>'id'=b::text and x->'reviewers'='[]'::jsonb)
    then raise exception 'List did not return an empty reviewer group'; end if;
  if not exists(select 1 from storage.objects where name='979f1f7b-ed97-4de4-b337-4a7a368e0002/avatar')
    or exists(select 1 from storage.objects where name='979f1f7b-ed97-4de4-b337-4a7a368e0003/avatar')
    then raise exception 'Catalog avatar access was not limited to managed reviewers'; end if;
end $test$;

select set_config('request.jwt.claim.sub','979f1f7b-ed97-4de4-b337-4a7a368e0003',true);
do $test$
declare
  a uuid := current_setting('rankup.test.room_a')::uuid;
  b uuid := current_setting('rankup.test.room_b')::uuid;
  entry uuid;
begin
  if exists(select 1 from storage.objects where name='979f1f7b-ed97-4de4-b337-4a7a368e0002/avatar')
    then raise exception 'Student accessed another account avatar'; end if;
  begin
    perform public.rankup_manage_classrooms('list');
    raise exception 'Student accessed administrative list';
  exception when insufficient_privilege then null; end;
  begin
    perform public.rankup_manage_classrooms('availability',p_classroom=>a,p_open=>true);
    raise exception 'Student disabled a classroom';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.rankup_enrollments(classroom_id,period_key) values (b,'classrooms-new-qa');
    raise exception 'Closed classroom accepted enrollment';
  exception when insufficient_privilege then null; end;
  insert into public.rankup_enrollments(classroom_id,period_key) values (a,'classrooms-new-qa') returning id into entry;
  perform set_config('rankup.test.enrollment',entry::text,true);
end $test$;

select set_config('request.jwt.claim.sub','979f1f7b-ed97-4de4-b337-4a7a368e0002',true);
do $test$
begin
  if (select count(*) from public.rankup_classroom_reviewers where classroom_id=current_setting('rankup.test.room_a')::uuid)<>1
    or exists(select 1 from public.rankup_classroom_reviewers where classroom_id=current_setting('rankup.test.room_b')::uuid)
    then raise exception 'Reviewer did not have the exact scoped assignment'; end if;
  if public.rankup_decide_enrollment(current_setting('rankup.test.enrollment')::uuid,'approved',false) <> 'decided' then
    raise exception 'Assigned reviewer could not approve enrollment';
  end if;
end $test$;

-- The approved pupil sees the plan's exams and can submit to their own classroom.
select set_config('request.jwt.claim.sub','979f1f7b-ed97-4de4-b337-4a7a368e0003',true);
do $test$
declare
  e uuid := current_setting('rankup.test.enrollment')::uuid;
  x uuid; s uuid;
begin
  select id into x from public.rankup_exams
    where period_key='classrooms-new-qa' and ranking_kind='systematic' order by exam_label limit 1;
  if x is null then raise exception 'Approved student could not see planned exams'; end if;
  perform public.rankup_save_grade_draft(e,x,18);
  insert into public.rankup_grade_submissions(enrollment_id,exam_id) values (e,x) returning id into s;
  perform set_config('rankup.test.submission',s::text,true);
end $test$;
select set_config('request.jwt.claim.sub','979f1f7b-ed97-4de4-b337-4a7a368e0002',true);
do $test$
declare n int;
begin
  update public.rankup_grade_submissions set status='certified' where id=current_setting('rankup.test.submission')::uuid;
  get diagnostics n=row_count;
  if n<>1 then raise exception 'Assigned reviewer could not certify the submitted grade'; end if;
end $test$;

select set_config('request.jwt.claim.sub','979f1f7b-ed97-4de4-b337-4a7a368e0001',true);
do $test$
declare a uuid := current_setting('rankup.test.room_a')::uuid;
begin
  begin
    perform public.rankup_manage_classrooms('availability',p_classroom=>'979f1f7b-ed97-4de4-b337-4a7a368e0005',p_open=>true);
    raise exception 'Administrator disabled an unmanaged classroom';
  exception when no_data_found then null; end;
  perform public.rankup_manage_classrooms('availability',p_classroom=>a,p_open=>true);
  if not exists (select 1 from jsonb_array_elements(public.rankup_manage_classrooms('list')->'classrooms') x
      where x->>'id'=a::text and x->'disabled'='true'::jsonb and x->'accepting_requests'='false'::jsonb
      and (x->>'reviewer_count')::int=2)
    then raise exception 'The disabled classroom lost assignments or was still open'; end if;
  begin
    perform public.rankup_manage_classrooms('admissions',p_classroom=>a,p_open=>true);
    raise exception 'Disabled classroom reopened admissions';
  exception when check_violation then null; end;
  perform public.rankup_manage_classrooms('availability',p_classroom=>a,p_open=>false);
  if not exists (select 1 from jsonb_array_elements(public.rankup_manage_classrooms('list')->'classrooms') x
      where x->>'id'=a::text and x->'disabled'='false'::jsonb and x->'accepting_requests'='false'::jsonb)
    then raise exception 'Reactivation silently opened admissions or failed'; end if;
  perform public.rankup_manage_classrooms('admissions',p_classroom=>a,p_open=>true);
  perform public.rankup_manage_classrooms('admissions',p_classroom=>a,p_open=>false);
end $test$;
reset role;
do $test$
begin
  if (select accepting_requests from public.rankup_classrooms where id=current_setting('rankup.test.room_a')::uuid)
    or (select status from public.rankup_enrollments where id=current_setting('rankup.test.enrollment')::uuid)<>'approved'
    or (select status from public.rankup_grade_submissions where id=current_setting('rankup.test.submission')::uuid) <> 'certified'
    or exists (select 1 from public.rankup_ranking_boards where period_key='classrooms-new-qa')
    or exists (select 1 from public.rankup_classroom_reviewers where classroom_id='979f1f7b-ed97-4de4-b337-4a7a368e0005')
    then raise exception 'Closing admissions changed enrollment, legacy classroom or ranking'; end if;
end $test$;
