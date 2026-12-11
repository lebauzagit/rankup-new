-- Preserve the shared-assessment contract when preparing ranking cycles.
create or replace function public.rankup_manage_ranking_cycles(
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
        from public.rankup_exams x where x.grade_label=board.grade_label and x.period_key=board.period_key and x.shared_source_id is null),'[]'::jsonb)
    );
  end if;
  if p_action='save' then
    if p_label is null or length(btrim(p_label)) not between 1 and 100 or p_label ~ '[[:cntrl:]]'
      or p_exam_ids is null or cardinality(p_exam_ids) not between 1 and 4000
      or (select count(distinct x) from unnest(p_exam_ids) x) <> cardinality(p_exam_ids) then
      raise exception 'Invalid cycle' using errcode='22023';
    end if;
    select count(*) into n from public.rankup_exams x
      where x.id=any(p_exam_ids) and x.grade_label=board.grade_label and x.period_key=board.period_key
        and x.shared_source_id is null and x.ranking_kind in ('systematic','partial','final');
    if n <> cardinality(p_exam_ids) then raise exception 'Incompatible exams' using errcode='23514'; end if;
    -- A shared seminar is captured once; its snapshot contributes to each covered subject.
    select jsonb_agg(jsonb_build_object('id',x.id,'subject_label',subject.label,'exam_label',x.exam_label,
      'ranking_kind',x.ranking_kind,'ranking_month',x.ranking_month,'max_score',x.max_score) order by x.id,subject.label)
      into snapshot from public.rankup_exams x
      cross join lateral unnest(case when cardinality(x.shared_subjects)>0 then x.shared_subjects else array[x.subject_label] end) subject(label)
      where x.id=any(p_exam_ids);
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
