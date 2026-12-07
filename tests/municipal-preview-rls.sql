insert into auth.users(id,email,email_confirmed_at)
select md5('municipal-qa-'||i)::uuid,'municipal-qa-'||i||'@example.test',now()
from generate_series(1,8) i;
insert into rankup_ranking_internal.catalog_admins values (md5('municipal-qa-1')::uuid);

set local role authenticated;
select set_config('request.jwt.claim.sub',md5('municipal-qa-1')::uuid::text,true);
do $test$
declare
  m uuid; elsewhere uuid; s uuid; i int; room uuid;
  p text := 'municipal-qa';
begin
  perform public.rankup_catalog_manage('save','9',p,'{"months":["2027-02"],"subjects":[{"label":"Historia","systematics":[1],"partials":1,"final":true}]}',0);
  perform public.rankup_catalog_manage('activate','9',p,null,1);
  m := (public.rankup_manage_territorial_catalog('municipality','{"country":"CU","regionCode":"31","region":"Las Tunas","municipalityCode":"QA1","name":"Municipio A","source":"QA fixture"}')->>'id')::uuid;
  elsewhere := (public.rankup_manage_territorial_catalog('municipality','{"country":"CU","regionCode":"31","region":"Las Tunas","municipalityCode":"QA2","name":"Municipio B","source":"QA fixture"}')->>'id')::uuid;
  perform set_config('rankup.test.municipality',m::text,true);
  for i in 1..4 loop
    room := (public.rankup_manage_classrooms('create','9',p,'Escuela '||i,'A')->>'id')::uuid;
    perform set_config('rankup.test.municipal_room_'||i,room::text,true);
    if i < 4 then
      s := (public.rankup_manage_territorial_catalog('school',jsonb_build_object('municipalityId',case when i=3 then elsewhere else m end,'schoolCode','TEST-'||i,'name','Escuela '||i,'source','QA fixture'))->>'id')::uuid;
      perform public.rankup_manage_territorial_catalog('link',jsonb_build_object('classroomId',room,'schoolId',s,'confirmed',true));
    end if;
  end loop;
end $test$;
reset role;

insert into public.rankup_enrollments(id,student_id,classroom_id,period_key,status,reviewed_at)
select md5('municipal-entry-'||i)::uuid,md5('municipal-qa-'||i)::uuid,
current_setting('rankup.test.municipal_room_'||case when i in (4,7,8) then 2 when i=5 then 3 when i=6 then 4 else 1 end)::uuid,
'municipal-qa','approved',now() from generate_series(2,8) i;
insert into public.rankup_ranking_preferences(enrollment_id,opted_in)
select md5('municipal-entry-'||i)::uuid,i<>8 from generate_series(2,8) i;
alter table public.rankup_grade_submissions disable trigger rankup_snapshot_grade_submission;
insert into public.rankup_grade_submissions(enrollment_id,exam_id,score,max_score,status,reviewed_at)
select md5('municipal-entry-'||i)::uuid,x.id,x.max_score*case when i=2 then .9 when i in (3,4) then .8 else 1 end,x.max_score,
case when i=7 and ranking_kind='final' then 'pending' else 'certified' end,
case when i=7 and ranking_kind='final' then null else now() end
from generate_series(2,8) i cross join public.rankup_exams x where x.period_key='municipal-qa';
alter table public.rankup_grade_submissions enable trigger rankup_snapshot_grade_submission;

set local role anon;
do $test$
begin
  begin
    perform public.rankup_municipal_preview(current_setting('rankup.test.municipality')::uuid,'9','municipal-qa');
    raise exception 'Anonymous preview access';
  exception when insufficient_privilege then null; end;
end $test$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub',md5('municipal-qa-2')::uuid::text,true);
do $test$
begin
  begin
    perform public.rankup_municipal_preview(current_setting('rankup.test.municipality')::uuid,'9','municipal-qa');
    raise exception 'Student preview access';
  exception when insufficient_privilege then null; end;
  begin
    perform rankup_ranking_internal.classrooms_scored('9','municipal-qa',array[current_setting('rankup.test.municipal_room_1')::uuid]);
    raise exception 'Student scorer access';
  exception when insufficient_privilege then null; end;
end $test$;
select set_config('request.jwt.claim.sub',md5('municipal-qa-1')::uuid::text,true);
do $test$
declare x jsonb;
begin
  x:=public.rankup_municipal_preview(current_setting('rankup.test.municipality')::uuid,'9','municipal-qa');
  if (x->>'eligible')::int<>3 or (x->>'schools')::int<>2 or jsonb_array_length(x->'standings')<>3
    or x#>>'{standings,0,position}'<>'1' or (x#>>'{standings,0,score}')::numeric<>90
    or x#>>'{standings,1,position}'<>'2' or x#>>'{standings,2,position}'<>'2'
    or exists (select 1 from jsonb_array_elements(x->'standings') s(v) where v - 'alias' - 'position' - 'score' <> '{}'::jsonb) then
    raise exception 'Municipal ranking or privacy mismatch'; end if;
  begin
    perform public.rankup_municipal_preview(current_setting('rankup.test.municipality')::uuid,'9','unknown');
    raise exception 'Invalid period accepted';
  exception when no_data_found then null; end;
end $test$;
select set_config('request.jwt.claim.sub',md5('municipal-qa-4')::uuid::text,true);
select public.rankup_set_ranking_preference(md5('municipal-entry-4')::uuid,false);
select set_config('request.jwt.claim.sub',md5('municipal-qa-1')::uuid::text,true);
do $test$
declare x jsonb;
begin
  x:=public.rankup_municipal_preview(current_setting('rankup.test.municipality')::uuid,'9','municipal-qa');
  if x->>'schools'<>'1' or x->>'eligible'<>'2' or x->'standings'<>'[]'::jsonb then
    raise exception 'Standings visible after dropping to one school'; end if;
end $test$;
reset role;
