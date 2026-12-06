-- Read-only municipal standings for catalog administrators.
create function rankup_ranking_internal.classrooms_scored(p_grade text,p_period text,p_classrooms uuid[])
returns table (classroom_id uuid,alias text,score numeric)
language sql stable set search_path = '' as $scoring$
  with plan as (
    select p.grade_label, p.period_key, p.subjects, p.academic_months
    from rankup_ranking_internal.plans p
    where p.grade_label=p_grade and p.period_key=p_period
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
    select e.id as enrollment_id, c.id as classroom_id, pref.alias, x.subject_label,
      avg(n.score) filter (where x.ranking_kind = 'systematic')
        + 0.3 * avg(n.score) filter (where x.ranking_kind = 'partial')
        + 0.5 * max(n.score) filter (where x.ranking_kind = 'final') as grade
    from valid p
    join public.rankup_classrooms c on c.id = any(p_classrooms) and c.grade_label = p.grade_label and c.period_key = p.period_key
    join public.rankup_enrollments e on e.classroom_id = c.id and e.period_key = p.period_key and e.status = 'approved'
    join public.rankup_ranking_preferences pref on pref.enrollment_id = e.id and pref.opted_in
    cross join exams x
    left join public.rankup_grade_submissions n
      on n.enrollment_id = e.id and n.exam_id = x.id and n.status = 'certified' and n.max_score = x.max_score
    group by e.id, c.id, pref.alias, x.subject_label
    having count(n.id) = count(*)
  ),
  totals as (
    select g.classroom_id, g.alias, round(avg(g.grade), 2) as score
    from per_subject g
    group by g.enrollment_id, g.classroom_id, g.alias
    having count(*) = (select cardinality(subjects) from valid)
  )
  select t.classroom_id,t.alias,t.score from totals t;
$scoring$;
revoke all on function rankup_ranking_internal.classrooms_scored(text,text,uuid[]) from public, anon, authenticated;

-- Keep school publication and the private municipal preview on the same scoring rules.
create or replace function rankup_ranking_internal.school_scored(p_board uuid)
returns table (alias text, score numeric)
language sql stable set search_path = '' as $rankup_school$
  select s.alias,s.score
  from public.rankup_ranking_boards b
  cross join lateral rankup_ranking_internal.classrooms_scored(b.grade_label,b.period_key,array(
    select bc.classroom_id from rankup_ranking_internal.board_classrooms bc where bc.board_id=b.id
  )) s
  where b.id=p_board;
$rankup_school$;

create function rankup_ranking_internal.municipal_preview(p_municipality uuid, p_grade text, p_period text)
returns jsonb language plpgsql stable security definer set search_path = '' as $preview$
declare
  result jsonb;
begin
  if not rankup_ranking_internal.catalog_allowed() then
    raise exception 'Catalog administrator required' using errcode='42501';
  end if;
  if not exists (
    select 1 from rankup_ranking_internal.municipalities where id=p_municipality
  ) or not exists (
    select 1 from rankup_ranking_internal.catalog_drafts d
    join rankup_ranking_internal.plans p using (grade_label,period_key)
    where d.grade_label=p_grade and d.period_key=p_period and d.activated_at is not null
  ) then
    raise exception 'Municipality or active plan unavailable' using errcode='P0002';
  end if;
  with rooms as (
    select c.id, l.school_id
    from rankup_ranking_internal.classroom_schools l
    join rankup_ranking_internal.schools s on s.id=l.school_id
    join rankup_ranking_internal.managed_classrooms mc on mc.classroom_id=l.classroom_id
    join public.rankup_classrooms c on c.id=l.classroom_id
    where s.municipality_id=p_municipality and c.grade_label=p_grade and c.period_key=p_period
  ),
  scored as materialized (
    select x.alias,x.score,r.school_id
    from rankup_ranking_internal.classrooms_scored(p_grade,p_period,array(select id from rooms)) x
    join rooms r on r.id=x.classroom_id
  ),
  summary as (
    select count(*) as participants, count(distinct school_id) as schools from scored
  ),
  standings as (
    select rank() over(order by score desc)::integer as position,alias,score
    from scored cross join summary where summary.schools>=2 and summary.participants>=3
    order by score desc,alias limit 100
  )
  select jsonb_build_object('eligible',summary.participants,'schools',summary.schools,
    'standings',coalesce((select jsonb_agg(to_jsonb(t) order by t.position,t.alias) from standings t),'[]'::jsonb))
  into result from summary;
  return result;
end;
$preview$;
revoke all on function rankup_ranking_internal.municipal_preview(uuid,text,text) from public, anon, authenticated;
grant execute on function rankup_ranking_internal.municipal_preview(uuid,text,text) to authenticated;

create function public.rankup_municipal_preview(p_municipality uuid,p_grade text,p_period text)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select rankup_ranking_internal.municipal_preview(p_municipality,p_grade,p_period);
$$;
revoke all on function public.rankup_municipal_preview(uuid,text,text) from public, anon, authenticated;
grant execute on function public.rankup_municipal_preview(uuid,text,text) to authenticated;
