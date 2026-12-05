create table public.rankup_grade_submissions (
  id uuid primary key default gen_random_uuid(),
  enrollment_id uuid not null references public.rankup_enrollments(id) on delete cascade,
  exam_id uuid not null references public.rankup_exams(id),
  score numeric not null check (score >= 0 and score <= 100000 and score = trunc(score, 2)),
  max_score numeric not null check (max_score > 0 and max_score <= 100000 and score <= max_score),
  status text not null default 'pending' check (status in ('pending', 'certified', 'returned')),
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null,
  return_reason text,
  check ((status = 'pending') = (reviewed_at is null)),
  check ((status = 'returned' and return_reason is not null and length(btrim(return_reason)) between 1 and 240)
         or (status <> 'returned' and return_reason is null))
);
create unique index rankup_one_active_grade_submission
  on public.rankup_grade_submissions (enrollment_id, exam_id) where status in ('pending', 'certified');
create index rankup_grade_submission_history
  on public.rankup_grade_submissions (enrollment_id, exam_id, submitted_at desc);
create index rankup_grade_submission_queue
  on public.rankup_grade_submissions (submitted_at, id) where status = 'pending';
create index rankup_grade_submission_exam on public.rankup_grade_submissions (exam_id);
create index rankup_grade_submission_reviewer on public.rankup_grade_submissions (reviewed_by);

alter table public.rankup_grade_submissions enable row level security;
revoke all on public.rankup_grade_submissions from public, anon, authenticated;
grant select (id, enrollment_id, exam_id, score, max_score, status, submitted_at, reviewed_at, return_reason)
  on public.rankup_grade_submissions to authenticated;
grant insert (enrollment_id, exam_id), update (status, return_reason)
  on public.rankup_grade_submissions to authenticated;

-- Reviewers may read their classroom's exam catalog, never its private drafts.
create policy rankup_reviewers_exam_catalog on public.rankup_exams for select to authenticated
  using (exists (
    select 1 from public.rankup_classroom_reviewers r
    join public.rankup_classrooms c on c.id = r.classroom_id
    where r.reviewer_id = (select auth.uid())
      and c.grade_label = rankup_exams.grade_label and c.period_key = rankup_exams.period_key
  ));

create policy rankup_read_grade_submissions on public.rankup_grade_submissions for select to authenticated
  using (exists (
    select 1 from public.rankup_enrollments e
    where e.id = enrollment_id and e.status = 'approved' and (
      e.student_id = (select auth.uid()) or e.classroom_id in (
        select r.classroom_id from public.rankup_classroom_reviewers r where r.reviewer_id = (select auth.uid())
      )
    )
  ));

create policy rankup_submit_own_grade on public.rankup_grade_submissions for insert to authenticated
  with check (status = 'pending' and reviewed_at is null and reviewed_by is null and exists (
    select 1 from public.rankup_enrollments e
    where e.id = enrollment_id and e.status = 'approved' and e.student_id = (select auth.uid())
  ));

create policy rankup_decide_grade_submission on public.rankup_grade_submissions for update to authenticated
  using (status = 'pending' and exists (
    select 1 from public.rankup_enrollments e
    join public.rankup_classroom_reviewers r on r.classroom_id = e.classroom_id
    where e.id = enrollment_id and e.status = 'approved'
      and e.student_id <> (select auth.uid()) and r.reviewer_id = (select auth.uid())
  ))
  with check (status in ('returned', 'certified') and reviewed_by = (select auth.uid()) and exists (
    select 1 from public.rankup_enrollments e
    join public.rankup_classroom_reviewers r on r.classroom_id = e.classroom_id
    where e.id = enrollment_id and e.status = 'approved'
      and e.student_id <> (select auth.uid()) and r.reviewer_id = (select auth.uid())
  ));

create function public.rankup_snapshot_grade_submission() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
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

create function public.rankup_stamp_grade_decision() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if old.status <> 'pending' or new.status not in ('returned', 'certified') then
    raise exception 'Invalid grade transition' using errcode = '23514';
  end if;
  new.reviewed_at := statement_timestamp();
  new.reviewed_by := auth.uid();
  return new;
end;
$$;

revoke all on function public.rankup_snapshot_grade_submission(), public.rankup_stamp_grade_decision()
  from public, anon, authenticated;
create trigger rankup_snapshot_grade_submission before insert on public.rankup_grade_submissions
  for each row execute function public.rankup_snapshot_grade_submission();
create trigger rankup_stamp_grade_decision before update on public.rankup_grade_submissions
  for each row execute function public.rankup_stamp_grade_decision();

create view public.rankup_current_grade_submissions with (security_invoker = true) as
select distinct on (enrollment_id, exam_id)
  id, enrollment_id, exam_id, score, max_score, status, submitted_at, reviewed_at, return_reason
from public.rankup_grade_submissions
order by enrollment_id, exam_id, submitted_at desc, id desc;
revoke all on public.rankup_current_grade_submissions from public, anon, authenticated;
grant select on public.rankup_current_grade_submissions to authenticated;
