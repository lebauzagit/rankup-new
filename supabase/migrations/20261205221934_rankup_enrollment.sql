create table public.rankup_classrooms (
  id uuid primary key default gen_random_uuid(),
  school_name text not null check (length(btrim(school_name)) between 1 and 160),
  grade_label text not null check (length(btrim(grade_label)) between 1 and 60),
  classroom_label text not null check (length(btrim(classroom_label)) between 1 and 60),
  period_key text not null check (period_key ~ '^[a-zA-Z0-9][a-zA-Z0-9_-]{0,39}$'),
  accepting_requests boolean not null default false,
  unique (id, period_key)
);

-- An assignment is an accreditation scoped to one classroom and period.
-- Authenticated clients may read only their own assignments and cannot write any.
create table public.rankup_classroom_reviewers (
  reviewer_id uuid not null references auth.users(id) on delete cascade,
  classroom_id uuid not null references public.rankup_classrooms(id) on delete cascade,
  primary key (reviewer_id, classroom_id)
);
create index rankup_reviewers_classroom on public.rankup_classroom_reviewers (classroom_id);

create table public.rankup_enrollments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  classroom_id uuid not null,
  period_key text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  requested_at timestamptz not null default now(),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  foreign key (classroom_id, period_key) references public.rankup_classrooms(id, period_key),
  unique (student_id, classroom_id),
  check ((status = 'pending') = (reviewed_at is null))
);
create unique index rankup_one_active_enrollment_per_period
  on public.rankup_enrollments (student_id, period_key) where status in ('pending', 'approved');
create index rankup_enrollments_classroom_queue
  on public.rankup_enrollments (classroom_id, status, requested_at);
create index rankup_enrollments_reviewed_by on public.rankup_enrollments (reviewed_by);

alter table public.rankup_classrooms enable row level security;
alter table public.rankup_classroom_reviewers enable row level security;
alter table public.rankup_enrollments enable row level security;

revoke all on public.rankup_classrooms, public.rankup_classroom_reviewers, public.rankup_enrollments
  from public, anon, authenticated;
grant select on public.rankup_classrooms, public.rankup_classroom_reviewers to authenticated;
grant select (id, student_id, classroom_id, period_key, status, requested_at, reviewed_at)
  on public.rankup_enrollments to authenticated;
grant insert (classroom_id, period_key), update (status) on public.rankup_enrollments to authenticated;

create policy rankup_classroom_catalog on public.rankup_classrooms for select to authenticated
  using (true);
create policy rankup_own_assignments on public.rankup_classroom_reviewers for select to authenticated
  using (reviewer_id = (select auth.uid()));

create policy rankup_read_enrollments on public.rankup_enrollments for select to authenticated
  using (
    student_id = (select auth.uid()) or
    classroom_id in (select r.classroom_id from public.rankup_classroom_reviewers r
                     where r.reviewer_id = (select auth.uid()))
  );
create policy rankup_request_enrollment on public.rankup_enrollments for insert to authenticated
  with check (
    student_id = (select auth.uid()) and status = 'pending' and
    reviewed_at is null and reviewed_by is null and
    exists (select 1 from public.rankup_classrooms c
            where c.id = classroom_id and c.period_key = rankup_enrollments.period_key
              and c.accepting_requests) and
    classroom_id not in (select r.classroom_id from public.rankup_classroom_reviewers r
                         where r.reviewer_id = (select auth.uid()))
  );
create policy rankup_decide_enrollment on public.rankup_enrollments for update to authenticated
  using (
    status = 'pending' and student_id <> (select auth.uid()) and
    classroom_id in (select r.classroom_id from public.rankup_classroom_reviewers r
                     where r.reviewer_id = (select auth.uid()))
  )
  with check (
    status in ('approved', 'rejected') and student_id <> (select auth.uid()) and
    reviewed_by = (select auth.uid()) and
    classroom_id in (select r.classroom_id from public.rankup_classroom_reviewers r
                     where r.reviewer_id = (select auth.uid()))
  );

create function public.rankup_stamp_enrollment_decision() returns trigger
  language plpgsql security invoker set search_path = '' as $$
begin
  if old.status <> 'pending' or new.status not in ('approved', 'rejected') then
    raise exception 'Invalid enrollment transition' using errcode = '23514';
  end if;
  new.reviewed_at := statement_timestamp();
  new.reviewed_by := auth.uid();
  return new;
end;
$$;
revoke all on function public.rankup_stamp_enrollment_decision() from public, anon, authenticated;

create trigger rankup_stamp_enrollment_decision
  before update of status on public.rankup_enrollments
  for each row execute function public.rankup_stamp_enrollment_decision();
