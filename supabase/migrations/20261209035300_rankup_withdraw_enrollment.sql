begin;

set local lock_timeout = '5s';

alter table public.rankup_enrollments
  drop constraint rankup_enrollments_status_check,
  add constraint rankup_enrollments_status_check
    check (status in ('pending', 'approved', 'rejected', 'transferred', 'withdrawn'));

create unique index rankup_one_nonretired_request_per_classroom
  on public.rankup_enrollments (student_id, classroom_id)
  where status not in ('transferred', 'withdrawn');
drop index public.rankup_one_open_or_decided_request_per_classroom;

create or replace function public.rankup_stamp_enrollment_decision() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if old.status = 'approved' and new.status = 'transferred' then
    new.transferred_at := statement_timestamp();
    return new;
  end if;
  if old.status = 'pending' and new.status = 'withdrawn' and old.student_id = (select auth.uid()) then
    new.reviewed_at := statement_timestamp();
    new.reviewed_by := null;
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

create function rankup_ranking_internal.withdraw_enrollment(p_id uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
begin
  if actor is null or not exists (
    select 1 from auth.users u where u.id = actor and not u.is_anonymous
      and u.deleted_at is null and (u.banned_until is null or u.banned_until <= now())
  ) then
    return 'unavailable';
  end if;

  -- The status predicate is rechecked under the same row lock used by the review.
  -- Never update the approved source classroom or the student's grades.
  update public.rankup_enrollments e
    set status = 'withdrawn'
    where e.id = p_id and e.student_id = actor and e.status = 'pending';
  if found then return 'withdrawn'; end if;
  if exists (select 1 from public.rankup_enrollments e where e.id = p_id and e.student_id = actor) then
    return 'stale';
  end if;
  return 'unavailable';
end;
$$;

create function public.rankup_withdraw_enrollment(p_id uuid)
returns text language sql security invoker set search_path = '' as $$
  select rankup_ranking_internal.withdraw_enrollment(p_id);
$$;

revoke all on function rankup_ranking_internal.withdraw_enrollment(uuid),
  public.rankup_withdraw_enrollment(uuid) from public, anon, authenticated;
grant execute on function rankup_ranking_internal.withdraw_enrollment(uuid),
  public.rankup_withdraw_enrollment(uuid) to authenticated;

commit;
