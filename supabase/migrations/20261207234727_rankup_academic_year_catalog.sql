-- Add an explicit annual catalog without changing period-scoped records yet.
create table rankup_ranking_internal.academic_years (
  start_year smallint primary key check (start_year between 1900 and 9998)
);

create table rankup_ranking_internal.academic_year_periods (
  period_key text primary key check (period_key ~ '^[a-zA-Z0-9][a-zA-Z0-9_-]{0,39}$'),
  start_year smallint not null references rankup_ranking_internal.academic_years,
  unique (start_year, period_key)
);

create table rankup_ranking_internal.annual_classrooms (
  id uuid primary key default gen_random_uuid(),
  start_year smallint not null references rankup_ranking_internal.academic_years,
  school_id uuid not null references rankup_ranking_internal.schools,
  grade_label text not null check (length(btrim(grade_label)) between 1 and 60 and grade_label = btrim(grade_label)),
  cohort_code text not null check (cohort_code ~ '^[A-Z0-9][A-Z0-9._-]{0,39}$'),
  unique (start_year, school_id, grade_label, cohort_code),
  unique (id, start_year, school_id, grade_label)
);

-- Existing classroom IDs remain the source for grades, reviewer rights and history.
-- These reference keys let the new mapping enforce scope without inferring it from display names.
alter table public.rankup_classrooms
  add constraint rankup_classroom_period_grade_key unique (id, period_key, grade_label);
alter table rankup_ranking_internal.classroom_schools
  add constraint rankup_classroom_school_key unique (classroom_id, school_id);

create table rankup_ranking_internal.annual_classroom_periods (
  classroom_id uuid primary key,
  annual_classroom_id uuid not null,
  start_year smallint not null,
  period_key text not null,
  school_id uuid not null,
  grade_label text not null,
  unique (annual_classroom_id, period_key),
  foreign key (start_year, period_key) references rankup_ranking_internal.academic_year_periods (start_year, period_key),
  foreign key (classroom_id, period_key, grade_label) references public.rankup_classrooms (id, period_key, grade_label),
  foreign key (classroom_id, school_id) references rankup_ranking_internal.classroom_schools (classroom_id, school_id),
  foreign key (annual_classroom_id, start_year, school_id, grade_label)
    references rankup_ranking_internal.annual_classrooms (id, start_year, school_id, grade_label)
);

alter table rankup_ranking_internal.academic_years enable row level security;
alter table rankup_ranking_internal.academic_year_periods enable row level security;
alter table rankup_ranking_internal.annual_classrooms enable row level security;
alter table rankup_ranking_internal.annual_classroom_periods enable row level security;
revoke all on rankup_ranking_internal.academic_years, rankup_ranking_internal.academic_year_periods,
  rankup_ranking_internal.annual_classrooms, rankup_ranking_internal.annual_classroom_periods
  from public, anon, authenticated;

-- Inventory for a database operator before any move to annual enrollment.
-- No student identifiers are returned, and nothing is changed by the audit.
create view rankup_ranking_internal.academic_year_migration_audit with (security_invoker = true) as
with periods as (
  select period_key from public.rankup_classrooms
  union
  select period_key from rankup_ranking_internal.plans
),
active_by_year as (
  select year.start_year, e.student_id,
    count(*) filter (where e.status = 'approved') as approvals,
    count(distinct mapped.annual_classroom_id) filter (where e.status = 'approved') as annual_rooms,
    count(*) filter (where e.status = 'pending') as pending
  from public.rankup_enrollments e
  join rankup_ranking_internal.academic_year_periods year using (period_key)
  left join rankup_ranking_internal.annual_classroom_periods mapped on mapped.classroom_id = e.classroom_id
  where e.status in ('approved', 'pending')
  group by year.start_year, e.student_id
)
select 'period_without_year'::text as issue, p.period_key as scope, 1::bigint as affected_count
from periods p left join rankup_ranking_internal.academic_year_periods y using (period_key)
where y.period_key is null
union all
select 'classroom_without_annual_mapping', c.period_key, count(*)
from public.rankup_classrooms c
left join rankup_ranking_internal.annual_classroom_periods a on a.classroom_id = c.id
where a.classroom_id is null
group by c.period_key
union all
select 'multiple_approved_period_records', start_year::text, count(*)
from active_by_year where approvals > 1 group by start_year
union all
select 'different_approved_annual_classrooms', start_year::text, count(*)
from active_by_year where annual_rooms > 1 group by start_year
union all
select 'multiple_pending_period_requests', start_year::text, count(*)
from active_by_year where pending > 1 group by start_year;

revoke all on rankup_ranking_internal.academic_year_migration_audit from public, anon, authenticated;
