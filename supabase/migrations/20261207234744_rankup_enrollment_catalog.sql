
-- Authenticated catalog for the existing enrollment screen. Annual options
-- are grouped before the 100-row display limit, not after it.
create function rankup_ranking_internal.enrollment_catalog()
returns jsonb language sql stable security definer set search_path = '' as $$
  with actor as (
    select u.id from auth.users u where u.id = auth.uid() and not u.is_anonymous
      and u.deleted_at is null and (u.banned_until is null or u.banned_until <= now())
  ),
  enabled_periods as (
    select p.period_key, y.start_year
    from rankup_ranking_internal.academic_year_periods p
    join rankup_ranking_internal.academic_years y using (start_year)
    where y.annual_first_link_enabled
  ),
  annual_choices as (
    select distinct on (m.annual_classroom_id)
      c.id, s.name as school_name, c.grade_label, c.classroom_label, c.period_key,
      m.start_year as academic_year, s.id as school_id,
      concat_ws(', ', region.name, region.region_name) as school_location
    from rankup_ranking_internal.annual_classroom_periods m
    join enabled_periods p on p.period_key = m.period_key
    join public.rankup_classrooms c on c.id = m.classroom_id
    join rankup_ranking_internal.schools s on s.id = m.school_id
    join rankup_ranking_internal.municipalities region on region.id = s.municipality_id
    where c.accepting_requests
      and not exists (
        select 1 from enabled_periods yp
        where yp.start_year = m.start_year and not exists (
          select 1 from rankup_ranking_internal.annual_classroom_periods mp
          where mp.annual_classroom_id = m.annual_classroom_id and mp.period_key = yp.period_key
        )
      )
    order by m.annual_classroom_id, c.period_key, c.id
  ),
  choices as (
    select * from annual_choices
    union all
    select c.id, c.school_name, c.grade_label, c.classroom_label, c.period_key,
      null::smallint, null::uuid, null::text
    from public.rankup_classrooms c
    where c.accepting_requests and not exists (select 1 from enabled_periods p where p.period_key = c.period_key)
  ),
  limited as (
    select * from choices order by school_name, school_location, grade_label, classroom_label, academic_year, period_key, id limit 101
  )
  select jsonb_build_object(
    'classrooms', coalesce((select jsonb_agg(to_jsonb(c) order by school_name, school_location, grade_label, classroom_label, academic_year, period_key, id) from limited c), '[]'::jsonb),
    'annualPeriods', coalesce((select jsonb_object_agg(period_key, start_year) from enabled_periods), '{}'::jsonb)
  )
  from actor;
$$;

create function public.rankup_enrollment_catalog()
returns jsonb language sql stable security invoker set search_path = '' as $$
  select rankup_ranking_internal.enrollment_catalog();
$$;

revoke all on function rankup_ranking_internal.enrollment_catalog(),
  public.rankup_enrollment_catalog() from public, anon, authenticated;
grant execute on function rankup_ranking_internal.enrollment_catalog(),
  public.rankup_enrollment_catalog() to authenticated;
