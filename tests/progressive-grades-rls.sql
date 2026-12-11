-- Fixtures are confined to the in-memory database created by the runner.
do $$
declare
  administrator uuid := '00000000-0000-4000-8000-000000000101';
  supervisor uuid := '00000000-0000-4000-8000-000000000102';
  student uuid := '00000000-0000-4000-8000-000000000103';
  outsider uuid := '00000000-0000-4000-8000-000000000104';
  room uuid := '00000000-0000-4000-8000-000000000110';
  entry uuid := '00000000-0000-4000-8000-000000000111';
  board uuid := '00000000-0000-4000-8000-000000000120';
  mp uuid := '00000000-0000-4000-8000-000000000131';
  hp uuid := '00000000-0000-4000-8000-000000000132';
  ms uuid := '00000000-0000-4000-8000-000000000133';
  hs uuid := '00000000-0000-4000-8000-000000000134';
  seminar uuid; hidden_slot uuid; shared_cut uuid; result jsonb; cut uuid; mixed uuid; bad uuid; ids uuid[]; n integer; value numeric;
begin
  insert into auth.users(id,email,email_confirmed_at) values
    (administrator,'admin@fixture.invalid',now()),(supervisor,'supervisor@fixture.invalid',now()),
    (student,'student@fixture.invalid',now()),(outsider,'outsider@fixture.invalid',now());
  insert into rankup_ranking_internal.catalog_admins values(administrator);
  insert into public.rankup_classrooms(id,school_name,grade_label,classroom_label,period_key)
    values(room,'Fixture school','cycle-9','A','cycle-fixture');
  insert into public.rankup_classroom_reviewers(reviewer_id,classroom_id) values(supervisor,room);
  insert into public.rankup_enrollments(id,student_id,classroom_id,period_key,status,reviewed_at)
    values(entry,student,room,'cycle-fixture','approved',now());
  insert into rankup_ranking_internal.plans values('cycle-9','cycle-fixture',array['Math','History'],array[date '2026-11-01']);
  insert into public.rankup_exams(id,grade_label,period_key,subject_label,exam_label,max_score,ranking_kind,ranking_month) values
    (mp,'cycle-9','cycle-fixture','Math','Partial 1',100,'partial',null),
    (hp,'cycle-9','cycle-fixture','History','Partial 1',100,'partial',null),
    (ms,'cycle-9','cycle-fixture','Math','Systematic 1',20,'systematic','2026-11-01'),
    (hs,'cycle-9','cycle-fixture','History','Systematic 1',20,'systematic','2026-11-01');
  -- Future exams must not exclude an otherwise complete first cycle.
  insert into public.rankup_exams(grade_label,period_key,subject_label,exam_label,max_score,ranking_kind)
    values('cycle-9','cycle-fixture','Math','Final',100,'final'),('cycle-9','cycle-fixture','History','Final',100,'final');
  insert into public.rankup_ranking_boards(id,school_label,grade_label,period_key,is_demo,minimum_participants)
    values(board,'Fixture school','cycle-9','cycle-fixture',true,1);
  insert into rankup_ranking_internal.board_classrooms values(room,board);

  perform set_config('request.jwt.claim.sub',administrator::text,true);
  set local role authenticated;
  result := public.rankup_manage_ranking_cycles('boards',null);
  if not exists(select 1 from jsonb_array_elements(result) x where x->>'id'=board::text and x->>'managed'='false') then
    raise exception 'Existing manually configured ranking cannot adopt cycles';
  end if;
  result := public.rankup_manage_ranking_cycles('save',board,null,'First partial',array[mp,hp]);
  cut := (result->>'id')::uuid;
  result := public.rankup_manage_ranking_cycles('close',board,cut,p_revision=>1);
  if result->>'closed_at' is null then raise exception 'Cycle did not close'; end if;
  begin
    perform public.rankup_manage_ranking_cycles('save',board,cut,'Changed',array[mp],2);
    raise exception 'Closed cycle was mutable';
  exception when serialization_failure then null; end;
  result := public.rankup_manage_ranking_cycles('save',board,null,'Missing subject',array[mp]);
  bad := (result->>'id')::uuid;
  begin
    perform public.rankup_manage_ranking_cycles('close',board,bad,p_revision=>1);
    raise exception 'Closed a cycle without all subjects';
  exception when check_violation then null; end;
  result := public.rankup_manage_ranking_cycles('save',board,null,'Mixed',array[mp,hp,ms]);
  bad := (result->>'id')::uuid;
  begin
    perform public.rankup_manage_ranking_cycles('close',board,bad,p_revision=>1);
    raise exception 'Allowed different component weights between subjects';
  exception when check_violation then null; end;

  perform set_config('request.jwt.claim.sub',student::text,true);
  begin
    perform public.rankup_manage_ranking_cycles('list',board);
    raise exception 'Student administered a cycle';
  exception when insufficient_privilege then null; end;
  begin
    perform public.rankup_process_grade_batch(entry,jsonb_build_array(
      jsonb_build_object('examId','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','score','10'),
      jsonb_build_object('examId','AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA','score','11')
    ),false);
    raise exception 'Case variants bypassed duplicate exam validation';
  exception when invalid_parameter_value then null; end;
  begin
    perform public.rankup_process_grade_batch(entry,jsonb_build_array(
      jsonb_build_object('examId',mp,'score','80'),jsonb_build_object('examId',hp,'score','101')
    ),false);
    raise exception 'Invalid batch was saved';
  exception when insufficient_privilege or check_violation then null; end;
  select count(*) into n from public.rankup_grade_drafts;
  if n <> 0 then raise exception 'Batch saved partially'; end if;
  result := public.rankup_process_grade_batch(entry,jsonb_build_array(
    jsonb_build_object('examId',mp,'score','80'),jsonb_build_object('examId',hp,'score','90')
  ),true);
  if jsonb_array_length(result) is distinct from 2 or result->0->'submission'->>'status' is distinct from 'pending' then
    raise exception 'Missing canonical submission response';
  end if;
  -- Same-score retry returns the active snapshots, not duplicate attempts.
  perform public.rankup_process_grade_batch(entry,jsonb_build_array(jsonb_build_object('examId',mp,'score','80')),true);
  select count(*) into n from public.rankup_grade_submissions;
  if n <> 2 then raise exception 'Retry duplicated attempts'; end if;
  begin
    perform public.rankup_process_grade_batch(entry,jsonb_build_array(jsonb_build_object('examId',mp,'score','81')),true);
    raise exception 'Changed the immutable submitted snapshot';
  exception when unique_violation then null; end;
  perform public.rankup_set_ranking_preference(entry,true);
  if jsonb_array_length(public.rankup_visible_ranking_cycles(entry)) < 1 then raise exception 'Own cycle metadata unavailable'; end if;
  select array_agg(id order by id) into ids from public.rankup_grade_submissions;
  select count(*) into n from public.rankup_cycle_standings(cut);
  if n <> 0 then raise exception 'Unpublished cycle leaked'; end if;

  perform set_config('request.jwt.claim.sub',outsider::text,true);
  if jsonb_array_length(public.rankup_visible_ranking_cycles(entry)) <> 0 then raise exception 'Other enrollment metadata leaked'; end if;
  if jsonb_array_length(public.rankup_reviewer_ranking_cycles()) <> 0 then raise exception 'Unassigned reviewer read cycle metadata'; end if;
  begin
    perform public.rankup_process_grade_batch(entry,jsonb_build_array(jsonb_build_object('examId',ms,'score','10')),false);
    raise exception 'Other account saved grades';
  exception when insufficient_privilege then null; end;
  begin
    perform public.rankup_review_grade_batch(ids,'certified');
    raise exception 'Unassigned reviewer certified grades';
  exception when serialization_failure then null; end;

  perform set_config('request.jwt.claim.sub',supervisor::text,true);
  if jsonb_array_length(public.rankup_reviewer_ranking_cycles()) < 1 then raise exception 'Assigned reviewer cannot see cycles'; end if;
  begin
    perform public.rankup_review_grade_batch(array[ids[1],gen_random_uuid()],'certified');
    raise exception 'Partial selection was certified';
  exception when serialization_failure then null; end;
  select count(*) into n from public.rankup_grade_submissions where status='certified';
  if n <> 0 then raise exception 'Review batch was not atomic'; end if;
  perform public.rankup_review_grade_batch(ids,'certified');
  select count(*) into n from public.rankup_grade_submissions where reviewed_at is not null and status='certified';
  if n <> 2 then raise exception 'Per-note audit missing'; end if;
  select count(*) into n from public.rankup_grade_drafts;
  if n <> 0 then raise exception 'Reviewer read private drafts'; end if;

  perform set_config('request.jwt.claim.sub',administrator::text,true);
  result := public.rankup_manage_ranking_cycles('preview',board,cut);
  if (result->>'eligible')::integer is distinct from 1 then raise exception 'Future exams excluded first-cycle participant'; end if;
  begin
    perform public.rankup_manage_ranking_cycles('publish',board,cut,p_expected_count=>2);
    raise exception 'Stale preview was published';
  exception when serialization_failure then null; end;
  perform public.rankup_manage_ranking_cycles('publish',board,cut,p_expected_count=>1);
  select score into value from public.rankup_cycle_standings(cut);
  if value is distinct from 85 then raise exception 'Partial-only scoring incorrect: %',value; end if;
  select score into value from public.rankup_school_standings(board);
  if value is distinct from 85 then raise exception 'School reader does not follow published cycle'; end if;
  result := public.rankup_manage_ranking_cycles('save',board,null,'Mixed complete',array[mp,hp,ms,hs]);
  mixed := (result->>'id')::uuid;
  perform public.rankup_manage_ranking_cycles('close',board,mixed,p_revision=>1);

  perform set_config('request.jwt.claim.sub',student::text,true);
  result := public.rankup_process_grade_batch(entry,jsonb_build_array(
    jsonb_build_object('examId',ms,'score','20'),jsonb_build_object('examId',hs,'score','10')
  ),true);
  select array_agg(id order by id) into ids from public.rankup_grade_submissions where status='pending';
  perform set_config('request.jwt.claim.sub',supervisor::text,true);
  perform public.rankup_review_grade_batch(ids,'certified');
  perform set_config('request.jwt.claim.sub',administrator::text,true);
  perform public.rankup_manage_ranking_cycles('publish',board,mixed,p_expected_count=>1);
  select score into value from public.rankup_cycle_standings(mixed);
  if value is distinct from 81 then raise exception 'Mixed-component normalization incorrect: %',value; end if;
  select score into value from public.rankup_cycle_standings(cut);
  if value is distinct from 85 then raise exception 'Previous cycle was replaced'; end if;

  -- One shared final is captured once and contributes to both subjects in a cycle.
  reset role;
  select id into seminar from public.rankup_exams where grade_label='cycle-9' and period_key='cycle-fixture' and subject_label='Math' and ranking_kind='final';
  select id into hidden_slot from public.rankup_exams where grade_label='cycle-9' and period_key='cycle-fixture' and subject_label='History' and ranking_kind='final';
  update public.rankup_exams set shared_subjects=array['Math','History'],assessment_format='seminar' where id=seminar;
  update public.rankup_exams set shared_source_id=seminar,assessment_format='seminar' where id=hidden_slot;
  set local role authenticated;
  perform set_config('request.jwt.claim.sub',administrator::text,true);
  result := public.rankup_manage_ranking_cycles('list',board);
  if exists(select 1 from jsonb_array_elements(result->'exams') x where (x->>'id')::uuid=hidden_slot) then raise exception 'Hidden shared slot exposed in cycle catalog'; end if;
  begin
    perform public.rankup_manage_ranking_cycles('save',board,null,'Hidden slot',array[hidden_slot]);
    raise exception 'Hidden shared slot accepted';
  exception when check_violation then null; end;
  result := public.rankup_manage_ranking_cycles('save',board,null,'Shared final',array[seminar]);
  shared_cut := (result->>'id')::uuid;
  if jsonb_array_length(result->'exams') is distinct from 2 then raise exception 'Shared subject coverage missing'; end if;
  perform public.rankup_manage_ranking_cycles('close',board,shared_cut,p_revision=>1);
  perform set_config('request.jwt.claim.sub',student::text,true);
  perform public.rankup_process_grade_batch(entry,jsonb_build_array(jsonb_build_object('examId',seminar,'score','88')),true);
  select array_agg(id) into ids from public.rankup_grade_submissions where exam_id=seminar;
  perform set_config('request.jwt.claim.sub',supervisor::text,true);
  perform public.rankup_review_grade_batch(ids,'certified');
  perform set_config('request.jwt.claim.sub',administrator::text,true);
  perform public.rankup_manage_ranking_cycles('publish',board,shared_cut,p_expected_count=>1);
  select score into value from public.rankup_cycle_standings(shared_cut);
  if value is distinct from 88 then raise exception 'Shared cycle score incorrect: %',value; end if;

  perform set_config('request.jwt.claim.sub',student::text,true);
  perform public.rankup_set_ranking_preference(entry,false);
  select count(*) into n from public.rankup_cycle_standings(cut);
  if n <> 0 then raise exception 'Withdrawal did not remove alias'; end if;
  perform public.rankup_set_ranking_preference(entry,true);
  reset role;
  update public.rankup_ranking_boards set is_demo=false,minimum_participants=3 where id=board;
  set local role authenticated;
  select count(*) into n from public.rankup_cycle_standings(cut);
  if n <> 0 then raise exception 'Privacy floor not enforced after publication'; end if;
  perform set_config('request.jwt.claim.sub',administrator::text,true);
  begin
    perform public.rankup_manage_ranking_cycles('publish',board,cut,p_expected_count=>1);
    raise exception 'Published below privacy floor';
  exception when check_violation then null; end;
  reset role;
  set local role anon;
  begin
    perform public.rankup_cycle_standings(cut);
    raise exception 'Anonymous ranking access granted';
  exception when insufficient_privilege then null; end;
  reset role;
end;
$$;
