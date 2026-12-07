
insert into auth.users(id,email,email_confirmed_at)
select md5('ranking-qa-'||i)::uuid,'ranking-qa-'||i||'@example.test',now()
from generate_series(1,5) i;
insert into rankup_ranking_internal.catalog_admins values (md5('ranking-qa-1')::uuid);

set local role authenticated;
select set_config('request.jwt.claim.sub',md5('ranking-qa-1')::uuid::text,true);
do $test$
declare
 p text := 'publication-qa';
 a uuid; b uuid; other uuid; board uuid; got jsonb;
begin
 perform public.rankup_catalog_manage('save','9',p,'{"months":["2027-02"],"subjects":[{"label":"Biología","systematics":[1],"partials":1,"final":true,"finalFormat":"seminar"},{"label":"Física","systematics":[1],"partials":1,"final":true,"finalFormat":"seminar"}],"finalSeminars":[{"label":"Ciencias","subjects":["Biología","Física"]}]}',0);
 perform public.rankup_catalog_manage('activate','9',p,null,1);
 a := (public.rankup_manage_classrooms('create','9',p,'Escuela QA','A')->>'id')::uuid;
 b := (public.rankup_manage_classrooms('create','9',p,'Escuela QA','B')->>'id')::uuid;
 other := (public.rankup_manage_classrooms('create','9',p,'Otra escuela QA','A')->>'id')::uuid;
 perform public.rankup_manage_classrooms('assign',p_classroom=>b,p_reviewer_email=>'ranking-qa-5@example.test');
 if jsonb_array_length(public.rankup_manage_school_rankings('list')->'classrooms') <> 3 then
   raise exception 'Eligible classroom list mismatch'; end if;
 begin
   perform public.rankup_manage_school_rankings('create',array[a,other]);
   raise exception 'Mixed schools allowed';
 exception when check_violation then null; end;
 board := (public.rankup_manage_school_rankings('create',array[a,b])->>'id')::uuid;
 perform set_config('rankup.test.pub_board',board::text,true);
 perform set_config('rankup.test.pub_a',a::text,true);
 perform set_config('rankup.test.pub_b',b::text,true);
 if exists(select 1 from public.rankup_ranking_boards where id=board) then
   raise exception 'Draft visible through official data API'; end if;
 if exists(select 1 from public.rankup_school_standings(board)) then
   raise exception 'Draft standings visible'; end if;
 got:=public.rankup_manage_school_rankings('preview',p_board=>board);
 if (got->>'eligible')::int<>0 or jsonb_array_length(got->'classrooms')<>2 or (got->>'published')::boolean then
   raise exception 'Draft preview mismatch'; end if;
 begin
   perform public.rankup_manage_school_rankings('create',array[a]);
   raise exception 'Duplicate ranking allowed';
 exception when unique_violation then null; end;
end $test$;
reset role;

insert into public.rankup_enrollments(id,student_id,classroom_id,period_key,status,reviewed_at)
select md5('ranking-entry-'||i)::uuid, md5('ranking-qa-'||i)::uuid,
  current_setting(case when i=4 then 'rankup.test.pub_b' else 'rankup.test.pub_a' end)::uuid,
  'publication-qa','approved',now() from generate_series(2,4) i;
insert into public.rankup_ranking_preferences(enrollment_id,opted_in)
select md5('ranking-entry-'||i)::uuid,true from generate_series(2,4) i;
select set_config('rankup.test.hidden_slot',id::text,true)
from public.rankup_exams where period_key='publication-qa' and shared_source_id is not null;
alter table public.rankup_grade_submissions disable trigger rankup_snapshot_grade_submission;
insert into public.rankup_grade_submissions(enrollment_id,exam_id,score,max_score,status,reviewed_at)
select md5('ranking-entry-'||i)::uuid,x.id,case when ranking_kind='final' then 80 else x.max_score end,x.max_score,
 'certified', now()
from generate_series(2,4) i cross join public.rankup_exams x
where x.period_key='publication-qa' and x.shared_source_id is null and (i<>4 or ranking_kind <> 'final');
alter table public.rankup_grade_submissions enable trigger rankup_snapshot_grade_submission;

set local role authenticated;
select set_config('request.jwt.claim.sub',md5('ranking-qa-2')::uuid::text,true);
do $test$
begin
 if (select count(*) from public.rankup_exams where period_key='publication-qa' and ranking_kind='final') <> 1
   or (select count(*) from public.rankup_exams where period_key='publication-qa' and shared_subjects=array['Biología','Física']) <> 1 then
   raise exception 'Student did not see exactly one shared exam covering both subjects';
 end if;
end $test$;
do $test$
begin
 begin
   perform public.rankup_manage_school_rankings('list');
   raise exception 'Student accessed management';
 exception when insufficient_privilege then null; end;
 begin
   perform rankup_ranking_internal.school_scored(current_setting('rankup.test.pub_board')::uuid);
   raise exception 'Student accessed private scorer';
 exception when insufficient_privilege then null; end;
end $test$;

select set_config('request.jwt.claim.sub',md5('ranking-qa-4')::uuid::text,true);
do $test$
declare
  entry uuid := md5('ranking-entry-4')::uuid;
  shared_exam uuid;
begin
  select id into strict shared_exam from public.rankup_exams
  where period_key='publication-qa' and ranking_kind='final';
  begin
    perform public.rankup_save_grade_draft(entry,current_setting('rankup.test.hidden_slot')::uuid,99);
    raise exception 'Student can submit a separate mark for a hidden slot';
  exception when insufficient_privilege then null; end;
  perform public.rankup_save_grade_draft(entry,shared_exam,80);
  insert into public.rankup_grade_submissions(enrollment_id,exam_id) values(entry,shared_exam);
  if (select count(*) from public.rankup_grade_submissions where enrollment_id=entry and status='pending') <> 1 then
    raise exception 'One shared mark did not produce exactly one review item';
  end if;
end
$test$;
select set_config('request.jwt.claim.sub',md5('ranking-qa-1')::uuid::text,true);
do $test$
declare b uuid := current_setting('rankup.test.pub_board')::uuid; v jsonb;
begin
 v:=public.rankup_manage_school_rankings('preview',p_board=>b);
 if (v->>'eligible')::int<>2 or v ? 'standings' or v ? 'score' then
   raise exception 'Private preview did not return the expected aggregate only'; end if;
 begin
   perform public.rankup_manage_school_rankings('publish',p_board=>b,p_expected_count=>2);
   raise exception 'Published under minimum';
 exception when check_violation then null; end;
end $test$;

select set_config('request.jwt.claim.sub',md5('ranking-qa-5')::uuid::text,true);
update public.rankup_grade_submissions set status='certified'
where enrollment_id=md5('ranking-entry-4')::uuid and status='pending';
select set_config('request.jwt.claim.sub',md5('ranking-qa-1')::uuid::text,true);
do $test$
declare b uuid := current_setting('rankup.test.pub_board')::uuid;
begin
 begin
   perform public.rankup_manage_school_rankings('publish',p_board=>b,p_expected_count=>2);
   raise exception 'Stale preview authorized publication';
 exception when serialization_failure then null; end;
 if exists(select 1 from public.rankup_ranking_boards where id=b) then
   raise exception 'Failed publish changed visibility'; end if;
 if (public.rankup_manage_school_rankings('preview',p_board=>b)->>'eligible')::int<>3 then
   raise exception 'Preview did not count the newly certified participant'; end if;
 if not (public.rankup_manage_school_rankings('publish',p_board=>b,p_expected_count=>3)->>'published')::boolean then
   raise exception 'Confirmed publication failed'; end if;
end $test$;
select set_config('request.jwt.claim.sub',md5('ranking-qa-4')::uuid::text,true);
do $test$
declare b uuid := current_setting('rankup.test.pub_board')::uuid;
begin
 if not exists(select 1 from public.rankup_ranking_boards where id=b) then
   raise exception 'Published board cannot be read'; end if;
 if (select count(*) from public.rankup_school_standings(b) where "position"=1 and score=90)<>3 then
   raise exception 'Published standings do not match shared calculation'; end if;
 perform public.rankup_set_ranking_preference(md5('ranking-entry-4')::uuid,false);
 if exists(select 1 from public.rankup_school_standings(b)) then
   raise exception 'Published rows remained visible below the privacy threshold'; end if;
end $test$;
reset role;
