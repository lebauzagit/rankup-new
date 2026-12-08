-- Pilot is opt-in per year. Existing deployments keep the period-scoped workflow.
alter table rankup_ranking_internal.academic_years
  add column annual_first_link_enabled boolean not null default false;

alter table public.rankup_enrollments
  add column annual_origin_enrollment_id uuid
    references public.rankup_enrollments(id);
grant select (annual_origin_enrollment_id) on public.rankup_enrollments to authenticated;

-- An enabled pilot year allows one initial request. Transfers and legacy
-- reconciliation must use a later, explicit workflow rather than this shortcut.
create function rankup_ranking_internal.guard_annual_first_link()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  school_year smallint;
begin
  if new.status <> 'pending' then return new; end if;

  select y.start_year into school_year
  from rankup_ranking_internal.academic_year_periods p
  join rankup_ranking_internal.academic_years y using (start_year)
  where p.period_key = new.period_key and y.annual_first_link_enabled;
  if not found then return new; end if;

  perform pg_advisory_xact_lock(hashtext('rankup-annual-first-link:' || new.student_id::text), school_year::integer);
  if not exists (
    select 1 from rankup_ranking_internal.annual_classroom_periods m
    where m.classroom_id = new.classroom_id and m.start_year = school_year
  ) then
    raise exception 'Classroom is not mapped to the annual catalog' using errcode = '23514';
  end if;
  if exists (
    select 1 from public.rankup_enrollments e
    join rankup_ranking_internal.academic_year_periods p using (period_key)
    where e.student_id = new.student_id and p.start_year = school_year and e.status in ('pending', 'approved')
  ) then
    raise exception 'An annual classroom request or link already exists' using errcode = '23505';
  end if;
  return new;
end;
$$;

create trigger rankup_guard_annual_first_link before insert on public.rankup_enrollments
  for each row when (new.status = 'pending')
  execute function rankup_ranking_internal.guard_annual_first_link();

-- After the existing reviewer-scoped decision, derive period access from that
-- one approval. Do not create more pending requests or copy grades. An error
-- rolls back the approval and every derived row together.
create function rankup_ranking_internal.project_annual_first_link()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  school_year smallint;
  cohort uuid;
begin
  select y.start_year, link.annual_classroom_id into school_year, cohort
  from rankup_ranking_internal.academic_year_periods p
  join rankup_ranking_internal.academic_years y using (start_year)
  left join rankup_ranking_internal.annual_classroom_periods link
    on link.classroom_id = new.classroom_id and link.start_year = p.start_year
  where p.period_key = new.period_key and y.annual_first_link_enabled;
  if not found then return new; end if;

  perform pg_advisory_xact_lock(hashtext('rankup-annual-first-link:' || new.student_id::text), school_year::integer);
  if cohort is null or new.transfer_from_id is not null or new.reviewed_by is null then
    raise exception 'Annual classroom approval requires an initial mapped request' using errcode = '23514';
  end if;
  if exists (
    select 1 from public.rankup_enrollments e
    join rankup_ranking_internal.academic_year_periods p using (period_key)
    where e.student_id = new.student_id and p.start_year = school_year and e.id <> new.id
      and e.status in ('pending', 'approved')
  ) then
    raise exception 'Resolve existing enrollments before annual approval' using errcode = '23505';
  end if;

  insert into public.rankup_enrollments (
    student_id, classroom_id, period_key, status, student_name, requested_at,
    reviewed_by, reviewed_at, annual_origin_enrollment_id
  )
  select new.student_id, m.classroom_id, m.period_key, 'approved', new.student_name, new.requested_at,
    new.reviewed_by, new.reviewed_at, new.id
  from rankup_ranking_internal.annual_classroom_periods m
  where m.annual_classroom_id = cohort and m.classroom_id <> new.classroom_id
  order by m.period_key;
  return new;
end;
$$;

create trigger rankup_project_annual_first_link after update of status on public.rankup_enrollments
  for each row when (old.status = 'pending' and new.status = 'approved')
  execute function rankup_ranking_internal.project_annual_first_link();

revoke all on function rankup_ranking_internal.guard_annual_first_link(),
  rankup_ranking_internal.project_annual_first_link() from public, anon, authenticated;
