-- Only in the disposable runner. Dates are relative to the official zone.
do $$
declare
  admin uuid := gen_random_uuid(); room uuid := gen_random_uuid(); period uuid := gen_random_uuid();
  future uuid := gen_random_uuid(); day date := (now() at time zone 'America/Havana')::date;
  request jsonb; cut uuid; result jsonb; person uuid; entry uuid; i int; original uuid;
  town uuid; school uuid; campus uuid; region text; level text; enrollment uuid;
begin
  insert into auth.users(id,email,email_confirmed_at) values(admin,'official-admin@test.invalid',now());
  insert into rankup_ranking_internal.catalog_admins values(admin);
  insert into public.rankup_classrooms(id,school_name,grade_label,classroom_label,period_key)
    values(room,'Official','9','A','official-test');
  insert into rankup_ranking_internal.managed_classrooms(classroom_id) values(room);
  insert into rankup_ranking_internal.plans values('9','official-test',array['Math','Spanish','History','Physics'],array[day]);
  insert into public.rankup_capture_periods(id,grade_label,period_key,key,label,kind,coverage_start,coverage_end,capture_date,sequence)
    values(period,'9','official-test','first','First','systematic',day,day,day,1),
          (future,'9','official-test','next','Next','systematic',day+32,day+32,day+32,2);
  insert into public.rankup_exams(grade_label,period_key,subject_label,exam_label,max_score,ranking_kind,ranking_month,capture_period_id)
    select '9','official-test',s,p.label,20,p.kind,date_trunc('month',p.coverage_start)::date,p.id
    from public.rankup_capture_periods p cross join unnest(array['Math','Spanish','History','Physics']) s where p.id in (period,future);
  request := jsonb_build_object('period',period,'mode','cumulative','label','Opening','starts',day,
    'ends',day+5,'minimum',3,'subjects',array['Math','Spanish','History'],'final',false);
  perform set_config('request.jwt.claim.sub',admin::text,true);
  set local role authenticated;
  begin
    perform public.rankup_checkpoint_admin('schedule',request || jsonb_build_object('period',future));
    raise exception 'Future period accepted early';
  exception when check_violation then null; end;
  begin
    perform public.rankup_checkpoint_admin('schedule',request || '{"minimum":4}');
    raise exception 'Insufficient subjects accepted';
  exception when check_violation then null; end;
  result:=public.rankup_checkpoint_admin('preview',request);
  if result->>'requirements' is distinct from '3' then raise exception 'Preview failed'; end if;
  cut := (public.rankup_checkpoint_admin('schedule',request)->>'id')::uuid;
  perform public.rankup_checkpoint_admin('list','{}');
  reset role;
  alter table public.rankup_grade_submissions disable trigger rankup_snapshot_grade_submission;
  for i in 1..4 loop
    person := md5('official'||i)::uuid;
    entry := md5('entry'||i)::uuid;
    insert into auth.users(id,email,email_confirmed_at) values(person,i||'@official.invalid',now());
    insert into public.rankup_enrollments(id,student_id,classroom_id,period_key,status,reviewed_at)
      values(entry,person,room,'official-test','approved',now());
    insert into public.rankup_grade_submissions(enrollment_id,exam_id,score,max_score,status,reviewed_at)
    select entry,x.id,case when x.capture_period_id=future then 20 else
      (case x.subject_label when 'Math' then (array[95,90,98,100])[i] when 'Spanish' then (array[90,98,95,100])[i]
        when 'History' then (array[92,95,96,100])[i] else 100 end)/5.0 end,20,'certified',now()
    from public.rankup_exams x where x.period_key='official-test' and not (i=4 and x.subject_label='History' and x.capture_period_id=period);
    perform set_config('request.jwt.claim.sub',person::text,true);
    set local role authenticated;
    perform public.rankup_checkpoint_consent(entry,'classroom',true);
    result := public.rankup_checkpoint_report(entry,'classroom','cumulative',null,1);
    if i<3 and result->'rows'<>'[]'::jsonb then raise exception 'Privacy failure'; end if;
    reset role;
  end loop;
  alter table public.rankup_grade_submissions enable trigger rankup_snapshot_grade_submission;
  if result#>>'{me,position}' is not null or result#>>'{me,certified}'<>'2' then raise exception 'Incomplete student ranked %',result; end if;
  if jsonb_path_query_array(result,'$.rows[*].score') is distinct from '[96.33,94.33,92.33]'::jsonb then raise exception 'Wrong ranking %',result; end if;
  select g.id into strict original from public.rankup_grade_submissions g join public.rankup_exams x on x.id=g.exam_id
    where g.enrollment_id=md5('entry1')::uuid and x.subject_label='Spanish' and x.capture_period_id=period;
  insert into rankup_ranking_internal.correction_officers values(admin);
  set local role authenticated;
  begin
    perform public.rankup_correct_certificate(original,18,19.2,'Student attempt');
    raise exception 'Student changed certification';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claim.sub',admin::text,true);
  perform public.rankup_correct_certificate(original,18,19.2,'Corrected grade sheet');
  perform set_config('request.jwt.claim.sub',person::text,true);
  result:=public.rankup_checkpoint_report(entry,'classroom','cumulative',null,1);
  if jsonb_path_query_array(result,'$.rows[*].position') is distinct from '[1,2,2]'::jsonb then raise exception 'Correction failed %',result; end if;
  if jsonb_array_length(public.rankup_current_checkpoints(entry)->0->'exam_ids') is distinct from 3 then raise exception 'Wrong grade form scope'; end if;
  begin
    perform public.rankup_checkpoint_report(md5('entry1')::uuid,'classroom','cumulative',null,1);
    raise exception 'Other enrollment accessible';
  exception when insufficient_privilege then null; end;
  begin
    perform public.rankup_checkpoint_admin('list','{}');
    raise exception 'Student read catalog';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claim.sub',md5('official1')::uuid::text,true);
  result := public.rankup_checkpoint_report(md5('entry1')::uuid,'classroom','cumulative',null,1);
  if result#>>'{me,change}' is distinct from '1' then raise exception 'Position change missing %',result; end if;
  perform public.rankup_checkpoint_consent(md5('entry1')::uuid,'classroom',false);
  result := public.rankup_checkpoint_report(md5('entry1')::uuid,'classroom','cumulative',null,1);
  if result->'rows' is distinct from '[]'::jsonb then raise exception 'Withdrawal failed'; end if;
  reset role;
  -- A late certification admits the fourth student. A withdrawal after closing
  -- leaves three visible participants without changing the archived edition.
  alter table public.rankup_grade_submissions disable trigger rankup_snapshot_grade_submission;
  insert into public.rankup_grade_submissions(enrollment_id,exam_id,score,max_score,status,reviewed_at)
    select entry,id,0,20,'certified',now() from public.rankup_exams
    where capture_period_id=period and subject_label='History';
  alter table public.rankup_grade_submissions enable trigger rankup_snapshot_grade_submission;
  perform public.rankup_checkpoint_consent(md5('entry1')::uuid,'classroom',true);
  perform rankup_ranking_internal.publish_due_checkpoints();
  result:=public.rankup_checkpoint_report(md5('entry1')::uuid,'classroom','cumulative',null,1);
  if result#>>'{rows,3,score}' is distinct from '66.67' then raise exception 'Zero or late certification lost %',result; end if;
  -- Four schools across three municipalities and two provinces.
  select id,region_code into strict town,region from rankup_ranking_internal.municipalities
    where country_code='CU' order by region_code,municipality_code limit 1;
  alter table public.rankup_grade_submissions disable trigger rankup_snapshot_grade_submission;
  for i in 1..4 loop
    if i=3 then
      select id into strict town from rankup_ranking_internal.municipalities
        where country_code='CU' and region_code=region and id<>town limit 1;
    elsif i=4 then
      select id into strict town from rankup_ranking_internal.municipalities
        where country_code='CU' and region_code<>region limit 1;
    end if;
    school:=gen_random_uuid();
    campus:=case when i=1 then room else gen_random_uuid() end;
    insert into rankup_ranking_internal.schools(id,municipality_id,school_code,name,source_reference)
      values(school,town,'OFFICIAL-'||i,'Official '||i,'Test fixture');
    if i>1 then
      insert into public.rankup_classrooms(id,school_name,grade_label,classroom_label,period_key)
        values(campus,'Official '||i,'9','A','official-test');
      insert into rankup_ranking_internal.managed_classrooms(classroom_id) values(campus);
    end if;
    insert into rankup_ranking_internal.classroom_schools(classroom_id,school_id) values(campus,school);
    if i>1 then
      insert into auth.users(id,email,email_confirmed_at)
        select md5('geo-user'||i||'-'||j)::uuid,i||'-'||j||'@geo.invalid',now() from generate_series(1,34) j;
      insert into public.rankup_enrollments(id,student_id,classroom_id,period_key,status,reviewed_at)
        select md5('geo-entry'||i||'-'||j)::uuid,md5('geo-user'||i||'-'||j)::uuid,campus,'official-test','approved',now()
        from generate_series(1,34) j;
      insert into public.rankup_grade_submissions(enrollment_id,exam_id,score,max_score,status,reviewed_at)
        select e.id,x.id,20,20,'certified',now() from public.rankup_enrollments e cross join public.rankup_exams x
        where e.classroom_id=campus and x.capture_period_id=period;
    end if;
  end loop;
  alter table public.rankup_grade_submissions enable trigger rankup_snapshot_grade_submission;
  for enrollment,person in select id,student_id from public.rankup_enrollments where period_key='official-test' loop
    perform set_config('request.jwt.claim.sub',person::text,true);
    foreach level in array array['school','municipality','province','country'] loop
      perform public.rankup_checkpoint_consent(enrollment,level,true);
    end loop;
  end loop;
  perform set_config('request.jwt.claim.sub',md5('official1')::uuid::text,true);
  foreach level in array array['classroom','school','municipality','province','country'] loop
    result:=public.rankup_checkpoint_report(md5('entry1')::uuid,level,'cumulative',null,1);
    if result#>>'{me,score}' is distinct from '94.33' or result->'rows'->0 ? 'enrollment'
      then raise exception 'Territorial parity or privacy failed % %',level,result; end if;
  end loop;
  if result#>>'{me,position}' is distinct from '104' or jsonb_array_length(result->'rows')<>10
    then raise exception 'Top 100 truncated personal rank %',result; end if;
  result:=public.rankup_checkpoint_report(md5('entry1')::uuid,'country','cumulative',null,11);
  if jsonb_array_length(result->'rows')<>6 then raise exception 'Incorrect last page'; end if;
  update rankup_ranking_internal.checkpoints set ends=day where id=cut;
  perform public.rankup_checkpoint_consent(md5('entry1')::uuid,'country',false);
  set constraints all immediate;
  if exists(select 1 from rankup_ranking_internal.checkpoint_changes where checkpoint=cut)
    or exists(select 1 from rankup_ranking_internal.checkpoint_results r where r.enrollment=md5('entry1')::uuid
      and publication=(select max(id) from rankup_ranking_internal.checkpoint_publications where checkpoint=cut and scope='country'))
    then raise exception 'Closing change did not reach the archived edition'; end if;
  set constraints all deferred;
  update rankup_ranking_internal.checkpoints set starts=day-5,ends=day-1 where id=cut;
  perform public.rankup_checkpoint_consent(md5('entry1')::uuid,'classroom',false);
  result:=public.rankup_checkpoint_report(md5('entry1')::uuid,'classroom','cumulative',cut,1);
  if result->>'total' is distinct from '3' or result#>>'{me,position}' is not null then raise exception 'Historical privacy failed %',result; end if;
  person:=gen_random_uuid();
  entry:=gen_random_uuid();
  insert into auth.users(id,email,email_confirmed_at) values(person,'applicant@official.invalid',now());
  insert into public.rankup_enrollments(id,student_id,classroom_id,period_key) values(entry,person,room,'official-test');
  perform set_config('request.jwt.claim.sub',person::text,true);
  set local role authenticated;
  begin
    perform public.rankup_checkpoint_report(entry,'classroom','cumulative',cut,1);
    raise exception 'Pending applicant read history';
  exception when insufficient_privilege then null; end;
  reset role;
end $$;
