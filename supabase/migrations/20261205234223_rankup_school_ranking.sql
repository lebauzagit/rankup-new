create schema rankup_ranking_internal;
revoke all on schema rankup_ranking_internal from public, anon, authenticated;
grant usage on schema rankup_ranking_internal to authenticated;

alter table public.rankup_exams
  add column ranking_kind text,
  add column ranking_month date,
  add constraint rankup_exam_ranking_scale check (
    (ranking_kind is null and ranking_month is null)
    or (ranking_kind is not null and (
      (ranking_kind = 'systematic' and ranking_month is not null
        and extract(day from ranking_month) = 1 and max_score = 20)
      or (ranking_kind in ('partial', 'final') and ranking_month is null and max_score = 100)
    ))
  );

create table rankup_ranking_internal.plans (
  grade_label text not null,
  period_key text not null,
  subjects text[] not null check (cardinality(subjects) between 1 and 50),
  academic_months date[] not null check (cardinality(academic_months) between 1 and 12),
  primary key (grade_label, period_key)
);

create table public.rankup_ranking_boards (
  id uuid primary key default gen_random_uuid(),
  school_label text not null check (length(btrim(school_label)) between 1 and 160),
  grade_label text not null,
  period_key text not null,
  is_demo boolean not null default false,
  published boolean not null default false,
  minimum_participants smallint not null default 3
    check (minimum_participants between 1 and 100 and (is_demo or minimum_participants >= 3)),
  foreign key (grade_label, period_key) references rankup_ranking_internal.plans(grade_label, period_key)
);
create index rankup_ranking_board_plan on public.rankup_ranking_boards (grade_label, period_key);

create table rankup_ranking_internal.board_classrooms (
  classroom_id uuid primary key references public.rankup_classrooms(id),
  board_id uuid not null references public.rankup_ranking_boards(id)
);
create index rankup_classrooms_by_board on rankup_ranking_internal.board_classrooms (board_id);

create table public.rankup_ranking_preferences (
  enrollment_id uuid primary key references public.rankup_enrollments(id) on delete cascade,
  alias text not null unique default ('Estudiante-' || left(replace(gen_random_uuid()::text, '-', ''), 12)),
  opted_in boolean not null default false
);

alter table rankup_ranking_internal.plans enable row level security;
alter table rankup_ranking_internal.board_classrooms enable row level security;
alter table public.rankup_ranking_boards enable row level security;
alter table public.rankup_ranking_preferences enable row level security;
revoke all on public.rankup_ranking_boards, public.rankup_ranking_preferences from public, anon, authenticated;
grant select on public.rankup_ranking_boards, public.rankup_ranking_preferences to authenticated;
grant insert (enrollment_id, opted_in), update (opted_in) on public.rankup_ranking_preferences to authenticated;

create policy rankup_list_published_ranking_boards on public.rankup_ranking_boards for select to authenticated
  using (published and (select auth.uid()) is not null);
create policy rankup_read_own_ranking_preference on public.rankup_ranking_preferences for select to authenticated
  using (exists (
    select 1 from public.rankup_enrollments e
    where e.id = enrollment_id and e.student_id = (select auth.uid()) and e.status = 'approved'
  ));
create policy rankup_insert_own_ranking_preference on public.rankup_ranking_preferences for insert to authenticated
  with check (exists (
    select 1 from public.rankup_enrollments e
    where e.id = enrollment_id and e.student_id = (select auth.uid()) and e.status = 'approved'
  ));
create policy rankup_change_own_ranking_preference on public.rankup_ranking_preferences for update to authenticated
  using (exists (
    select 1 from public.rankup_enrollments e
    where e.id = enrollment_id and e.student_id = (select auth.uid()) and e.status = 'approved'
  ))
  with check (exists (
    select 1 from public.rankup_enrollments e
    where e.id = enrollment_id and e.student_id = (select auth.uid()) and e.status = 'approved'
  ));

create function public.rankup_set_ranking_preference(p_enrollment uuid, p_opted_in boolean)
returns void language sql security invoker set search_path = '' as $$
  insert into public.rankup_ranking_preferences(enrollment_id, opted_in)
  values (p_enrollment, p_opted_in)
  on conflict (enrollment_id) do update set opted_in = excluded.opted_in;
$$;
revoke all on function public.rankup_set_ranking_preference(uuid, boolean) from public, anon, authenticated;
grant execute on function public.rankup_set_ranking_preference(uuid, boolean) to authenticated;

-- An individual grade is never returned by this cross-student calculation.
-- The non-exposed routine returns only opted-in aliases, positions and final scores.
create function rankup_ranking_internal.school_standings(p_board uuid)
returns table ("position" integer, alias text, score numeric)
language sql stable security definer set search_path = '' as $$
  with plan as (
    select b.id, b.grade_label, b.period_key, b.minimum_participants, p.subjects, p.academic_months
    from public.rankup_ranking_boards b
    join rankup_ranking_internal.plans p using (grade_label, period_key)
    where b.id = p_board and b.published and (select auth.uid()) is not null
  ),
  exams as (
    select x.id, x.subject_label, x.ranking_kind, x.ranking_month, x.max_score
    from public.rankup_exams x join plan p using (grade_label, period_key)
  ),
  valid as (
    select p.* from plan p
    where cardinality(p.subjects) = (select count(distinct s) from unnest(p.subjects) s)
      and cardinality(p.academic_months) = (select count(distinct m) from unnest(p.academic_months) m)
      and not exists (select 1 from unnest(p.subjects) s where length(btrim(s)) not between 1 and 100)
      and not exists (select 1 from unnest(p.academic_months) m where extract(day from m) <> 1)
      and not exists (
        select 1 from exams x
        where x.ranking_kind is null or x.subject_label <> all(p.subjects)
          or (x.ranking_kind = 'systematic' and x.ranking_month <> all(p.academic_months))
      )
      and not exists (
        select 1 from unnest(p.subjects) s
        where (select count(*) from exams x where x.subject_label = s and x.ranking_kind = 'partial') not between 1 and 2
           or (select count(*) from exams x where x.subject_label = s and x.ranking_kind = 'final') <> 1
           or exists (
             select 1 from unnest(p.academic_months) m
             where (select count(*) from exams x
                    where x.subject_label = s and x.ranking_kind = 'systematic' and x.ranking_month = m) < 2
           )
      )
  ),
  per_subject as (
    select e.id as enrollment_id, pref.alias, x.subject_label,
      avg(n.score) filter (where x.ranking_kind = 'systematic')
        + 0.3 * avg(n.score) filter (where x.ranking_kind = 'partial')
        + 0.5 * max(n.score) filter (where x.ranking_kind = 'final') as grade
    from valid p
    join rankup_ranking_internal.board_classrooms bc on bc.board_id = p.id
    join public.rankup_classrooms c on c.id = bc.classroom_id and c.grade_label = p.grade_label and c.period_key = p.period_key
    join public.rankup_enrollments e on e.classroom_id = c.id and e.period_key = p.period_key and e.status = 'approved'
    join public.rankup_ranking_preferences pref on pref.enrollment_id = e.id and pref.opted_in
    cross join exams x
    left join public.rankup_grade_submissions n
      on n.enrollment_id = e.id and n.exam_id = x.id and n.status = 'certified' and n.max_score = x.max_score
    group by e.id, pref.alias, x.subject_label
    having count(n.id) = count(*)
  ),
  totals as (
    select g.alias, round(avg(g.grade), 2) as score
    from per_subject g
    group by g.enrollment_id, g.alias
    having count(*) = (select cardinality(subjects) from valid)
  )
  select rank() over (order by t.score desc)::integer, t.alias, t.score
  from totals t
  where (select count(*) from totals) >= (select minimum_participants from valid)
  order by t.score desc, t.alias
  limit 100;
$$;
revoke all on function rankup_ranking_internal.school_standings(uuid) from public, anon, authenticated;
grant execute on function rankup_ranking_internal.school_standings(uuid) to authenticated;

create function public.rankup_school_standings(p_board uuid)
returns table ("position" integer, alias text, score numeric)
language sql stable security invoker set search_path = '' as $$
  select a."position",a.alias,a.score from rankup_ranking_internal.school_standings(p_board) a;
$$;
revoke all on function public.rankup_school_standings(uuid) from public, anon, authenticated;
grant execute on function public.rankup_school_standings(uuid) to authenticated;
