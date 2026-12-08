begin;

set local lock_timeout = '5s';
-- Separate a place in the review queue from the official enrollment.
-- Build the new indexes before dropping the old guard. Duplicate approved
-- records make the migration fail; nothing is automatically closed.
create unique index rankup_one_approved_enrollment_per_period
  on public.rankup_enrollments (student_id, period_key) where status = 'approved';
create unique index rankup_one_pending_enrollment_per_period
  on public.rankup_enrollments (student_id, period_key) where status = 'pending';
drop index public.rankup_one_active_enrollment_per_period;

alter table public.rankup_enrollments
  drop constraint rankup_enrollments_status_check,
  add constraint rankup_enrollments_status_check
    check (status in ('pending', 'approved', 'rejected', 'transferred')),
  add column transfer_from_id uuid references public.rankup_enrollments(id),
  add column is_transfer boolean generated always as (transfer_from_id is not null) stored,
  add column transferred_at timestamptz,
  add constraint rankup_enrollment_transfer_stamp
    check ((status = 'transferred') = (transferred_at is not null));

create index rankup_enrollments_transfer_from on public.rankup_enrollments (transfer_from_id)
  where transfer_from_id is not null;
-- A completed transfer may be followed by a transfer back to the old room.
create unique index rankup_one_open_or_decided_request_per_classroom
  on public.rankup_enrollments (student_id, classroom_id) where status <> 'transferred';
alter table public.rankup_enrollments drop constraint rankup_enrollments_student_id_classroom_id_key;

grant select (is_transfer) on public.rankup_enrollments to authenticated;
create function rankup_ranking_internal.set_enrollment_transfer_source() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if new.status = 'pending' then
    select e.id into new.transfer_from_id
    from public.rankup_enrollments e
    where e.student_id = new.student_id and e.period_key = new.period_key
      and e.status = 'approved';
  end if;
  return new;
end;
$$;
revoke all on function rankup_ranking_internal.set_enrollment_transfer_source() from public, anon, authenticated;
create trigger rankup_set_enrollment_transfer_source before insert on public.rankup_enrollments
  for each row execute function rankup_ranking_internal.set_enrollment_transfer_source();

-- Keep the original approver and decision timestamp on historical records.
create or replace function public.rankup_stamp_enrollment_decision() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if old.status = 'approved' and new.status = 'transferred' then
    new.transferred_at := statement_timestamp();
    return new;
  end if;
  if old.status <> 'pending' or new.status not in ('approved', 'rejected') then
    raise exception 'Invalid enrollment transition' using errcode = '23514';
  end if;
  new.reviewed_at := statement_timestamp();
  new.reviewed_by := auth.uid();
  return new;
end;
$$;

-- An approved transfer needs an atomic update across two classrooms. Direct
-- authenticated updates are replaced by a narrowly scoped decision function.
revoke update (status) on public.rankup_enrollments from authenticated;
drop policy rankup_decide_enrollment on public.rankup_enrollments;

create function rankup_ranking_internal.decide_enrollment(p_id uuid, p_decision text, p_confirm_transfer boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  request public.rankup_enrollments%rowtype;
begin
  if actor is null
    or not exists (
      select 1 from auth.users u where u.id = actor and not u.is_anonymous
        and u.deleted_at is null and (u.banned_until is null or u.banned_until <= now())
    )
    or p_decision is null or p_decision not in ('approved', 'rejected') then
    return 'unavailable';
  end if;

  select e.* into request
  from public.rankup_enrollments e
  join public.rankup_classroom_reviewers r on r.classroom_id = e.classroom_id
  where e.id = p_id and e.status = 'pending' and e.student_id <> actor
    and r.reviewer_id = actor
  for update of e
  for key share of r;
  if not found then return 'unavailable'; end if;

  if p_decision = 'approved' and request.transfer_from_id is not null then
    if p_confirm_transfer is not true then return 'confirmation_required'; end if;
    update public.rankup_enrollments
    set status = 'transferred'
    where id = request.transfer_from_id and student_id = request.student_id
      and period_key = request.period_key and status = 'approved'
      and classroom_id <> request.classroom_id;
    if not found then return 'stale'; end if;
  end if;

  update public.rankup_enrollments set status = p_decision where id = request.id;
  return 'decided';
end;
$$;

create function public.rankup_decide_enrollment(p_id uuid, p_decision text, p_confirm_transfer boolean)
returns text language sql security invoker set search_path = '' as $$
  select rankup_ranking_internal.decide_enrollment(p_id, p_decision, p_confirm_transfer);
$$;
revoke all on function rankup_ranking_internal.decide_enrollment(uuid, text, boolean),
  public.rankup_decide_enrollment(uuid, text, boolean) from public, anon, authenticated;
grant execute on function rankup_ranking_internal.decide_enrollment(uuid, text, boolean),
  public.rankup_decide_enrollment(uuid, text, boolean) to authenticated;

-- Certified grades stay readable to their owner and original authorized
-- reviewers. Retired requests never re-enter the pending grade queue.
alter policy rankup_read_grade_submissions on public.rankup_grade_submissions
  using (exists (
    select 1 from public.rankup_enrollments e
    where e.id = enrollment_id
      and (e.status = 'approved' or (e.status = 'transferred' and rankup_grade_submissions.status = 'certified'))
      and (
        e.student_id = (select auth.uid()) or e.classroom_id in (
          select r.classroom_id from public.rankup_classroom_reviewers r where r.reviewer_id = (select auth.uid())
        )
      )
  ));

-- Historical exam labels are visible only when the caller owns that
-- transferred enrollment and has a certified submission for the exam.
create policy rankup_own_certified_history_exams on public.rankup_exams
  for select to authenticated using (exists (
    select 1 from public.rankup_grade_submissions s
    join public.rankup_enrollments e on e.id = s.enrollment_id
    where s.exam_id = rankup_exams.id and s.status = 'certified'
      and e.status = 'transferred' and e.student_id = (select auth.uid())
  ));

commit;
