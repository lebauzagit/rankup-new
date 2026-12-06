-- Development only: discarded fixtures for transfer recognition and ranking.
begin;
do $$
declare
  pupil uuid := gen_random_uuid();
  old_reviewer uuid := gen_random_uuid();
  new_reviewer uuid := gen_random_uuid();
  room_a uuid := gen_random_uuid();
  room_b uuid := gen_random_uuid();
  room_c uuid := gen_random_uuid();
  room_d uuid := gen_random_uuid();
  exam_final uuid := gen_random_uuid();
  exam_partial uuid := gen_random_uuid();
  same_title_other_grade uuid := gen_random_uuid();
  sys_a uuid := gen_random_uuid();
  sys_b uuid := gen_random_uuid();
  source_enrollment uuid;
  target_enrollment uuid;
  later_enrollment uuid;
  return_enrollment uuid;
  note uuid;
  submitted uuid;
  test_exam uuid;
  original_review timestamptz;
  period text := 'qa-credit-' || left(gen_random_uuid()::text,8);
begin
  insert into auth.users(id,aud,role,is_anonymous) values
    (pupil,'authenticated','authenticated',false),(old_reviewer,'authenticated','authenticated',false),
    (new_reviewer,'authenticated','authenticated',false);
  insert into public.rankup_classrooms(id,school_name,grade_label,classroom_label,period_key,accepting_requests) values
    (room_a,'[QA] Origen','10','A',period,true),(room_b,'[QA] Destino','10','B',period,true),
    (room_c,'[QA] Destino','11','C',period,true),(room_d,'[QA] Destino','10','D',period,true);
  insert into public.rankup_classroom_reviewers values
    (old_reviewer,room_a),(new_reviewer,room_b),(new_reviewer,room_c),(new_reviewer,room_d);
  insert into rankup_ranking_internal.plans values ('10',period,array['Math'],array[date '2026-01-01']);
  insert into public.rankup_exams(id,grade_label,period_key,subject_label,exam_label,max_score,ranking_kind,ranking_month) values
    (exam_final,'10',period,'Math','Final',100,'final',null),
    (exam_partial,'10',period,'Math','Partial',100,'partial',null),
    (sys_a,'10',period,'Math','Systematic A',20,'systematic',date '2026-01-01'),
    (sys_b,'10',period,'Math','Systematic B',20,'systematic',date '2026-01-01'),
    (same_title_other_grade,'11',period,'Math','Final',100,'final',null);
  execute 'set local role authenticated';
  perform set_config('request.jwt.claim.sub',pupil::text,true);
  insert into public.rankup_enrollments(classroom_id,period_key,student_name)
    values (room_a,period,'Alumno ficticio') returning id into source_enrollment;
  perform set_config('request.jwt.claim.sub',old_reviewer::text,true);
  if public.rankup_decide_enrollment(source_enrollment,'approved',false) <> 'decided' then
    raise exception 'Original enrollment was not approved';
  end if;
  perform set_config('request.jwt.claim.sub',pupil::text,true);
  insert into public.rankup_grade_drafts(enrollment_id,exam_id,score)
    values (source_enrollment,exam_final,87),(source_enrollment,exam_partial,90),(source_enrollment,sys_a,20);
  insert into public.rankup_grade_submissions(enrollment_id,exam_id)
    values (source_enrollment,exam_final) returning id into note;
  insert into public.rankup_grade_submissions(enrollment_id,exam_id) values (source_enrollment,exam_partial);
  perform set_config('request.jwt.claim.sub',old_reviewer::text,true);
  update public.rankup_grade_submissions set status='certified' where id=note returning reviewed_at into original_review;
  if original_review is null then raise exception 'Original note was not certified'; end if;
  perform set_config('request.jwt.claim.sub',pupil::text,true);
  insert into public.rankup_enrollments(classroom_id,period_key,student_name)
    values (room_b,period,'Alumno ficticio') returning id into target_enrollment;
  if exists(select id from public.rankup_grade_submissions where enrollment_id=target_enrollment) then
    raise exception 'Credit was recognized before approval';
  end if;
  perform set_config('request.jwt.claim.sub',new_reviewer::text,true);
  if public.rankup_decide_enrollment(target_enrollment,'approved',true) <> 'decided' then
    raise exception 'Transfer failed';
  end if;
  perform set_config('request.jwt.claim.sub',pupil::text,true);
  if not exists(select id from public.rankup_current_grade_submissions
    where enrollment_id=target_enrollment and exam_id=exam_final and status='certified' and score=87
      and max_score=100 and reviewed_at=original_review and recognized_from_transfer) then
    raise exception 'Missing certified credit for the same official exam in another school';
  end if;
  if exists(select exam_id from public.rankup_grade_drafts where enrollment_id=target_enrollment)
    or (select count(id) from public.rankup_grade_submissions where enrollment_id=target_enrollment) <> 1 then
    raise exception 'An unverified grade was carried over';
  end if;
  if not exists(select id from public.rankup_grade_submissions where id=note and enrollment_id=source_enrollment
    and status='certified' and score=87 and reviewed_at=original_review) then
    raise exception 'The original certification changed';
  end if;
  begin
    insert into public.rankup_grade_submissions(enrollment_id,exam_id,recognized_from_id)
      values(target_enrollment,exam_partial,note);
    raise exception 'The pupil could set certification provenance';
  exception when insufficient_privilege then null;
  end;
  perform public.rankup_set_ranking_preference(target_enrollment,true);
  execute 'reset role';
  if exists(select 1 from rankup_ranking_internal.classrooms_scored('10',period,array[room_b])) then
    raise exception 'A partial transcript appeared in the ranking';
  end if;

  execute 'set local role authenticated';
  foreach test_exam in array array[exam_partial,sys_a,sys_b] loop
    perform set_config('request.jwt.claim.sub',pupil::text,true);
    insert into public.rankup_grade_drafts(enrollment_id,exam_id,score)
      values(target_enrollment,test_exam,case when test_exam=exam_partial then 90 else 20 end);
    insert into public.rankup_grade_submissions(enrollment_id,exam_id) values(target_enrollment,test_exam) returning id into submitted;
    perform set_config('request.jwt.claim.sub',new_reviewer::text,true);
    update public.rankup_grade_submissions set status='certified' where id=submitted;
  end loop;
  execute 'reset role';
  if (select score from rankup_ranking_internal.classrooms_scored('10',period,array[room_a,room_b])) is distinct from 90.5::numeric then
    raise exception 'The ranking did not count the carried credit exactly once';
  end if;
  if not exists(select id from public.rankup_grade_submissions where enrollment_id=target_enrollment and exam_id=exam_final
    and reviewed_by=old_reviewer and recognized_from_id=note) then raise exception 'Original reviewer attribution was lost'; end if;

  execute 'set local role authenticated';
  perform set_config('request.jwt.claim.sub',pupil::text,true);
  insert into public.rankup_enrollments(classroom_id,period_key,student_name)
    values (room_c,period,'Alumno ficticio') returning id into later_enrollment;
  perform set_config('request.jwt.claim.sub',new_reviewer::text,true);
  if public.rankup_decide_enrollment(later_enrollment,'approved',true) <> 'decided' then
    raise exception 'Cross-grade transfer failed';
  end if;
  perform set_config('request.jwt.claim.sub',pupil::text,true);
  if exists(select id from public.rankup_grade_submissions where enrollment_id=later_enrollment) then
    raise exception 'An exam for another grade was counted';
  end if;
  insert into public.rankup_enrollments(classroom_id,period_key,student_name)
    values (room_d,period,'Alumno ficticio') returning id into return_enrollment;
  perform set_config('request.jwt.claim.sub',new_reviewer::text,true);
  if public.rankup_decide_enrollment(return_enrollment,'approved',true) <> 'decided' then
    raise exception 'Return transfer failed';
  end if;
  perform set_config('request.jwt.claim.sub',pupil::text,true);
  if (select count(id) from public.rankup_grade_submissions where enrollment_id=return_enrollment and status='certified') <> 4 then
    raise exception 'A subsequent transfer lost or double-counted the earlier certifications';
  end if;
end;
$$;
rollback;
select 'transfer recognition and official score verified' as result;
