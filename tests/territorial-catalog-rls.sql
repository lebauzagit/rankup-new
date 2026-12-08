
insert into auth.users(id,email,email_confirmed_at) values
(md5('territory-admin')::uuid,'territory-admin@example.test',now()),
(md5('territory-student')::uuid,'territory-student@example.test',now());
insert into rankup_ranking_internal.catalog_admins values (md5('territory-admin')::uuid);
insert into public.rankup_classrooms(id,school_name,grade_label,classroom_label,period_key)
values(md5('territory-legacy')::uuid,'Escuela Prueba','9','L','legacy-territory-qa');

set local role authenticated;
select set_config('request.jwt.claim.sub',md5('territory-student')::uuid::text,true);
do $test$
begin
  begin
    perform public.rankup_manage_territorial_catalog('list');
    raise exception 'Student accessed the territorial catalog';
  exception when insufficient_privilege then null; end;
  begin
    perform public.rankup_manage_territorial_catalog('municipality','{}');
    raise exception 'Student attempted to modify the catalog';
  exception when insufficient_privilege then null; end;
end $test$;
select set_config('request.jwt.claim.sub',md5('territory-admin')::uuid::text,true);
do $test$
declare
  a uuid; b uuid; sa uuid; sb uuid; wrong uuid; room uuid; alias_room uuid;
  verification jsonb;
  v jsonb; p text := 'territory-qa';
  fields jsonb := '{"country":"cu","regionCode":"p1","region":"Provincia A","municipalityCode":"m1","name":"Municipio de prueba","source":"Registro ficticio QA"}';
begin
  perform public.rankup_catalog_manage('save','9',p,'{"months":["2027-02"],"subjects":[{"label":"Historia","systematics":[1],"partials":1,"final":true}]}',0);
  perform public.rankup_catalog_manage('activate','9',p,null,1);
  room := (public.rankup_manage_classrooms('create','9',p,'Escuela Prueba','A')->>'id')::uuid;
  a := (public.rankup_manage_territorial_catalog('municipality',fields)->>'id')::uuid;
  b := (public.rankup_manage_territorial_catalog('municipality',fields||'{"regionCode":"P2","region":"Provincia B"}')->>'id')::uuid;
  if a=b then raise exception 'Distinct provinces were conflated'; end if;
  begin
    perform public.rankup_manage_territorial_catalog('municipality',fields||'{"country":"CU","regionCode":"P1","municipalityCode":"M1"}');
    raise exception 'Duplicate normalized municipality code allowed';
  exception when unique_violation then null; end;

  sa := (public.rankup_manage_territorial_catalog('school',jsonb_build_object('municipalityId',a,'schoolCode','esc-1','name','Escuela Prueba','source','Registro ficticio A'))->>'id')::uuid;
  sb := (public.rankup_manage_territorial_catalog('school',jsonb_build_object('municipalityId',b,'schoolCode','ESC-1','name','Escuela Prueba','source','Registro ficticio B'))->>'id')::uuid;
  wrong := (public.rankup_manage_territorial_catalog('school',jsonb_build_object('municipalityId',a,'schoolCode','ESC-2','name','Escuela Otra','source','Registro ficticio C'))->>'id')::uuid;
  if sa=sb then raise exception 'Same-name schools were conflated'; end if;
  begin
    perform public.rankup_manage_territorial_catalog('school',jsonb_build_object('municipalityId',a,'schoolCode','ESC-1','name','Otra','source','Registro ficticio QA'));
    raise exception 'Duplicate code in one municipality allowed';
  exception when unique_violation then null; end;
  begin
    perform public.rankup_manage_territorial_catalog('link',jsonb_build_object('classroomId',room,'schoolId',sa));
    raise exception 'Unconfirmed link allowed';
  exception when invalid_parameter_value then null; end;
  begin
    perform public.rankup_manage_territorial_catalog('link',jsonb_build_object('classroomId',room,'schoolId',wrong,'confirmed',true));
    raise exception 'Mismatched school allowed';
  exception when check_violation then null; end;
  begin
    perform public.rankup_manage_territorial_catalog('link',jsonb_build_object('classroomId',md5('territory-legacy')::uuid,'schoolId',sa,'confirmed',true));
    raise exception 'Legacy classroom changed';
  exception when no_data_found then null; end;
  perform public.rankup_manage_territorial_catalog('link',jsonb_build_object('classroomId',room,'schoolId',sa,'confirmed',true));
  perform public.rankup_manage_territorial_catalog('link',jsonb_build_object('classroomId',room,'schoolId',sa,'confirmed',true));
  begin
    perform public.rankup_manage_territorial_catalog('link',jsonb_build_object('classroomId',room,'schoolId',sb,'confirmed',true));
    raise exception 'Existing explicit link overwritten';
  exception when unique_violation then null; end;
  alias_room := (public.rankup_manage_classrooms('create','9',p,'Esc. Pba.','B')->>'id')::uuid;
  verification := jsonb_build_object('schoolCode','ESC-1','municipalityId',a);
  begin
    perform public.rankup_manage_territorial_catalog('link', jsonb_build_object(
      'classroomId',alias_room,'schoolId',sa,'confirmed',true,
      'verifiedSchool',jsonb_build_object('schoolCode','ESC-1','municipalityId',b)));
    raise exception 'Verification for another municipality accepted';
  exception when check_violation then null; end;
  perform public.rankup_manage_territorial_catalog('link', jsonb_build_object(
    'classroomId',alias_room,'schoolId',sa,'confirmed',true,'verifiedSchool',verification));
  v:=public.rankup_manage_territorial_catalog('list');
  if not exists(select 1 from jsonb_array_elements(v->'classrooms') x
    where x->>'id'=alias_room::text and x->>'school_id'=sa::text and x->>'school_name'='Esc. Pba.') then
    raise exception 'Explicitly verified legacy name did not preserve the original classroom';
  end if;
  if not exists(select 1 from jsonb_array_elements(v->'classrooms') x where x->>'id'=room::text and x->>'school_id'=sa::text) then
    raise exception 'Expected exact canonical school ID';
  end if;
  if exists(select 1 from public.rankup_ranking_boards where period_key=p) then
    raise exception 'A territorial link created a ranking';
  end if;
end $test$;
reset role;
