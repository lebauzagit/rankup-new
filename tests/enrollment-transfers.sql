-- Development only: exercises real authorization and rolls back all fixtures.
begin;
do $$
declare
  pupil uuid := gen_random_uuid();
  source_reviewer uuid := gen_random_uuid();
  destination_reviewer uuid := gen_random_uuid();
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  c uuid := gen_random_uuid();
  next_room uuid := gen_random_uuid();
  exam uuid := gen_random_uuid();
  source_id uuid;
  target_id uuid;
  rejected_id uuid;
  note_id uuid;
  period text := 'qa-transfer-' || left(replace(gen_random_uuid()::text, '-', ''), 16);
begin
  insert into auth.users(id,aud,role,is_anonymous) values
    (pupil,'authenticated','authenticated',false),
    (source_reviewer,'authenticated','authenticated',false),
    (destination_reviewer,'authenticated','authenticated',false);
  insert into public.rankup_classrooms(id,school_name,grade_label,classroom_label,period_key,accepting_requests) values
    (a,'[QA] Origen','10','A',period,true),
    (b,'[QA] Destino','11','B',period,true),
    (c,'[QA] Destino','10','C',period,true),
    (next_room,'[QA] Otro período','11','A',period || '-next',true);
  insert into public.rankup_classroom_reviewers values (source_reviewer,a),(destination_reviewer,b),(destination_reviewer,c);
  insert into public.rankup_exams values (exam,'10',period,'Matemática','Final',100);
  execute 'set local role authenticated';
  perform set_config('request.jwt.claim.sub',pupil::text,true);
  insert into public.rankup_enrollments(classroom_id,period_key,student_name) values (a,period,'Alumno ficticio') returning id into source_id;
  if public.rankup_decide_enrollment(source_id,'approved',false) <> 'unavailable' then
    raise exception 'The pupil decided their own enrollment';
  end if;
  perform set_config('request.jwt.claim.sub',source_reviewer::text,true);
  if public.rankup_decide_enrollment(source_id,'approved',false) <> 'decided' then
    raise exception 'Normal approval failed';
  end if;
  perform set_config('request.jwt.claim.sub',pupil::text,true);
  insert into public.rankup_grade_drafts(enrollment_id,exam_id,score) values (source_id,exam,87);
  insert into public.rankup_grade_submissions(enrollment_id,exam_id) values (source_id,exam) returning id into note_id;
  perform set_config('request.jwt.claim.sub',source_reviewer::text,true);
  update public.rankup_grade_submissions set status='certified' where id=note_id;
  if not found then raise exception 'Test note was not certified'; end if;

  perform set_config('request.jwt.claim.sub',pupil::text,true);
  insert into public.rankup_enrollments(classroom_id,period_key,student_name)
    values (c,period,'Alumno ficticio') returning id into rejected_id;
  begin
    insert into public.rankup_enrollments(classroom_id,period_key,student_name) values (b,period,'Alumno ficticio');
    raise exception 'Second pending request was allowed';
  exception when unique_violation then null;
  end;
  perform set_config('request.jwt.claim.sub',destination_reviewer::text,true);
  if public.rankup_decide_enrollment(rejected_id,'rejected',false) <> 'decided' then raise exception 'Rejection failed'; end if;

  perform set_config('request.jwt.claim.sub',pupil::text,true);
  if (select status from public.rankup_enrollments where id=source_id) <> 'approved' then
    raise exception 'Rejection closed the active enrollment';
  end if;
  insert into public.rankup_enrollments(classroom_id,period_key,student_name)
    values (b,period,'Alumno ficticio') returning id into target_id;
  insert into public.rankup_enrollments(classroom_id,period_key,student_name)
    values (next_room,period || '-next','Alumno ficticio');
  if (select status from public.rankup_enrollments where id=source_id) <> 'approved'
    or not coalesce((select is_transfer from public.rankup_enrollments where id=target_id),false) then
    raise exception 'A pending transfer did not preserve the active enrollment';
  end if;
  perform set_config('request.jwt.claim.sub',source_reviewer::text,true);
  if public.rankup_decide_enrollment(target_id,'approved',true) <> 'unavailable' then
    raise exception 'The source reviewer approved a foreign classroom request';
  end if;
  perform set_config('request.jwt.claim.sub',destination_reviewer::text,true);
  if public.rankup_decide_enrollment(target_id,'approved',false) <> 'confirmation_required' then
    raise exception 'Approval did not require transfer confirmation';
  end if;
  begin
    update public.rankup_enrollments set status='approved' where id=target_id;
    raise exception 'Direct updates bypassed confirmation';
  exception when insufficient_privilege then null;
  end;
  if public.rankup_decide_enrollment(target_id,'approved',true) <> 'decided' then
    raise exception 'Confirmed transfer failed';
  end if;
  if public.rankup_decide_enrollment(target_id,'approved',true) <> 'unavailable' then
    raise exception 'Repeated approval was allowed';
  end if;
  if exists(select id from public.rankup_grade_submissions where id=note_id) then
    raise exception 'Destination reviewer read a historical grade from another classroom';
  end if;
  perform set_config('request.jwt.claim.sub',pupil::text,true);
  if (select status from public.rankup_enrollments where id=source_id) is distinct from 'transferred'
    or (select status from public.rankup_enrollments where id=target_id) is distinct from 'approved'
    or (select count(id) from public.rankup_enrollments where period_key=period and status='approved') <> 1 then
    raise exception 'Transfer did not leave exactly one active enrollment';
  end if;
  if not exists (
    select s.id from public.rankup_grade_submissions s join public.rankup_exams x on x.id=s.exam_id
    where s.id=note_id and s.enrollment_id=source_id and s.score=87 and s.status='certified'
  ) or exists(select id from public.rankup_grade_submissions where enrollment_id=target_id) then
    raise exception 'Certified history was hidden, changed, or copied';
  end if;
  execute 'reset role';
  if (select reviewed_by from public.rankup_enrollments where id=source_id) is distinct from source_reviewer
    or (select transferred_at from public.rankup_enrollments where id=source_id) is null then
    raise exception 'The original enrollment lost its audit trail';
  end if;
end;
$$;
rollback;
select 'enrollment transfer and certified history verified' as result;
