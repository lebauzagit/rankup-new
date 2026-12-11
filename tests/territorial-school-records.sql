insert into auth.users(id,email,email_confirmed_at) values
  (md5('school-edit-test-admin')::uuid,'school-edit-test-admin@example.test',now()),
  (md5('school-edit-test-student')::uuid,'school-edit-test-student@example.test',now());
insert into rankup_ranking_internal.catalog_admins values (md5('school-edit-test-admin')::uuid);
insert into rankup_ranking_internal.municipalities(id,country_code,region_code,region_name,municipality_code,name,source_reference)
values (md5('school-edit-test-municipality')::uuid,'CU','TEST','Test','TEST-EDIT','Test','Fixture rollback');
insert into rankup_ranking_internal.schools(id,municipality_id,school_code,name,source_reference) values
  (md5('school-edit-test-used')::uuid,md5('school-edit-test-municipality')::uuid,'TEST-001','Escuela prueba','Fixture rollback'),
  (md5('school-edit-test-dup')::uuid,md5('school-edit-test-municipality')::uuid,'TEST-002','Escuela prueba','Fixture rollback');
insert into public.rankup_classrooms(id,school_name,grade_label,classroom_label,period_key)
values (md5('school-edit-test-room')::uuid,'Escuela prueba','9','A','school-edit-test');
insert into rankup_ranking_internal.managed_classrooms(classroom_id) values (md5('school-edit-test-room')::uuid);
insert into rankup_ranking_internal.classroom_schools(classroom_id,school_id)
values (md5('school-edit-test-room')::uuid,md5('school-edit-test-used')::uuid);
set local role authenticated;
select set_config('request.jwt.claim.sub',md5('school-edit-test-student')::uuid::text,true);
do $test$
begin
  begin
    perform public.rankup_manage_territorial_catalog('delete_school',jsonb_build_object('schoolId',md5('school-edit-test-dup')::uuid,'confirmed',true));
    raise exception 'Unauthorized deletion accepted';
  exception when insufficient_privilege then null; end;
end $test$;
select set_config('request.jwt.claim.sub',md5('school-edit-test-admin')::uuid::text,true);
do $test$
declare
  used uuid := md5('school-edit-test-used')::uuid;
  duplicate uuid := md5('school-edit-test-dup')::uuid;
  catalog jsonb;
begin
  perform public.rankup_manage_territorial_catalog('edit_school',jsonb_build_object('schoolId',used,'schoolCode','TEST-003','name','Escuela corregida','source','Referencia actualizada'));
  catalog := public.rankup_manage_territorial_catalog('list');
  if not exists(select 1 from jsonb_array_elements(catalog->'schools') s where s->>'id'=used::text
    and s->>'name'='Escuela corregida' and s->>'linked_classroom_count'='1' and s->>'in_use'='true') then
    raise exception 'Edit lost the classroom link or failed to update the same school';
  end if;
  begin
    perform public.rankup_manage_territorial_catalog('delete_school',jsonb_build_object('schoolId',used,'confirmed',true));
    raise exception 'Deletion of linked school accepted';
  exception when foreign_key_violation then null; end;
  begin
    perform public.rankup_manage_territorial_catalog('delete_school',jsonb_build_object('schoolId',duplicate));
    raise exception 'Unconfirmed deletion accepted';
  exception when invalid_parameter_value then null; end;
  perform public.rankup_manage_territorial_catalog('delete_school',jsonb_build_object('schoolId',duplicate,'confirmed',true));
  catalog := public.rankup_manage_territorial_catalog('list');
  if exists(select 1 from jsonb_array_elements(catalog->'schools') s where s->>'id'=duplicate::text)
    or not exists(select 1 from jsonb_array_elements(catalog->'schools') s where s->>'id'=used::text) then
    raise exception 'Deletion failed to isolate the selected duplicate';
  end if;
end $test$;
reset role;
