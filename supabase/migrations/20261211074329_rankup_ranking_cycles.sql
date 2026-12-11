-- An explicit school checkpoint, independent of academic months or exam labels.
create table rankup_ranking_internal.ranking_cycles (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.rankup_ranking_boards(id),
  label text not null check (length(btrim(label)) between 1 and 100),
  sequence integer not null check (sequence > 0),
  revision integer not null default 1,
  exams jsonb not null,
  closed_at timestamptz,
  published_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  unique(board_id,sequence),
  check (published_at is null or closed_at is not null)
);
alter table rankup_ranking_internal.ranking_cycles enable row level security;
revoke all on rankup_ranking_internal.ranking_cycles from public,anon,authenticated;
alter table public.rankup_ranking_boards add column active_cycle_id uuid
  references rankup_ranking_internal.ranking_cycles(id);

create function rankup_ranking_internal.cycle_scored(p_cycle uuid)
returns table (alias text,score numeric)
language sql stable set search_path = '' as $$
  with context as (
    select cy.*,b.grade_label,b.period_key from rankup_ranking_internal.ranking_cycles cy
    join public.rankup_ranking_boards b on b.id=cy.board_id
    where cy.id=p_cycle and cy.closed_at is not null
  ), expected as (
    select x.id,x.subject_label,x.ranking_kind,x.max_score
    from context cy cross join lateral jsonb_to_recordset(cy.exams)
      as x(id uuid,subject_label text,ranking_kind text,max_score numeric)
  ), components as (
    select e.id,pref.alias,x.subject_label,x.ranking_kind,
      avg(100*n.score/x.max_score) as grade,
      case x.ranking_kind when 'systematic' then 20 when 'partial' then 30 when 'final' then 50 end as weight
    from context cy
    join rankup_ranking_internal.board_classrooms bc on bc.board_id=cy.board_id
    join public.rankup_classrooms c on c.id=bc.classroom_id and c.grade_label=cy.grade_label and c.period_key=cy.period_key
    join public.rankup_enrollments e on e.classroom_id=c.id and e.period_key=cy.period_key and e.status='approved'
    join public.rankup_ranking_preferences pref on pref.enrollment_id=e.id and pref.opted_in
    cross join expected x
    left join public.rankup_grade_submissions n on n.enrollment_id=e.id and n.exam_id=x.id
      and n.status='certified' and n.max_score=x.max_score
    group by e.id,pref.alias,x.subject_label,x.ranking_kind
    having count(n.id)=count(*)
  ), subjects as (
    select c.id,c.alias,c.subject_label,sum(c.grade*c.weight)/sum(c.weight) as grade
    from components c group by c.id,c.alias,c.subject_label
    having count(*)=(select count(distinct ranking_kind) from expected)
  )
  select s.alias,round(avg(s.grade),2) from subjects s group by s.id,s.alias
  having count(*)=(select count(distinct subject_label) from expected);
$$;
revoke all on function rankup_ranking_internal.cycle_scored(uuid) from public,anon,authenticated;

create function public.rankup_manage_ranking_cycles(
  p_action text,p_board uuid,p_cycle uuid default null,p_label text default null,
  p_exam_ids uuid[] default null,p_revision integer default null,p_expected_count integer default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  board public.rankup_ranking_boards%rowtype;
  cycle rankup_ranking_internal.ranking_cycles%rowtype;
  snapshot jsonb; n integer; subjects text[];
begin
  if not rankup_ranking_internal.catalog_allowed() then
    raise exception 'Catalog administrator required' using errcode='42501';
  end if;
  if p_action='boards' then
    return coalesce((select jsonb_agg(to_jsonb(x) order by x.school_label,x.grade_label,x.period_key,x.id) from (
      select b.id,b.school_label,b.grade_label,b.period_key,b.published,
        exists(select 1 from rankup_ranking_internal.managed_boards m where m.board_id=b.id) as managed
      from public.rankup_ranking_boards b order by b.school_label,b.grade_label,b.period_key,b.id limit 100
    ) x),'[]'::jsonb);
  end if;
  select * into board from public.rankup_ranking_boards where id=p_board for update;
  if not found then raise exception 'Ranking unavailable' using errcode='P0002'; end if;
  if p_action='list' then
    return jsonb_build_object(
      'cycles',coalesce((select jsonb_agg(to_jsonb(cy) - 'created_by' order by cy.sequence)
        from rankup_ranking_internal.ranking_cycles cy where cy.board_id=board.id),'[]'::jsonb),
      'exams',coalesce((select jsonb_agg(to_jsonb(x) order by x.subject_label,x.exam_label,x.id)
        from public.rankup_exams x where x.grade_label=board.grade_label and x.period_key=board.period_key),'[]'::jsonb)
    );
  end if;
  if p_action='save' then
    if p_label is null or length(btrim(p_label)) not between 1 and 100 or p_label ~ '[[:cntrl:]]'
      or p_exam_ids is null or cardinality(p_exam_ids) not between 1 and 4000
      or (select count(distinct x) from unnest(p_exam_ids) x) <> cardinality(p_exam_ids) then
      raise exception 'Invalid cycle' using errcode='22023';
    end if;
    select jsonb_agg(jsonb_build_object('id',x.id,'subject_label',x.subject_label,'exam_label',x.exam_label,
      'ranking_kind',x.ranking_kind,'ranking_month',x.ranking_month,'max_score',x.max_score) order by x.id),count(*)
      into snapshot,n from public.rankup_exams x
      where x.id=any(p_exam_ids) and x.grade_label=board.grade_label and x.period_key=board.period_key
        and x.ranking_kind in ('systematic','partial','final');
    if n <> cardinality(p_exam_ids) then raise exception 'Incompatible exams' using errcode='23514'; end if;
    if p_cycle is null then
      if (select count(*) from rankup_ranking_internal.ranking_cycles where board_id=board.id)>=100 then
        raise exception 'Cycle limit reached' using errcode='23514';
      end if;
      insert into rankup_ranking_internal.ranking_cycles(board_id,label,sequence,exams,created_by)
      select board.id,btrim(p_label),coalesce(max(sequence),0)+1,snapshot,auth.uid()
      from rankup_ranking_internal.ranking_cycles where board_id=board.id returning * into cycle;
    else
      update rankup_ranking_internal.ranking_cycles set label=btrim(p_label),exams=snapshot,revision=revision+1
      where id=p_cycle and board_id=board.id and closed_at is null and revision=p_revision returning * into cycle;
      if not found then raise exception 'Cycle changed or already closed' using errcode='40001'; end if;
    end if;
    return to_jsonb(cycle)-'created_by';
  end if;
  select * into cycle from rankup_ranking_internal.ranking_cycles where id=p_cycle and board_id=board.id for update;
  if not found then raise exception 'Cycle unavailable' using errcode='P0002'; end if;
  if p_action='close' then
    if cycle.closed_at is not null then return to_jsonb(cycle)-'created_by'; end if;
    if cycle.revision is distinct from p_revision then raise exception 'Cycle changed' using errcode='40001'; end if;
    select p.subjects into subjects from rankup_ranking_internal.plans p
      where p.grade_label=board.grade_label and p.period_key=board.period_key;
    if exists (select 1 from unnest(subjects) s where not exists (
      select 1 from jsonb_array_elements(cycle.exams) x where x->>'subject_label'=s
    )) or exists (select 1 from jsonb_array_elements(cycle.exams) x where x->>'subject_label' <> all(subjects))
      or exists (
        select 1 from jsonb_array_elements(cycle.exams) x group by x->>'subject_label'
        having array_agg(distinct x->>'ranking_kind' order by x->>'ranking_kind') <>
          (select array_agg(distinct y->>'ranking_kind' order by y->>'ranking_kind') from jsonb_array_elements(cycle.exams) y)
      ) then
      raise exception 'Every subject needs the same component kinds' using errcode='23514';
    end if;
    update rankup_ranking_internal.ranking_cycles set closed_at=now(),revision=revision+1
      where id=cycle.id returning * into cycle;
    return to_jsonb(cycle)-'created_by';
  end if;
  if p_action is null or p_action not in ('preview','publish') or cycle.closed_at is null then
    raise exception 'Closed cycle required' using errcode='23514';
  end if;
  select count(*) into n from rankup_ranking_internal.cycle_scored(cycle.id);
  if p_action='publish' then
    if n < board.minimum_participants then raise exception 'Minimum participants not reached' using errcode='23514'; end if;
    if n is distinct from p_expected_count then raise exception 'Preview changed' using errcode='40001'; end if;
    update rankup_ranking_internal.ranking_cycles set published_at=coalesce(published_at,now()) where id=cycle.id;
    update public.rankup_ranking_boards set published=true,active_cycle_id=cycle.id where id=board.id;
    cycle.published_at := coalesce(cycle.published_at,now());
  end if;
  return jsonb_build_object('id',cycle.id,'eligible',n,'minimum',board.minimum_participants,
    'closed',true,'published',cycle.published_at is not null,'published_at',cycle.published_at);
end;
$$;
revoke all on function public.rankup_manage_ranking_cycles(text,uuid,uuid,text,uuid[],integer,integer) from public,anon,authenticated;
grant execute on function public.rankup_manage_ranking_cycles(text,uuid,uuid,text,uuid[],integer,integer) to authenticated;

create function public.rankup_visible_ranking_cycles(p_enrollment uuid default null,p_board uuid default null)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',cy.id,'board_id',cy.board_id,'label',cy.label,'sequence',cy.sequence,
    'exam_ids',(select jsonb_agg(x->>'id') from jsonb_array_elements(cy.exams) x),
    'closed_at',cy.closed_at,'published_at',cy.published_at
  ) order by cy.sequence),'[]'::jsonb)
  from rankup_ranking_internal.ranking_cycles cy
  join public.rankup_ranking_boards b on b.id=cy.board_id
  where auth.uid() is not null and (
    (p_enrollment is not null and exists (
      select 1 from public.rankup_enrollments e
      join rankup_ranking_internal.board_classrooms bc on bc.classroom_id=e.classroom_id
      where e.id=p_enrollment and e.student_id=auth.uid() and e.status='approved' and bc.board_id=b.id
    )) or (p_enrollment is null and b.id=p_board and b.published and cy.published_at is not null)
  );
$$;
revoke all on function public.rankup_visible_ranking_cycles(uuid,uuid) from public,anon,authenticated;
grant execute on function public.rankup_visible_ranking_cycles(uuid,uuid) to authenticated;

create function public.rankup_reviewer_ranking_cycles()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',cy.id,'board_id',cy.board_id,'label',cy.label,'sequence',cy.sequence,
    'exam_ids',(select jsonb_agg(x->>'id') from jsonb_array_elements(cy.exams) x),
    'closed_at',cy.closed_at,'published_at',cy.published_at,'school_label',b.school_label,
    'classroom_ids',(select jsonb_agg(bc.classroom_id) from rankup_ranking_internal.board_classrooms bc
      join public.rankup_classroom_reviewers r on r.classroom_id=bc.classroom_id
      where bc.board_id=cy.board_id and r.reviewer_id=auth.uid())
  ) order by cy.sequence),'[]'::jsonb)
  from rankup_ranking_internal.ranking_cycles cy
  join public.rankup_ranking_boards b on b.id=cy.board_id
  where auth.uid() is not null and exists (
    select 1 from rankup_ranking_internal.board_classrooms bc
    join public.rankup_classroom_reviewers r on r.classroom_id=bc.classroom_id
    where bc.board_id=cy.board_id and r.reviewer_id=auth.uid()
  );
$$;
revoke all on function public.rankup_reviewer_ranking_cycles() from public,anon,authenticated;
grant execute on function public.rankup_reviewer_ranking_cycles() to authenticated;

create function public.rankup_cycle_standings(p_cycle uuid)
returns table ("position" integer,alias text,score numeric)
language sql stable security definer set search_path = '' as $$
  with visible as (
    select cy.id,b.minimum_participants from rankup_ranking_internal.ranking_cycles cy
    join public.rankup_ranking_boards b on b.id=cy.board_id
    where cy.id=p_cycle and cy.published_at is not null and b.published and auth.uid() is not null
  ), scored as materialized (
    select s.* from visible v cross join lateral rankup_ranking_internal.cycle_scored(v.id) s
  )
  select rank() over(order by s.score desc)::integer,s.alias,s.score from scored s
  where (select count(*) from scored)>=(select minimum_participants from visible)
  order by s.score desc,s.alias limit 100;
$$;
revoke all on function public.rankup_cycle_standings(uuid) from public,anon,authenticated;
grant execute on function public.rankup_cycle_standings(uuid) to authenticated;

-- Existing school readers and publication previews follow the explicitly published cycle.
-- Boards without cycles keep the original final-period calculation.
create or replace function rankup_ranking_internal.school_scored(p_board uuid)
returns table (alias text,score numeric)
language sql stable set search_path = '' as $$
  select s.alias,s.score from public.rankup_ranking_boards b
  join rankup_ranking_internal.ranking_cycles cy on cy.id=b.active_cycle_id and cy.board_id=b.id and cy.published_at is not null
  cross join lateral rankup_ranking_internal.cycle_scored(cy.id) s where b.id=p_board
  union all
  select s.alias,s.score from public.rankup_ranking_boards b
  cross join lateral rankup_ranking_internal.classrooms_scored(b.grade_label,b.period_key,array(
    select bc.classroom_id from rankup_ranking_internal.board_classrooms bc where bc.board_id=b.id
  )) s where b.id=p_board and b.active_cycle_id is null;
$$;
