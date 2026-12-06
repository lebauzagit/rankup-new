-- Development or scratch project only. All fixtures are rolled back.
begin;
do $$
declare
  pupil uuid := gen_random_uuid();
  pending_pupil uuid := gen_random_uuid();
  outsider uuid := gen_random_uuid();
  reviewer uuid := gen_random_uuid();
  room uuid := gen_random_uuid();
  town uuid := gen_random_uuid();
  school uuid := gen_random_uuid();
begin
  perform set_config('rankup.qa_pupil',pupil::text,true);
  perform set_config('rankup.qa_pending',pending_pupil::text,true);
  perform set_config('rankup.qa_outsider',outsider::text,true);
  perform set_config('rankup.qa_reviewer',reviewer::text,true);
  insert into auth.users(id,aud,role,email,email_confirmed_at,raw_user_meta_data)
    values (pupil,'authenticated','authenticated',null,null,'{}'),
    (pending_pupil,'authenticated','authenticated',null,null,'{}'),
    (outsider,'authenticated','authenticated',null,null,'{}'),
    (reviewer,'authenticated','authenticated','qa-'||reviewer::text||'@example.test',now(),'{"display_name":"Supervisor QA"}');
  insert into public.rankup_classrooms(id,school_name,grade_label,classroom_label,period_key,accepting_requests)
    values(room,'Escuela QA','10','A','qa-profile-rollback',true);
  insert into rankup_ranking_internal.managed_classrooms(classroom_id) values(room);
  insert into rankup_ranking_internal.municipalities(id,country_code,region_code,region_name,municipality_code,name,source_reference)
    values(town,'CU','QA','Provincia QA','QA','Municipio QA','Prueba reversible');
  insert into rankup_ranking_internal.schools(id,municipality_id,school_code,name,source_reference)
    values(school,town,'QA','Escuela QA','Prueba reversible');
  insert into rankup_ranking_internal.classroom_schools(classroom_id,school_id) values(room,school);
  insert into public.rankup_classroom_reviewers(reviewer_id,classroom_id) values(reviewer,room);
  insert into public.rankup_enrollments(student_id,classroom_id,period_key) values(pupil,room,'qa-profile-rollback'),(pending_pupil,room,'qa-profile-rollback');
  perform set_config('request.jwt.claim.sub',reviewer::text,true);
  update public.rankup_enrollments set status='approved' where student_id=pupil and classroom_id=room;
end;
$$;
set local role authenticated;
do $$
declare row jsonb;
begin
  perform set_config('request.jwt.claim.sub',current_setting('rankup.qa_pupil'),true);
  row := public.rankup_own_academic_profile()->'items'->0;
  if row->>'province' is distinct from 'Provincia QA' or row->>'municipality' is distinct from 'Municipio QA'
     or row->>'school' is distinct from 'Escuela QA' or row->>'classroom' is distinct from 'A'
     or row->'supervisors' is distinct from '[{"name":"Supervisor QA"}]'::jsonb then raise exception 'Approved data mismatch'; end if;
  perform set_config('request.jwt.claim.sub',current_setting('rankup.qa_pending'),true);
  row := public.rankup_own_academic_profile()->'items'->0;
  if row->>'status' is distinct from 'pending' or row->'supervisors' is distinct from '[]'::jsonb then raise exception 'Pending user can see supervisor'; end if;
  perform set_config('request.jwt.claim.sub',current_setting('rankup.qa_reviewer'),true);
  row := public.rankup_own_academic_profile()->'items'->0;
  if row->>'role' is distinct from 'reviewer' or row->>'municipality' is distinct from 'Municipio QA' then raise exception 'Reviewer cannot see own assignment'; end if;
  perform set_config('request.jwt.claim.sub',current_setting('rankup.qa_outsider'),true);
  if public.rankup_own_academic_profile()->'items' is distinct from '[]'::jsonb then raise exception 'Outsider saw a classroom'; end if;
end;
$$;
rollback;
select not exists(select 1 from public.rankup_classrooms where period_key='qa-profile-rollback') as rolled_back;
