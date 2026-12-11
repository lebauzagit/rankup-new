-- Standalone fixture: the two schools deliberately share a display name.
insert into rankup_ranking_internal.municipalities
  (id,country_code,region_code,region_name,municipality_code,name,source_reference)
values ('00000000-0000-0000-0077-000000000001','CU','QAR','Provincia','QADR','Municipio','Fixture explicit');
insert into rankup_ranking_internal.schools(id,municipality_id,school_code,name,source_reference) values
  ('00000000-0000-0000-0077-000000000002','00000000-0000-0000-0077-000000000001','REV-A','Escuela homónima','Fixture explicit'),
  ('00000000-0000-0000-0077-000000000003','00000000-0000-0000-0077-000000000001','REV-B','Escuela homónima','Fixture explicit');
insert into public.rankup_classrooms(id,school_name,grade_label,classroom_label,period_key) values
  ('00000000-0000-0000-0077-000000000005','Escuela homónima','9','A','qa-reviewer-dir'),
  ('00000000-0000-0000-0077-000000000006','Escuela homónima','9','B','qa-reviewer-dir');
insert into rankup_ranking_internal.managed_classrooms(classroom_id) values
  ('00000000-0000-0000-0077-000000000005'),('00000000-0000-0000-0077-000000000006');
insert into rankup_ranking_internal.classroom_schools(classroom_id,school_id) values
  ('00000000-0000-0000-0077-000000000005','00000000-0000-0000-0077-000000000002'),
  ('00000000-0000-0000-0077-000000000006','00000000-0000-0000-0077-000000000003');
insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
  ('00000000-0000-0000-0077-000000000021','student@example.test',now(),null),
  ('00000000-0000-0000-0077-000000000050','admin@example.test',now(),null),
  ('00000000-0000-0000-0077-000000000060','reviewer-a@example.test',now(),'{"display_name":"Revisor A"}'),
  ('00000000-0000-0000-0077-000000000061','reviewer-b@example.test',now(),'{"display_name":"Revisor B"}'),
  ('00000000-0000-0000-0077-000000000062','pending@example.test',null,null),
  ('00000000-0000-0000-0077-000000000063','accepted@example.test',now(),'{"display_name":"Sin aula"}');
insert into rankup_ranking_internal.catalog_admins(user_id) values ('00000000-0000-0000-0077-000000000050');
insert into public.rankup_academic_roles(account_id,role) values
  ('00000000-0000-0000-0077-000000000021','student'),
  ('00000000-0000-0000-0077-000000000060','reviewer'),
  ('00000000-0000-0000-0077-000000000061','reviewer'),
  ('00000000-0000-0000-0077-000000000063','reviewer');
insert into public.rankup_classroom_reviewers(reviewer_id,classroom_id) values
  ('00000000-0000-0000-0077-000000000060','00000000-0000-0000-0077-000000000005'),
  ('00000000-0000-0000-0077-000000000061','00000000-0000-0000-0077-000000000006');
insert into rankup_ranking_internal.school_reviewer_invitations(account_id,school_id,invited_email,expires_at,accepted_at) values
  ('00000000-0000-0000-0077-000000000062','00000000-0000-0000-0077-000000000002','pending@example.test',now()+interval '1 day',null),
  ('00000000-0000-0000-0077-000000000063','00000000-0000-0000-0077-000000000002','accepted@example.test',now()+interval '1 day',now());

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0077-000000000021',true);
do $$
begin
  begin
    perform public.rankup_reviewer_directory('00000000-0000-0000-0077-000000000002');
    raise exception 'Student read the reviewer directory';
  exception when insufficient_privilege then null; end;
end;
$$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0077-000000000060',true);
do $$
begin
  begin
    perform public.rankup_reviewer_directory('00000000-0000-0000-0077-000000000002');
    raise exception 'Reviewer read the administrator directory';
  exception when insufficient_privilege then null; end;
end;
$$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0077-000000000050',true);
do $$
declare
  a jsonb := public.rankup_reviewer_directory('00000000-0000-0000-0077-000000000002');
  b jsonb := public.rankup_reviewer_directory('00000000-0000-0000-0077-000000000003');
  invited uuid := '00000000-0000-0000-0077-000000000060';
begin
  if not exists (select 1 from jsonb_array_elements(a) r where r->>'id'=invited::text
    and r->'classrooms' @> '[{"id":"00000000-0000-0000-0077-000000000005"}]'::jsonb)
    then raise exception 'Accepted reviewer or assignment missing'; end if;
  if exists (select 1 from jsonb_array_elements(b) r where r->>'id'=invited::text)
    then raise exception 'Reviewer leaked between homonymous schools'; end if;
  if not exists (select 1 from jsonb_array_elements(a) r where r->>'id'='00000000-0000-0000-0077-000000000063' and r->'classrooms'='[]'::jsonb)
    then raise exception 'Accepted reviewer without an assignment missing'; end if;
  if jsonb_array_length(a) <> 2 or jsonb_array_length(b) <> 1 then
    raise exception 'Unexpected scope or duplicate reviewers'; end if;
  if a::text like '%@example.test%' or a::text like '%000000000062%'
    then raise exception 'Email or a non-activated invitation exposed'; end if;
  begin
    perform public.rankup_reviewer_directory('00000000-0000-0000-0077-000000009999');
    raise exception 'Missing school accepted';
  exception when no_data_found then null; end;
end;
$$;
reset role;
