create table public.rankup_exams (
  id uuid primary key default gen_random_uuid(),
  grade_label text not null check (length(btrim(grade_label)) between 1 and 60),
  period_key text not null check (period_key ~ '^[a-zA-Z0-9][a-zA-Z0-9_-]{0,39}$'),
  subject_label text not null check (length(btrim(subject_label)) between 1 and 100),
  exam_label text not null check (length(btrim(exam_label)) between 1 and 100),
  max_score numeric not null check (max_score > 0 and max_score <= 100000 and max_score = trunc(max_score, 2)),
  unique (grade_label, period_key, subject_label, exam_label)
);

create table public.rankup_grade_drafts (
  enrollment_id uuid not null references public.rankup_enrollments(id) on delete cascade,
  exam_id uuid not null references public.rankup_exams(id),
  score numeric not null check (score >= 0 and score <= 100000 and score = trunc(score, 2)),
  primary key (enrollment_id, exam_id)
);
create index rankup_grade_drafts_exam on public.rankup_grade_drafts (exam_id);

alter table public.rankup_exams enable row level security;
alter table public.rankup_grade_drafts enable row level security;
revoke all on public.rankup_exams, public.rankup_grade_drafts from public, anon, authenticated;
grant select on public.rankup_exams, public.rankup_grade_drafts to authenticated;
grant insert (enrollment_id, exam_id, score), update (score) on public.rankup_grade_drafts to authenticated;

create policy rankup_own_exam_catalog on public.rankup_exams for select to authenticated
  using (exists (
    select 1
    from public.rankup_enrollments e
    join public.rankup_classrooms c on c.id = e.classroom_id
    where e.student_id = (select auth.uid()) and e.status = 'approved'
      and e.period_key = rankup_exams.period_key and c.grade_label = rankup_exams.grade_label
  ));

create policy rankup_read_own_drafts on public.rankup_grade_drafts for select to authenticated
  using (exists (
    select 1 from public.rankup_enrollments e
    where e.id = enrollment_id and e.student_id = (select auth.uid()) and e.status = 'approved'
  ));

create policy rankup_insert_own_drafts on public.rankup_grade_drafts for insert to authenticated
  with check (exists (
    select 1 from public.rankup_enrollments e
    join public.rankup_classrooms c on c.id = e.classroom_id
    join public.rankup_exams x on x.id = exam_id and x.period_key = e.period_key and x.grade_label = c.grade_label
    where e.id = enrollment_id and e.student_id = (select auth.uid()) and e.status = 'approved'
      and score <= x.max_score
  ));

create policy rankup_update_own_drafts on public.rankup_grade_drafts for update to authenticated
  using (exists (
    select 1 from public.rankup_enrollments e
    where e.id = enrollment_id and e.student_id = (select auth.uid()) and e.status = 'approved'
  ))
  with check (exists (
    select 1 from public.rankup_enrollments e
    join public.rankup_classrooms c on c.id = e.classroom_id
    join public.rankup_exams x on x.id = exam_id and x.period_key = e.period_key and x.grade_label = c.grade_label
    where e.id = enrollment_id and e.student_id = (select auth.uid()) and e.status = 'approved'
      and score <= x.max_score
  ));

-- Atomic insert or replacement of a draft; not a certification.
-- The calling role retains all underlying row and column restrictions.
create function public.rankup_save_grade_draft(p_enrollment uuid, p_exam uuid, p_score numeric)
returns void language sql security invoker set search_path = '' as $$
  insert into public.rankup_grade_drafts (enrollment_id, exam_id, score)
  values (p_enrollment, p_exam, p_score)
  on conflict (enrollment_id, exam_id) do update set score = excluded.score;
$$;

revoke all on function public.rankup_save_grade_draft(uuid, uuid, numeric) from public, anon, authenticated;
grant execute on function public.rankup_save_grade_draft(uuid, uuid, numeric) to authenticated;
