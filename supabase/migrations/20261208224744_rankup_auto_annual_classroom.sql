-- Automatic enrollment for new, canonical September–June courses only.
-- No existing course, classroom, enrollment or grade is backfilled here.
alter table rankup_ranking_internal.academic_years
  add column auto_provisioned boolean not null default false;

-- Serialize the first classroom across grades and through the older create RPC
-- as well. After that first insert, no unmapped classroom may open in this course.
create function rankup_ranking_internal.guard_auto_annual_classroom()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' and new.period_key ~ '^curso-[1-9][0-9]{3}-[1-9][0-9]{3}$' then
    perform pg_advisory_xact_lock(hashtext('rankup-auto-annual-classroom'), hashtext(new.period_key));
  end if;

  if new.accepting_requests and exists (
    select 1 from rankup_ranking_internal.academic_year_periods p
    join rankup_ranking_internal.academic_years y using (start_year)
    where p.period_key = new.period_key and y.auto_provisioned
  ) and not exists (
    select 1 from rankup_ranking_internal.annual_classroom_periods m
    where m.classroom_id = new.id and m.period_key = new.period_key
  ) then
    raise exception 'Annual classroom must be mapped before opening' using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke all on function rankup_ranking_internal.guard_auto_annual_classroom() from public, anon, authenticated;

create trigger rankup_guard_auto_annual_classroom
before insert or update of accepting_requests on public.rankup_classrooms
for each row execute function rankup_ranking_internal.guard_auto_annual_classroom();

-- Called only after the admin RPC inserts both the room and its canonical school
-- link, while it still holds the transaction lock from the insert trigger.
create function rankup_ranking_internal.provision_annual_classroom(
  p_classroom uuid, p_school uuid, p_grade text, p_period text
) returns void language plpgsql set search_path = '' as $$
declare
  months jsonb := rankup_ranking_internal.academic_course_months(p_period);
  school_year smallint;
  cohort uuid;
begin
  if months is null or p_grade !~ '^(1[0-2]|[7-9])$' then return; end if;
  school_year := substring(p_period from 7 for 4)::smallint;
  if school_year < 1900 then return; end if;

  if not exists (select 1 from rankup_ranking_internal.academic_years y where y.start_year = school_year) then
    if exists (
      select 1 from public.rankup_classrooms c where c.period_key = p_period and c.id <> p_classroom
    ) then
      -- Even a closed legacy classroom needs an explicit reconciliation.
      return;
    end if;
    insert into rankup_ranking_internal.academic_years(start_year, annual_first_link_enabled, auto_provisioned)
      values (school_year, true, true);
    insert into rankup_ranking_internal.academic_year_periods(start_year, period_key)
      values (school_year, p_period);
  end if;

  if not exists (
    select 1 from rankup_ranking_internal.academic_year_periods p
    join rankup_ranking_internal.academic_years y using (start_year)
    where p.period_key = p_period and y.start_year = school_year and y.auto_provisioned
      and not exists (select 1 from rankup_ranking_internal.academic_year_periods other
        where other.start_year = school_year and other.period_key <> p_period)
  ) then return; end if;

  -- A canonical full-year plan has one period per course; a room ID, not a
  -- display label, identifies its cohort. Names may repeat across schools.
  insert into rankup_ranking_internal.annual_classrooms(start_year, school_id, grade_label, cohort_code)
    values (school_year, p_school, p_grade, upper(p_classroom::text)) returning id into cohort;
  insert into rankup_ranking_internal.annual_classroom_periods(
    classroom_id, annual_classroom_id, start_year, period_key, school_id, grade_label
  ) values (p_classroom, cohort, school_year, p_period, p_school, p_grade);
end;
$$;

revoke all on function rankup_ranking_internal.provision_annual_classroom(uuid,uuid,text,text) from public, anon, authenticated;

-- Create the classroom and its canonical school link in one transaction.
create or replace function rankup_ranking_internal.create_classroom_for_school(
  p_school uuid, p_grade text, p_period text, p_label text
) returns jsonb language plpgsql security definer set search_path = '' as $school_classroom$
declare
  canonical_name text;
  new_id uuid;
  actor uuid := auth.uid();
begin
  if actor is null or not rankup_ranking_internal.catalog_allowed() then
    raise exception 'Catalog administrator required' using errcode = '42501';
  end if;
  if p_school is null or p_grade is null or length(p_grade) not between 1 and 60 or p_grade <> btrim(p_grade)
    or p_period is null or p_period !~ '^[a-z0-9][a-z0-9_-]{0,39}$'
    or p_label is null or length(p_label) not between 1 and 60 or p_label <> btrim(p_label)
    or concat(p_grade,p_label) ~ '[[:cntrl:]]' then
    raise exception 'Invalid classroom data' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtext(p_grade),hashtext(p_period));
  select s.name into canonical_name from rankup_ranking_internal.schools s where s.id=p_school for share;
  if not found then raise exception 'School unavailable' using errcode='P0002'; end if;

  if not exists (select 1 from rankup_ranking_internal.catalog_drafts d
    join rankup_ranking_internal.plans p using (grade_label,period_key)
    where d.grade_label=p_grade and d.period_key=p_period and d.activated_at is not null) then
    raise exception 'Activated catalog plan required' using errcode='23514';
  end if;
  if exists (select 1 from public.rankup_classrooms c
    left join rankup_ranking_internal.classroom_schools l on l.classroom_id=c.id
    where c.grade_label=p_grade and c.period_key=p_period and lower(c.classroom_label)=lower(p_label)
      and (l.school_id=p_school or (l.school_id is null and lower(c.school_name)=lower(canonical_name)))) then
    raise exception 'Classroom already exists' using errcode='23505';
  end if;

  insert into public.rankup_classrooms(school_name,grade_label,classroom_label,period_key,accepting_requests)
    values(canonical_name,p_grade,p_label,p_period,false) returning id into new_id;
  insert into rankup_ranking_internal.managed_classrooms(classroom_id,created_by) values(new_id,actor);
  insert into rankup_ranking_internal.classroom_schools(classroom_id,school_id,linked_by) values(new_id,p_school,actor);
  perform rankup_ranking_internal.provision_annual_classroom(new_id,p_school,p_grade,p_period);
  return jsonb_build_object('id',new_id);
end;
$school_classroom$;
