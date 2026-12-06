-- School ranking drafts: private population, explicit publication and no changes to existing boards.
create table rankup_ranking_internal.managed_boards (
  board_id uuid primary key references public.rankup_ranking_boards(id),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  published_at timestamptz
);
alter table rankup_ranking_internal.managed_boards enable row level security;
revoke all on rankup_ranking_internal.managed_boards from public, anon, authenticated;

-- Scoring is shared between the private preview and the published read path.
create function rankup_ranking_internal.school_scored(p_board uuid)
returns table (alias text, score numeric)
language sql stable set search_path = '' as $rankup_score$
  with plan as (
    select b.id, b.grade_label, b.period_key, p.subjects, p.academic_months
    from public.rankup_ranking_boards b
    join rankup_ranking_internal.plans p using (grade_label, period_key)
    where b.id = p_board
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
  select t.alias,t.score from totals t;
$rankup_score$;
revoke all on function rankup_ranking_internal.school_scored(uuid) from public, anon, authenticated;

create or replace function rankup_ranking_internal.school_standings(p_board uuid)
returns table ("position" integer, alias text, score numeric)
language sql stable security definer set search_path = '' as $$
  with published_board as (
    select id, minimum_participants from public.rankup_ranking_boards
    where id = p_board and published and (select auth.uid()) is not null
  ),
  scored as materialized (
    select s.* from published_board b
    cross join lateral rankup_ranking_internal.school_scored(b.id) s
  )
  select rank() over (order by s.score desc)::integer, s.alias, s.score
  from scored s
  where (select count(*) from scored) >= (select minimum_participants from published_board)
  order by s.score desc, s.alias
  limit 100;
$$;

create function rankup_ranking_internal.manage_school_rankings(
  p_action text, p_classrooms uuid[], p_board uuid, p_expected_count integer
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  seed public.rankup_classrooms%rowtype;
  board public.rankup_ranking_boards%rowtype;
  n integer;
  linked integer;
begin
  if not rankup_ranking_internal.catalog_allowed() then
    raise exception 'Catalog administrator required' using errcode = '42501';
  end if;

  if p_action = 'list' then
    return jsonb_build_object(
      'classrooms', coalesce((
        select jsonb_agg(to_jsonb(x)) from (
          select c.id, c.school_name, c.grade_label, c.period_key, c.classroom_label
          from public.rankup_classrooms c
          join rankup_ranking_internal.managed_classrooms m on m.classroom_id = c.id
          join rankup_ranking_internal.catalog_drafts p
            on (p.grade_label,p.period_key) = (c.grade_label,c.period_key) and p.activated_at is not null
          where not exists (
            select 1 from rankup_ranking_internal.board_classrooms bc where bc.classroom_id = c.id
          ) and not exists (
            select 1 from public.rankup_ranking_boards b
            where (b.grade_label,b.period_key) = (c.grade_label,c.period_key)
              and lower(btrim(b.school_label)) = lower(btrim(c.school_name))
          )
          order by c.school_name, c.grade_label, c.period_key, c.classroom_label, c.id
          limit 250
        ) x
      ), '[]'::jsonb),
      'boards', coalesce((
        select jsonb_agg(to_jsonb(x)) from (
          select b.id,b.school_label,b.grade_label,b.period_key,b.published
          from public.rankup_ranking_boards b
          join rankup_ranking_internal.managed_boards m on m.board_id = b.id
          order by m.created_at desc,b.id limit 100
        ) x
      ), '[]'::jsonb)
    );
  end if;

  if p_action = 'create' then
    n := coalesce(cardinality(p_classrooms),0);
    if n not between 1 and 100 or exists (select 1 from unnest(p_classrooms) u(id) where u.id is null)
      or n <> (select count(distinct u.id) from unnest(p_classrooms) u(id)) then
      raise exception 'Invalid classroom selection' using errcode = '22023';
    end if;
    select * into seed from public.rankup_classrooms where id = p_classrooms[1];
    if not found then
      raise exception 'Classroom unavailable' using errcode = 'P0002';
    end if;
    -- Serialize competing drafts for one school, grade and period.
    perform pg_advisory_xact_lock(hashtextextended(
      jsonb_build_array(lower(btrim(seed.school_name)),seed.grade_label,seed.period_key)::text, 42731
    ));
    if not exists (
      select 1 from rankup_ranking_internal.catalog_drafts p
      where (p.grade_label,p.period_key) = (seed.grade_label,seed.period_key) and p.activated_at is not null
    ) or n <> (
      select count(*) from public.rankup_classrooms c
      join rankup_ranking_internal.managed_classrooms m on m.classroom_id = c.id
      where c.id = any(p_classrooms)
        and (c.grade_label,c.period_key) = (seed.grade_label,seed.period_key)
        and lower(btrim(c.school_name)) = lower(btrim(seed.school_name))
    ) then
      raise exception 'Classrooms must share school and activated plan' using errcode = '23514';
    end if;
    if exists (select 1 from rankup_ranking_internal.board_classrooms bc where bc.classroom_id = any(p_classrooms))
      or exists (
        select 1 from public.rankup_ranking_boards b
        where (b.grade_label,b.period_key) = (seed.grade_label,seed.period_key)
          and lower(btrim(b.school_label)) = lower(btrim(seed.school_name))
      ) then
      raise exception 'Ranking or classroom already linked' using errcode = '23505';
    end if;
    insert into public.rankup_ranking_boards(school_label,grade_label,period_key)
    values (btrim(seed.school_name),seed.grade_label,seed.period_key) returning * into board;
    insert into rankup_ranking_internal.managed_boards(board_id,created_by) values (board.id,auth.uid());
    insert into rankup_ranking_internal.board_classrooms(classroom_id,board_id)
    select u.id,board.id from unnest(p_classrooms) u(id) order by u.id;
    return jsonb_build_object('id',board.id);
  end if;

  if p_action is null or p_action not in ('preview','publish') or p_board is null then
    raise exception 'Invalid ranking operation' using errcode = '22023';
  end if;
  select b.* into board from public.rankup_ranking_boards b
  join rankup_ranking_internal.managed_boards m on m.board_id = b.id
  where b.id = p_board for update of b;
  if not found then raise exception 'Ranking unavailable' using errcode = 'P0002'; end if;

  select count(*) into n from rankup_ranking_internal.school_scored(board.id);
  select count(*) into linked from rankup_ranking_internal.board_classrooms where board_id = board.id;
  if p_action = 'publish' and not board.published then
    if n < board.minimum_participants or linked < 1 then
      raise exception 'Minimum participants not reached' using errcode = '23514';
    end if;
    if p_expected_count is distinct from n then
      raise exception 'Preview changed' using errcode = '40001';
    end if;
    update public.rankup_ranking_boards set published = true where id = board.id;
    update rankup_ranking_internal.managed_boards set published_at = now() where board_id = board.id;
    board.published := true;
  end if;
  return jsonb_build_object(
    'id',board.id,'published',board.published,'eligible',n,'minimum',board.minimum_participants,
    'classrooms',coalesce((
      select jsonb_agg(jsonb_build_object('id',c.id,'label',c.classroom_label) order by c.classroom_label,c.id)
      from rankup_ranking_internal.board_classrooms bc
      join public.rankup_classrooms c on c.id=bc.classroom_id where bc.board_id=board.id
    ),'[]'::jsonb)
  );
end;
$$;
revoke all on function rankup_ranking_internal.manage_school_rankings(text,uuid[],uuid,integer) from public, anon, authenticated;
grant execute on function rankup_ranking_internal.manage_school_rankings(text,uuid[],uuid,integer) to authenticated;

create function public.rankup_manage_school_rankings(
  p_action text, p_classrooms uuid[] default null, p_board uuid default null, p_expected_count integer default null
)
returns jsonb language sql security invoker set search_path = '' as $$
  select rankup_ranking_internal.manage_school_rankings(p_action,p_classrooms,p_board,p_expected_count);
$$;
revoke all on function public.rankup_manage_school_rankings(text,uuid[],uuid,integer) from public, anon, authenticated;
grant execute on function public.rankup_manage_school_rankings(text,uuid[],uuid,integer) to authenticated;
