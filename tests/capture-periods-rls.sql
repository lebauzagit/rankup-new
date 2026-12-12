-- Run only in the disposable PostgreSQL fixture owned by the runner.
do $$
declare
  admin uuid := '00000000-0000-4000-8000-000000001101';
  student uuid := '00000000-0000-4000-8000-000000001102';
  outsider uuid := '00000000-0000-4000-8000-000000001103';
  room1 uuid := '00000000-0000-4000-8000-000000001111';
  room2 uuid := '00000000-0000-4000-8000-000000001112';
  entry1 uuid := '00000000-0000-4000-8000-000000001121';
  entry2 uuid := '00000000-0000-4000-8000-000000001122';
  months jsonb := '["2030-09","2030-10","2030-11","2030-12","2031-01","2031-02","2031-03","2031-04","2031-05","2031-06"]';
  plan jsonb; legacy jsonb; bad jsonb; dates jsonb; result jsonb; n integer;
  score_value numeric; ranking_room uuid := gen_random_uuid(); ranking_entry uuid := gen_random_uuid(); final_exam uuid;
begin
  insert into auth.users(id,email,email_confirmed_at) values
    (admin,'capture-admin@fixture.invalid',now()),(student,'capture-student@fixture.invalid',now()),(outsider,'capture-outsider@fixture.invalid',now());
  insert into rankup_ranking_internal.catalog_admins values(admin);
  select jsonb_agg(jsonb_build_object('key',key,'date',capture_date) order by sequence) into dates
    from rankup_ranking_internal.annual_capture_periods(months);
  plan := jsonb_build_object('months',months,'captureDates',dates,'subjects',
    '[{"label":"Español","systematics":[1,1,1,0,1,1,1,0,1,0],"partials":2,"final":true},
      {"label":"Educación física","systematics":[1,1,1,0,1,1,1,0,1,0],"partials":2,"final":true,"partialFormat":"activity","finalFormat":"activity"}]'::jsonb);
  perform rankup_ranking_internal.catalog_validate(plan,true);
  bad := jsonb_set(plan,'{subjects,0,systematics,3}','1');
  begin
    perform rankup_ranking_internal.catalog_validate(bad,true);
    raise exception 'Systematic during partial accepted';
  exception when check_violation then null; end;
  bad := jsonb_set(plan,'{captureDates,9,date}','"2031-03-01"');
  begin
    perform rankup_ranking_internal.catalog_validate(bad,true);
    raise exception 'Unordered final date accepted';
  exception when check_violation then null; end;
  bad := jsonb_set(plan,'{captureDates,9,key}',to_jsonb(plan->'captureDates'->0->>'key'));
  begin
    perform rankup_ranking_internal.catalog_validate(bad,true);
    raise exception 'Duplicate capture period accepted';
  exception when invalid_parameter_value then null; end;
  plan := jsonb_set(plan,'{captureDates,9,date}','"2031-07-02"');
  legacy := jsonb_set(plan - 'captureDates','{subjects,0,systematics}','[1,1,1,1,1,1,1,1,1,1]');
  legacy := jsonb_set(legacy,'{subjects,1,systematics}','[1,1,1,1,1,1,1,1,1,1]');
  perform set_config('request.jwt.claim.sub',admin::text,true);
  set local role authenticated;
  result := public.rankup_catalog_manage('save','9','curso-2030-2031',plan,0);
  perform public.rankup_catalog_manage('activate','9','curso-2030-2031',null,(result->>'revision')::integer);
  result := public.rankup_catalog_manage('save','8','curso-2030-2031',legacy,0);
  perform public.rankup_catalog_manage('activate','8','curso-2030-2031',null,(result->>'revision')::integer);
  reset role;
  select count(*) into n from public.rankup_exams where grade_label='9' and period_key='curso-2030-2031';
  if n<>20 then raise exception 'Expected ten assessments per subject, got %',n; end if;
  if exists(select 1 from public.rankup_exams where grade_label='9' and period_key='curso-2030-2031' and capture_period_id is null) then
    raise exception 'Assessment has no capture period'; end if;
  if (select count(*) from public.rankup_capture_periods where grade_label='9' and period_key='curso-2030-2031')<>10 then
    raise exception 'Expected ten shared periods'; end if;
  if (select cardinality(academic_months) from rankup_ranking_internal.plans where grade_label='9' and period_key='curso-2030-2031')<>7 then
    raise exception 'Ranking requires systematic grades in exam months'; end if;
  if not exists(select 1 from public.rankup_capture_periods where grade_label='9' and key='final' and coverage_end='2031-06-30' and capture_date='2031-07-02') then
    raise exception 'Final coverage and capture dates conflated'; end if;
  if (select count(*) from public.rankup_exams where grade_label='8' and period_key='curso-2030-2031')<>26 then
    raise exception 'Legacy calendar changed'; end if;

  insert into public.rankup_classrooms(id,school_name,grade_label,classroom_label,period_key)
    values(ranking_room,'Calendar ranking','9','A','curso-2030-2031');
  insert into public.rankup_enrollments(id,student_id,classroom_id,period_key,status,reviewed_at)
    values(ranking_entry,student,ranking_room,'curso-2030-2031','approved',now());
  insert into public.rankup_ranking_preferences(enrollment_id,opted_in) values(ranking_entry,true);
  perform set_config('request.jwt.claim.sub',student::text,true);
  insert into public.rankup_grade_drafts(enrollment_id,exam_id,score)
    select ranking_entry,id,case ranking_kind when 'systematic' then 18 when 'partial' then 80 else 95 end
    from public.rankup_exams where grade_label='9' and period_key='curso-2030-2031';
  select id into final_exam from public.rankup_exams where grade_label='9' and period_key='curso-2030-2031' and ranking_kind='final' order by id limit 1;
  insert into public.rankup_grade_submissions(enrollment_id,exam_id,score,max_score,status,reviewed_at)
    select ranking_entry,id,case ranking_kind when 'systematic' then 18 when 'partial' then 80 else 95 end,max_score,'certified',now()
    from public.rankup_exams where grade_label='9' and period_key='curso-2030-2031' and id<>final_exam;
  if exists(select 1 from rankup_ranking_internal.classrooms_scored('9','curso-2030-2031',array[ranking_room])) then
    raise exception 'Incomplete calendar entered annual ranking'; end if;
  insert into public.rankup_grade_submissions(enrollment_id,exam_id,score,max_score,status,reviewed_at)
    values(ranking_entry,final_exam,95,100,'certified',now());
  select score into score_value from rankup_ranking_internal.classrooms_scored('9','curso-2030-2031',array[ranking_room]);
  if score_value is distinct from 89.5 then raise exception 'New calendar annual score incorrect: %',score_value; end if;

  -- Both engines must converge on a complete annual plan. The isolated fixture
  -- has two subjects, so use a policy minimum of two instead of the default three.
  perform set_config('request.jwt.claim.sub',admin::text,true);
  result:=public.rankup_checkpoint_admin('schedule',jsonb_build_object(
    'period',(select capture_period_id from public.rankup_exams where id=final_exam),
    'mode','cumulative','label','Definitivo','final',true,'minimum',2,
    'subjects',array['Español','Educación física'],
    'starts',greatest(current_date+1,date '2031-07-01'),'ends',greatest(current_date+2,date '2031-07-31')));
  perform rankup_ranking_internal.fill_scores((result->>'id')::uuid,array[ranking_entry]);
  if (select score from rankup_ranking_internal.checkpoint_scores
      where checkpoint=(result->>'id')::uuid and enrollment=ranking_entry) is distinct from score_value
    then raise exception 'Progressive and traditional final scores diverged'; end if;

  insert into public.rankup_classrooms(id,school_name,grade_label,classroom_label,period_key) values
    (room1,'Alias school','alias-9','A','alias-period-1'),(room2,'Alias school','alias-9','A','alias-period-2');
  insert into public.rankup_enrollments(id,student_id,classroom_id,period_key,status,reviewed_at) values
    (entry1,student,room1,'alias-period-1','approved',now()),(entry2,student,room2,'alias-period-2','approved',now());
  perform set_config('request.jwt.claim.sub',student::text,true);
  set local role authenticated;
  perform public.rankup_set_student_alias('Luna Azul');
  if exists(select 1 from public.rankup_ranking_preferences where enrollment_id in(entry1,entry2)) then raise exception 'Alias change created opt-in'; end if;
  perform public.rankup_set_ranking_preference(entry1,true);
  perform public.rankup_set_ranking_preference(entry2,false);
  perform public.rankup_set_student_alias('Sol_7');
  if (select count(*) from public.rankup_ranking_preferences where alias='Sol_7')<>3
    or not exists(select 1 from public.rankup_ranking_preferences where enrollment_id=entry1 and opted_in)
    or not exists(select 1 from public.rankup_ranking_preferences where enrollment_id=entry2 and not opted_in) then
    raise exception 'Alias not global or participation changed'; end if;
  begin
    update public.rankup_student_aliases set alias='Direct write';
    raise exception 'Direct alias write allowed';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.rankup_capture_periods(grade_label) values('malicious');
    raise exception 'Student edited calendar';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claim.sub',outsider::text,true);
  if exists(select 1 from public.rankup_student_aliases) or exists(select 1 from public.rankup_ranking_preferences) then
    raise exception 'Another identity exposed'; end if;
  begin
    perform public.rankup_set_student_alias('sol_7');
    raise exception 'Case insensitive alias collision accepted';
  exception when unique_violation then null; end;
  begin
    perform public.rankup_set_ranking_preference(entry1,true);
    raise exception 'Another enrollment changed';
  exception when insufficient_privilege then null; end;
  reset role;
  set local role anon;
  begin
    perform public.rankup_set_student_alias('Anon');
    raise exception 'Anonymous alias write allowed';
  exception when insufficient_privilege then null; end;
  reset role;
end;
$$;
