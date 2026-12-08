begin;

set local lock_timeout = '5s';
-- Links carry the original certification's provenance without exposing it through the Data API.
alter table public.rankup_grade_submissions
  add column recognized_from_id uuid references public.rankup_grade_submissions(id),
  add column recognized_from_transfer boolean generated always as (recognized_from_id is not null) stored,
  add constraint rankup_recognized_grade_is_certified check (recognized_from_id is null or status = 'certified');
create index rankup_grade_recognition_source on public.rankup_grade_submissions (recognized_from_id)
  where recognized_from_id is not null;
grant select (recognized_from_transfer) on public.rankup_grade_submissions to authenticated;

create or replace function public.rankup_snapshot_grade_submission() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if new.recognized_from_id is not null then
    -- Only the approval trigger below can supply this column on behalf of a user.
    select n.score, n.max_score, n.status, n.submitted_at, n.reviewed_at, n.reviewed_by
    into new.score, new.max_score, new.status, new.submitted_at, new.reviewed_at, new.reviewed_by
    from public.rankup_grade_submissions n
    join public.rankup_enrollments original on original.id = n.enrollment_id
    join public.rankup_enrollments dest on dest.id = new.enrollment_id
    join public.rankup_classrooms c on c.id = dest.classroom_id
    join public.rankup_exams x on x.id = n.exam_id
    where n.id = new.recognized_from_id and n.exam_id = new.exam_id
      and n.status = 'certified' and n.recognized_from_id is null
      and original.status = 'transferred' and dest.status = 'approved'
      and dest.transfer_from_id is not null and original.student_id = dest.student_id
      and original.period_key = dest.period_key and x.period_key = dest.period_key
      and x.grade_label = c.grade_label and n.max_score = x.max_score;
    if not found then
      raise exception 'Original certification is not compatible' using errcode = '23514';
    end if;
    return new;
  end if;

  select d.score, x.max_score into new.score, new.max_score
  from public.rankup_grade_drafts d
  join public.rankup_exams x on x.id = d.exam_id
  join public.rankup_enrollments e on e.id = d.enrollment_id
  join public.rankup_classrooms c on c.id = e.classroom_id
  where d.enrollment_id = new.enrollment_id and d.exam_id = new.exam_id
    and e.student_id = (select auth.uid()) and e.status = 'approved'
    and c.grade_label = x.grade_label and e.period_key = x.period_key;
  if not found then
    raise exception 'Grade draft unavailable' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- Serialize decisions with closing the source enrollment: either the certification
-- commits first and is eligible, or the grade decision finds the classroom retired.
create function rankup_ranking_internal.lock_grade_decision_enrollment() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.rankup_enrollments e
  where e.id = old.enrollment_id and e.status = 'approved'
  for share;
  if not found then
    raise exception 'Enrollment not available for grade decision' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function rankup_ranking_internal.lock_grade_decision_enrollment() from public, anon, authenticated;
create trigger rankup_lock_grade_decision_enrollment before update of status on public.rankup_grade_submissions
  for each row when (old.status = 'pending' and new.status in ('certified', 'returned'))
  execute function rankup_ranking_internal.lock_grade_decision_enrollment();

create function rankup_ranking_internal.recognize_transfer_certifications() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Follow only the chain of confirmed transfers of the same student/period.
  -- A student returning to the original grade keeps valid prior certifications.
  with recursive history(id, previous, steps) as (
    select e.id, e.transfer_from_id, 1 from public.rankup_enrollments e
    where e.id = new.transfer_from_id and e.student_id = new.student_id
      and e.period_key = new.period_key and e.status = 'transferred'
    union all
    select e.id, e.transfer_from_id, h.steps + 1
    from history h join public.rankup_enrollments e on e.id = h.previous
    where e.student_id = new.student_id and e.period_key = new.period_key and e.status = 'transferred'
  )
  insert into public.rankup_grade_submissions (enrollment_id, exam_id, recognized_from_id)
  select distinct on (n.exam_id) new.id, n.exam_id, n.id
  from history h
  join public.rankup_grade_submissions n on n.enrollment_id = h.id
  join public.rankup_exams x on x.id = n.exam_id
  join public.rankup_classrooms c on c.id = new.classroom_id
  where n.status = 'certified' and n.recognized_from_id is null
    and x.grade_label = c.grade_label and x.period_key = new.period_key
    and n.max_score = x.max_score
  order by n.exam_id, h.steps, n.id;
  return new;
end;
$$;
revoke all on function rankup_ranking_internal.recognize_transfer_certifications() from public, anon, authenticated;
create trigger rankup_recognize_transfer_certifications after update of status on public.rankup_enrollments
  for each row when (old.status = 'pending' and new.status = 'approved' and new.transfer_from_id is not null)
  execute function rankup_ranking_internal.recognize_transfer_certifications();

create or replace view public.rankup_current_grade_submissions with (security_invoker = true) as
select distinct on (enrollment_id, exam_id)
  id, enrollment_id, exam_id, score, max_score, status, submitted_at, reviewed_at, return_reason,
  recognized_from_transfer
from public.rankup_grade_submissions
order by enrollment_id, exam_id, submitted_at desc, id desc;

commit;
