insert into auth.users(id,email,email_confirmed_at) values
  (md5('create-linked-classroom-admin')::uuid,'create-linked-classroom-admin@example.test',now()),
  (md5('create-linked-classroom-student')::uuid,'create-linked-classroom-student@example.test',now());
insert into rankup_ranking_internal.catalog_admins values (md5('create-linked-classroom-admin')::uuid);
insert into rankup_ranking_internal.municipalities(id,country_code,region_code,region_name,municipality_code,name,source_reference)
  values(md5('create-linked-classroom-town')::uuid,'CU','QA','Prueba','QA-CLS','Prueba','Fixture rollback');
insert into rankup_ranking_internal.schools(id,municipality_id,school_code,name,source_reference) values
  (md5('create-linked-school-a')::uuid,md5('create-linked-classroom-town')::uuid,'QA-CLS-1','Escuela homónima','Fixture rollback'),
  (md5('create-linked-school-b')::uuid,md5('create-linked-classroom-town')::uuid,'QA-CLS-2','Escuela homónima','Fixture rollback');
insert into rankup_ranking_internal.catalog_drafts(grade_label,period_key,plan,activated_at)
  values('10','curso-2076-2077','{"months":["2076-09","2076-10","2076-11","2076-12","2077-01","2077-02","2077-03","2077-04","2077-05","2077-06"]}',now());
insert into rankup_ranking_internal.plans(grade_label,period_key,subjects,academic_months)
  values('10','curso-2076-2077',array['Historia'],array[date '2076-09-01']);

set local role authenticated;
select set_config('request.jwt.claim.sub',md5('create-linked-classroom-student')::uuid::text,true);
do $test$
begin
  begin
    perform public.rankup_create_classroom_for_school(md5('create-linked-school-a')::uuid,'10','curso-2076-2077','A');
    raise exception 'Student created classroom';
  exception when insufficient_privilege then null; end;
end $test$;
select set_config('request.jwt.claim.sub',md5('create-linked-classroom-admin')::uuid::text,true);
do $test$
declare
  a uuid;
  b uuid;
  sa uuid := md5('create-linked-school-a')::uuid;
  sb uuid := md5('create-linked-school-b')::uuid;
  p text := 'curso-2076-2077';
begin
  begin
    perform public.rankup_create_classroom_for_school(md5('missing-school')::uuid,'10',p,'A');
    raise exception 'Missing school accepted';
  exception when no_data_found then null; end;
  begin
    perform public.rankup_create_classroom_for_school(sa,'10','not-an-active-plan','A');
    raise exception 'Missing plan accepted';
  exception when check_violation then null; end;
  a := (public.rankup_create_classroom_for_school(sa,'10',p,'A')->>'id')::uuid;
  b := (public.rankup_create_classroom_for_school(sb,'10',p,'A')->>'id')::uuid;
  perform set_config('rankup_test.room_a',a::text,true);
  perform set_config('rankup_test.room_b',b::text,true);
  begin
    perform public.rankup_create_classroom_for_school(sa,'10',p,'a');
    raise exception 'Duplicate classroom accepted';
  exception when unique_violation then null; end;
end $test$;
reset role;

do $test$
begin
  if (select count(*) from public.rankup_classrooms where period_key='curso-2076-2077') <> 2 then
    raise exception 'Unexpected persisted classroom count in fixture';
  end if;
  if not exists(select 1 from public.rankup_classrooms c
    join rankup_ranking_internal.managed_classrooms m on m.classroom_id=c.id
    join rankup_ranking_internal.classroom_schools l on l.classroom_id=c.id
    where c.id=current_setting('rankup_test.room_a')::uuid and l.school_id=md5('create-linked-school-a')::uuid
      and c.school_name='Escuela homónima' and not c.accepting_requests)
    or not exists(select 1 from rankup_ranking_internal.classroom_schools
      where classroom_id=current_setting('rankup_test.room_b')::uuid and school_id=md5('create-linked-school-b')::uuid) then
    raise exception 'Canonical classroom link missing';
  end if;
end $test$;
