-- Exercise the real admin RPCs; do not seed any annual mappings or flags.
insert into auth.users(id,email,email_confirmed_at)
select md5('auto-year-' || k)::uuid, 'auto-year-' || k || '@example.test', now()
from unnest(array['admin','student','a','b','c']) k;
insert into rankup_ranking_internal.catalog_admins values (md5('auto-year-admin')::uuid);
insert into rankup_ranking_internal.municipalities(id,country_code,region_code,region_name,municipality_code,name,source_reference)
values(md5('auto-year-municipality')::uuid,'CU','QA','Prueba','QA-AUTO','Prueba','Fixture rollback');
insert into rankup_ranking_internal.schools(id,municipality_id,school_code,name,source_reference)
values(md5('auto-year-school')::uuid,md5('auto-year-municipality')::uuid,'QA-AUTO','Escuela ficticia','Fixture rollback');

set local role authenticated;
select set_config('request.jwt.claim.sub',md5('auto-year-admin')::uuid::text,true);
do $test$
declare
  p constant text := 'curso-2081-2082';
  legacy constant text := 'curso-2082-2083';
  school constant uuid := md5('auto-year-school')::uuid;
  plan jsonb := '{"months":["2081-09","2081-10","2081-11","2081-12","2082-01","2082-02","2082-03","2082-04","2082-05","2082-06"],"subjects":[{"label":"Historia","systematics":[1,1,1,1,1,1,1,1,1,1],"partials":2,"final":true}]}';
begin
  perform public.rankup_catalog_manage('save','10',p,plan,0);
  perform public.rankup_catalog_manage('activate','10',p,null,1);
  plan := jsonb_set(plan,'{months}','["2082-09","2082-10","2082-11","2082-12","2083-01","2083-02","2083-03","2083-04","2083-05","2083-06"]');
  perform public.rankup_catalog_manage('save','10',legacy,plan,0);
  perform public.rankup_catalog_manage('activate','10',legacy,null,1);
end $test$;
reset role;

-- A previously created room with no reconciliation is not auto-converted.
insert into public.rankup_classrooms(id,school_name,grade_label,classroom_label,period_key,accepting_requests)
values(md5('auto-year-legacy')::uuid,'Escuela antigua','10','Original','curso-2082-2083',true);

set local role authenticated;
select set_config('request.jwt.claim.sub',md5('auto-year-admin')::uuid::text,true);
do $test$
declare
  p constant text := 'curso-2081-2082';
  school constant uuid := md5('auto-year-school')::uuid;
  created uuid;
  legacy_rpc_room uuid;
  k text;
begin
  perform public.rankup_create_classroom_for_school(school,'10','curso-2082-2083','Nuevo');
  foreach k in array array['a','b','c'] loop
    created := (public.rankup_create_classroom_for_school(school,'10',p,upper(k))->>'id')::uuid;
    perform set_config('rankup_test.auto_' || k,created::text,true);
    perform public.rankup_manage_classrooms('assign',p_classroom=>created,p_reviewer_email=>'auto-year-' || k || '@example.test');
    if k <> 'c' then
      perform public.rankup_manage_classrooms('admissions',p_classroom=>created,p_open=>true);
    end if;
  end loop;
  legacy_rpc_room := (public.rankup_manage_classrooms('create',p_grade=>'10',p_period=>p,p_school=>'Otra escuela',p_label=>'Sin mapa')->>'id')::uuid;
  perform public.rankup_manage_classrooms('assign',p_classroom=>legacy_rpc_room,p_reviewer_email=>'auto-year-a@example.test');
  begin
    perform public.rankup_manage_classrooms('admissions',p_classroom=>legacy_rpc_room,p_open=>true);
    raise exception 'An unmapped classroom opened in an automatically provisioned course';
  exception when check_violation then
    if sqlerrm <> 'Annual classroom must be mapped before opening' then raise; end if;
  end;
end $test$;

select set_config('request.jwt.claim.sub',md5('auto-year-student')::uuid::text,true);
do $test$
declare
  catalog jsonb := public.rankup_enrollment_catalog();
  a uuid := current_setting('rankup_test.auto_a')::uuid;
  b uuid := current_setting('rankup_test.auto_b')::uuid;
  req uuid;
begin
  if catalog->'annualPeriods'->>'curso-2081-2082' is distinct from '2081'
    or catalog->'annualPeriods' ? 'curso-2082-2083'
    or (select count(*) from jsonb_array_elements(catalog->'classrooms') c
      where c->>'period_key'='curso-2081-2082' and c->>'academic_year'='2081'
        and (c->>'school_id')::uuid=md5('auto-year-school')::uuid) <> 2
    or not exists (select from jsonb_array_elements(catalog->'classrooms') c
      where c->>'id'=md5('auto-year-legacy')::uuid::text and c->>'academic_year' is null) then
    raise exception 'Expected automatic annual choices, closed room excluded and old period preserved';
  end if;
  insert into public.rankup_enrollments(classroom_id,period_key,student_name)
    values(a,'curso-2081-2082','Estudiante ficticio') returning id into req;
  perform set_config('rankup_test.auto_first',req::text,true);
  begin
    insert into public.rankup_enrollments(classroom_id,period_key,student_name)
      values(b,'curso-2081-2082','Estudiante ficticio');
    raise exception 'A second pending request was accepted';
  exception when unique_violation then null; end;
end $test$;

select set_config('request.jwt.claim.sub',md5('auto-year-a')::uuid::text,true);
do $test$
begin
  if public.rankup_decide_enrollment(current_setting('rankup_test.auto_first')::uuid,'approved',false) <> 'decided' then
    raise exception 'Assigned reviewer could not approve the initial annual link';
  end if;
end $test$;

select set_config('request.jwt.claim.sub',md5('auto-year-student')::uuid::text,true);
do $test$
declare
  req uuid;
begin
  if (select count(*) from public.rankup_exams where period_key='curso-2081-2082') <> 13 then
    raise exception 'The annual link did not give access to the entire course';
  end if;
  insert into public.rankup_enrollments(classroom_id,period_key,student_name)
    values(current_setting('rankup_test.auto_b')::uuid,'curso-2081-2082','Estudiante ficticio') returning id into req;
  perform set_config('rankup_test.auto_transfer',req::text,true);
  if not exists(select from public.rankup_enrollments where id=current_setting('rankup_test.auto_first')::uuid and status='approved') then
    raise exception 'A pending transfer changed the current classroom';
  end if;
end $test$;

select set_config('request.jwt.claim.sub',md5('auto-year-a')::uuid::text,true);
do $test$
begin
  if public.rankup_decide_enrollment(current_setting('rankup_test.auto_transfer')::uuid,'approved',true) <> 'unavailable' then
    raise exception 'The origin reviewer was able to approve a destination request';
  end if;
end $test$;
select set_config('request.jwt.claim.sub',md5('auto-year-b')::uuid::text,true);
do $test$
begin
  if public.rankup_decide_enrollment(current_setting('rankup_test.auto_transfer')::uuid,'approved',false) <> 'confirmation_required' then
    raise exception 'Transfer should require explicit confirmation';
  end if;
  if public.rankup_decide_enrollment(current_setting('rankup_test.auto_transfer')::uuid,'approved',true) <> 'decided' then
    raise exception 'Destination reviewer could not complete the confirmed transfer';
  end if;
end $test$;
reset role;

do $test$
begin
  if (select count(*) from rankup_ranking_internal.annual_classroom_periods where period_key='curso-2081-2082') <> 3
    or exists(select from rankup_ranking_internal.academic_year_periods where period_key='curso-2082-2083')
    or not exists(select from public.rankup_enrollments where id=current_setting('rankup_test.auto_first')::uuid and status='transferred')
    or (select count(*) from public.rankup_enrollments where student_id=md5('auto-year-student')::uuid and status='approved'
      and classroom_id=current_setting('rankup_test.auto_b')::uuid) <> 1 then
    raise exception 'Annual classroom mappings or transfer history are incorrect';
  end if;
end $test$;
