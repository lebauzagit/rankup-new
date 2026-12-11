
-- Only enabled pilot years use this workflow. The period-specific decision
-- remains the entry point and still verifies the assigned destination reviewer.
create function rankup_ranking_internal.check_annual_transfer(
  p_student uuid, p_year smallint, p_source uuid, p_destination uuid, p_deciding boolean
) returns integer language plpgsql security definer set search_path = '' as $$
declare
  source_cohort uuid;
  destination_cohort uuid;
  source_root uuid;
  source_grade text;
  destination_grade text;
  expected integer;
begin
  select m.annual_classroom_id, coalesce(e.annual_origin_enrollment_id, e.id), m.grade_label
  into source_cohort, source_root, source_grade
  from public.rankup_enrollments e
  join rankup_ranking_internal.annual_classroom_periods m on m.classroom_id = e.classroom_id
  where e.id = p_source and e.student_id = p_student and m.start_year = p_year
    and e.status = case when p_deciding then 'transferred' else 'approved' end;
  select m.annual_classroom_id, m.grade_label into destination_cohort, destination_grade
  from rankup_ranking_internal.annual_classroom_periods m
  where m.classroom_id = p_destination and m.start_year = p_year;

  if source_cohort is null or destination_cohort is null then
    raise exception 'Use reconciled source and destination classrooms for annual transfer' using errcode = '23514';
  end if;
  if source_cohort = destination_cohort then
    raise exception 'The student is already linked to this annual classroom' using errcode = '23505';
  end if;
  if source_grade <> destination_grade or exists (
    select 1 from rankup_ranking_internal.annual_classroom_periods m
    full join rankup_ranking_internal.annual_classroom_periods d
      on d.period_key = m.period_key and d.annual_classroom_id = destination_cohort
      and m.annual_classroom_id = source_cohort
    where (m.annual_classroom_id = source_cohort and d.period_key is null)
       or (d.annual_classroom_id = destination_cohort and m.period_key is null)
  ) then
    raise exception 'Annual transfer needs the same grade and matching period mappings' using errcode = '23514';
  end if;

  select count(*) into expected from rankup_ranking_internal.annual_classroom_periods
  where annual_classroom_id = source_cohort;
  if (
    select count(*) from public.rankup_enrollments e
    join rankup_ranking_internal.academic_year_periods p using (period_key)
    where e.student_id = p_student and p.start_year = p_year
      and (e.status = 'approved' or (p_deciding and e.id = p_source and e.status = 'transferred'))
      and (not p_deciding or e.classroom_id <> p_destination)
  ) <> expected or (
    select count(*) from public.rankup_enrollments e
    join rankup_ranking_internal.annual_classroom_periods m on m.classroom_id = e.classroom_id
    where m.annual_classroom_id = source_cohort and e.student_id = p_student
      and coalesce(e.annual_origin_enrollment_id, e.id) = source_root
      and (e.status = 'approved' or (p_deciding and e.id = p_source and e.status = 'transferred'))
  ) <> expected then
    raise exception 'Reconcile existing links before an annual transfer' using errcode = '23514';
  end if;
  return expected;
end;
$$;

create or replace function rankup_ranking_internal.guard_annual_first_link()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  school_year smallint;
  source_id uuid;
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
    where m.classroom_id = new.classroom_id and m.period_key = new.period_key and m.start_year = school_year
  ) then
    raise exception 'Classroom is not mapped to the annual catalog' using errcode = '23514';
  end if;
  if exists (
    select 1 from public.rankup_enrollments e
    join rankup_ranking_internal.academic_year_periods p using (period_key)
    where e.student_id = new.student_id and p.start_year = school_year and e.status = 'pending'
  ) then
    raise exception 'An annual classroom request already exists' using errcode = '23505';
  end if;

  select e.id into source_id from public.rankup_enrollments e
  where e.student_id = new.student_id and e.period_key = new.period_key and e.status = 'approved';
  if found then
    perform rankup_ranking_internal.check_annual_transfer(new.student_id, school_year, source_id, new.classroom_id, false);
  elsif exists (
    select 1 from public.rankup_enrollments e
    join rankup_ranking_internal.academic_year_periods p using (period_key)
    where e.student_id = new.student_id and p.start_year = school_year and e.status = 'approved'
  ) then
    raise exception 'Reconcile existing links before an annual request' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger rankup_project_annual_first_link on public.rankup_enrollments;
create trigger rankup_project_annual_first_link after update of status on public.rankup_enrollments
  for each row when (old.status = 'pending' and new.status = 'approved' and new.transfer_from_id is null)
  execute function rankup_ranking_internal.project_annual_first_link();

create function rankup_ranking_internal.project_annual_transfer()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  school_year smallint;
  destination_cohort uuid;
  source_root uuid;
  expected integer;
  moved integer;
begin
  select y.start_year, m.annual_classroom_id into school_year, destination_cohort
  from rankup_ranking_internal.academic_year_periods p
  join rankup_ranking_internal.academic_years y using (start_year)
  left join rankup_ranking_internal.annual_classroom_periods m
    on m.classroom_id = new.classroom_id and m.start_year = p.start_year
  where p.period_key = new.period_key and y.annual_first_link_enabled;
  if not found then return new; end if;

  perform pg_advisory_xact_lock(hashtext('rankup-annual-first-link:' || new.student_id::text), school_year::integer);
  expected := rankup_ranking_internal.check_annual_transfer(new.student_id, school_year, new.transfer_from_id, new.classroom_id, true);
  select coalesce(annual_origin_enrollment_id, id) into strict source_root
  from public.rankup_enrollments where id = new.transfer_from_id;

  with retired as (
    update public.rankup_enrollments e set status = 'transferred'
    from rankup_ranking_internal.academic_year_periods p
    where p.period_key = e.period_key and p.start_year = school_year
      and e.student_id = new.student_id and e.status = 'approved' and e.id <> new.id
      and coalesce(e.annual_origin_enrollment_id, e.id) = source_root
    returning e.id, e.period_key
  )
  insert into public.rankup_enrollments (
    student_id, classroom_id, period_key, status, student_name, requested_at,
    reviewed_by, reviewed_at, annual_origin_enrollment_id, transfer_from_id
  )
  select new.student_id, m.classroom_id, m.period_key, 'approved', new.student_name,
    new.requested_at, new.reviewed_by, new.reviewed_at, new.id, retired.id
  from retired
  join rankup_ranking_internal.annual_classroom_periods m using (period_key)
  where m.annual_classroom_id = destination_cohort
  order by m.period_key;

  get diagnostics moved = row_count;
  if moved <> expected - 1 then
    raise exception 'Annual transfer did not move all period links' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger rankup_project_annual_transfer after update of status on public.rankup_enrollments
  for each row when (old.status = 'pending' and new.status = 'approved' and new.transfer_from_id is not null)
  execute function rankup_ranking_internal.project_annual_transfer();

-- The existing recognition trigger covers the decision's period. Apply the
-- same provenance and eligibility rules to derived periods.
create trigger rankup_recognize_annual_transfer_certifications after insert on public.rankup_enrollments
  for each row when (new.status = 'approved' and new.annual_origin_enrollment_id is not null and new.transfer_from_id is not null)
  execute function rankup_ranking_internal.recognize_transfer_certifications();

revoke all on function rankup_ranking_internal.check_annual_transfer(uuid, smallint, uuid, uuid, boolean),
  rankup_ranking_internal.project_annual_transfer() from public, anon, authenticated;
