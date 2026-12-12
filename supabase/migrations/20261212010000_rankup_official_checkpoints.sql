begin;

-- Progressive competitions are opt-in. Existing school boards never read these tables.
create table rankup_ranking_internal.checkpoints (
  id uuid primary key default gen_random_uuid(),
  period_id uuid not null references public.rankup_capture_periods,
  grade text not null, course text not null,
  mode text not null check(mode in ('period','cumulative')),
  label text not null check(length(btrim(label)) between 1 and 100),
  starts date not null, ends date not null check(ends>=starts),
  minimum integer not null check(minimum>=1),
  subjects text[] not null,
  definitive boolean not null,
  author uuid not null,
  created_at timestamptz not null default clock_timestamp(),
  unique(grade,course,mode,starts)
);
create table rankup_ranking_internal.checkpoint_requirements (
  checkpoint uuid references rankup_ranking_internal.checkpoints,
  exam uuid references public.rankup_exams,
  subject text, kind text not null, maximum numeric not null check(maximum>0),
  primary key(checkpoint,exam,subject)
);
create table rankup_ranking_internal.scope_preferences (
  enrollment uuid references public.rankup_enrollments,
  scope text check(scope in ('classroom','school','municipality','province','country')),
  enabled boolean not null, changed_at timestamptz not null default clock_timestamp(),
  primary key(enrollment,scope)
);
create table rankup_ranking_internal.checkpoint_publications (
  id bigint generated always as identity primary key,
  checkpoint uuid not null references rankup_ranking_internal.checkpoints,
  scope text not null, area text not null,
  published_at timestamptz not null default clock_timestamp(),
  visible boolean not null, corrected boolean not null default false
);
create index checkpoint_latest on rankup_ranking_internal.checkpoint_publications(checkpoint,scope,area,id desc);
create table rankup_ranking_internal.checkpoint_results (
  publication bigint references rankup_ranking_internal.checkpoint_publications,
  enrollment uuid references public.rankup_enrollments,
  score numeric not null, position integer not null, division text not null,
  primary key(publication,enrollment)
);
create index checkpoint_positions on rankup_ranking_internal.checkpoint_results(publication,position,enrollment);
create table rankup_ranking_internal.grade_corrections (
  id bigint generated always as identity primary key,
  original uuid not null references public.rankup_grade_submissions,
  before_score numeric not null, after_score numeric not null,
  reason text not null check(length(btrim(reason)) between 5 and 500),
  author uuid not null, corrected_at timestamptz not null default clock_timestamp()
);
create table rankup_ranking_internal.correction_officers (
  officer uuid primary key references auth.users on delete cascade
);

-- Derive all geographic membership from confirmed links. No comparison by name.
create view rankup_ranking_internal.checkpoint_members as
select e.id enrollment,e.student_id,c.grade_label grade,e.period_key course,e.status,
  g.scope,g.area,g.division
from public.rankup_enrollments e
join public.rankup_classrooms c on c.id=e.classroom_id and c.period_key=e.period_key
join rankup_ranking_internal.managed_classrooms mc on mc.classroom_id=c.id
left join rankup_ranking_internal.classroom_schools l on l.classroom_id=c.id
left join rankup_ranking_internal.schools s on s.id=l.school_id
left join rankup_ranking_internal.municipalities m on m.id=s.municipality_id
cross join lateral (values
  ('classroom',c.id::text,c.id::text),
  ('school',s.id::text,s.id::text),
  ('municipality',m.id::text,s.id::text),
  ('province',m.country_code||'/'||m.region_code,m.id::text),
  ('country',m.country_code,m.region_code)
) g(scope,area,division)
where g.area is not null and e.status in ('approved','transferred')
  and not exists(select 1 from rankup_ranking_internal.board_classrooms bc
    join public.rankup_ranking_boards b on b.id=bc.board_id where bc.classroom_id=c.id and b.is_demo);

create function rankup_ranking_internal.academic_today() returns date language sql stable
set search_path='' as $$ select (statement_timestamp() at time zone 'America/Havana')::date $$;

-- All subjects receive exactly the same ordered capture periods.
create function public.rankup_checkpoint_admin(p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,rankup_ranking_internal,pg_temp as $$
declare
  p public.rankup_capture_periods; k checkpoints; prior checkpoints;
  selected text[]; available text[]; n int; expected int; coverage int;
begin
  if auth.uid() is null or not catalog_allowed() then raise insufficient_privilege; end if;
  if p_action='list' then
    return jsonb_build_object('periods',coalesce((select jsonb_agg(jsonb_build_object(
      'id',cp.id,'label',cp.label,'grade',cp.grade_label,'course',cp.period_key,'subjects',a.subjects,
      'opens',date_trunc('month',cp.coverage_end)::date,'sequence',cp.sequence)
      order by cp.period_key desc,cp.grade_label,cp.sequence)
      from public.rankup_capture_periods cp join plans a using(grade_label,period_key)),'[]'),
      'cuts',coalesce((select jsonb_agg(to_jsonb(q)-'author' order by q.starts desc) from checkpoints q),'[]'));
  end if;
  if p_action is null or p_action not in ('preview','schedule') then raise invalid_parameter_value; end if;
  select * into strict p from public.rankup_capture_periods where id=(p_data->>'period')::uuid;
  select subjects into strict available from plans where grade_label=p.grade_label and period_key=p.period_key for update;
  selected := array(select distinct value from jsonb_array_elements_text(p_data->'subjects') order by value);
  k.grade:=p.grade_label; k.course:=p.period_key; k.period_id:=p.id;
  k.mode:=p_data->>'mode'; k.label:=btrim(p_data->>'label'); k.minimum:=(p_data->>'minimum')::int;
  k.starts:=(p_data->>'starts')::date; k.ends:=(p_data->>'ends')::date;
  k.definitive:=(p_data->>'final')::boolean;
  -- A partial spanning Sep-Dec is never a September assessment.
  if k.starts < greatest(academic_today(),date_trunc('month',p.coverage_end)::date)
    or not (selected <@ available) or cardinality(selected)<k.minimum
    or (k.definitive and (k.mode<>'cumulative' or p.kind<>'final' or not (available <@ selected) or k.starts<=p.coverage_end))
    or exists(select 1 from checkpoints a where a.grade=k.grade and a.course=k.course
      and (a.minimum<>k.minimum or (a.mode=k.mode and (a.ends>=k.starts or a.definitive))))
    then raise check_violation; end if;
  select * into prior from checkpoints a where a.grade=k.grade and a.course=k.course and a.mode=k.mode order by starts desc limit 1;
  if prior.id is not null and ((select sequence from public.rankup_capture_periods where id=prior.period_id)>p.sequence
    or ((prior.period_id=p.id or k.mode='cumulative') and not prior.subjects <@ selected)) then raise check_violation; end if;
  insert into checkpoints(period_id,grade,course,mode,label,starts,ends,minimum,subjects,definitive,author)
    values(p.id,k.grade,k.course,k.mode,k.label,k.starts,k.ends,k.minimum,selected,k.definitive,auth.uid()) returning * into k;
  insert into checkpoint_requirements
    select k.id,coalesce(x.shared_source_id,x.id),x.subject_label,x.ranking_kind,x.max_score
    from public.rankup_exams x join public.rankup_capture_periods cp on cp.id=x.capture_period_id
    join public.rankup_exams src on src.id=coalesce(x.shared_source_id,x.id) and src.capture_period_id=cp.id
      and src.max_score=x.max_score and src.grade_label=k.grade and src.period_key=k.course
    where x.grade_label=k.grade and x.period_key=k.course and x.subject_label=any(selected)
      and cp.grade_label=k.grade and cp.period_key=k.course and cp.kind=x.ranking_kind
      and (cp.id=p.id or (k.mode='cumulative' and cp.sequence<p.sequence));
  get diagnostics n=row_count;
  expected:=cardinality(selected)*case when k.mode='period' then 1 else p.sequence end;
  if n<>expected or (select count(distinct r.exam) from checkpoint_requirements r where r.checkpoint=k.id)<k.minimum
    or (k.definitive and n<>(select count(*) from public.rankup_exams where grade_label=k.grade and period_key=k.course))
    then raise check_violation; end if;
  if p_action='preview' then
    select count(*) into coverage from (
      select g.enrollment_id from checkpoint_requirements r
      join public.rankup_grade_submissions g on g.exam_id=r.exam and g.status='certified' and g.max_score=r.maximum
      join public.rankup_enrollments e on e.id=g.enrollment_id and e.status='approved'
      where r.checkpoint=k.id group by g.enrollment_id having count(*)=n
    ) v;
    delete from checkpoint_requirements where checkpoint=k.id;
    delete from checkpoints where id=k.id;
    return jsonb_build_object('requirements',n,'coverage',coverage);
  end if;
  return jsonb_build_object('id',k.id);
end $$;

create function public.rankup_checkpoint_consent(p_entry uuid,p_scope text,p_enabled boolean)
returns void language plpgsql security definer set search_path=pg_catalog,rankup_ranking_internal,pg_temp as $$
begin
  if not exists(select 1 from checkpoint_members m where m.student_id=auth.uid() and m.enrollment=p_entry
    and m.scope=p_scope and (m.status='approved' or not p_enabled)) then raise insufficient_privilege; end if;
  perform ensure_student_alias(auth.uid());
  insert into scope_preferences(enrollment,scope,enabled) values(p_entry,p_scope,p_enabled)
    on conflict(enrollment,scope) do update set enabled=excluded.enabled,changed_at=clock_timestamp()
    where scope_preferences.enabled<>excluded.enabled;
end $$;

-- Only complete scores are cached. Missing certifications are retried on the next refresh.
create table rankup_ranking_internal.checkpoint_scores (
  checkpoint uuid references rankup_ranking_internal.checkpoints,
  enrollment uuid references public.rankup_enrollments,
  score numeric not null, primary key(checkpoint,enrollment)
);
create index checkpoint_required_exam on rankup_ranking_internal.checkpoint_requirements(exam,checkpoint);
-- PostgreSQL executes same-kind triggers in name order. Re-read under a row
-- lock after rankup_snapshot_grade_submission has validated the transfer.
create function rankup_ranking_internal.sync_recognized_score() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  select n.score into strict new.score from public.rankup_grade_submissions n
    where n.id=new.recognized_from_id and n.exam_id=new.exam_id and n.status='certified' for share;
  return new;
end $$;
revoke all on function rankup_ranking_internal.sync_recognized_score() from public,anon,authenticated;
create trigger rankup_sync_recognized_score before insert on public.rankup_grade_submissions
  for each row when(new.recognized_from_id is not null)
  execute function rankup_ranking_internal.sync_recognized_score();
create index checkpoint_certified on public.rankup_grade_submissions(exam_id,enrollment_id) where status='certified';

-- Coalesce changes per student. The queue row and its source change commit
-- together. A concurrent upsert waits for the refresh's DELETE, then requeues.
create table rankup_ranking_internal.checkpoint_changes (
  checkpoint uuid references rankup_ranking_internal.checkpoints,
  scope text, area text, enrollment uuid,
  primary key(checkpoint,scope,area,enrollment)
);
alter table rankup_ranking_internal.checkpoint_changes enable row level security;
revoke all on rankup_ranking_internal.checkpoint_changes from public,anon,authenticated;

create function rankup_ranking_internal.queue_checkpoint_change()
returns trigger language plpgsql security definer set search_path=pg_catalog,rankup_ranking_internal,pg_temp as $$
declare entry uuid; exam_id uuid; target text;
begin
  if tg_table_name='rankup_grade_submissions' then
    entry:=new.enrollment_id;
    exam_id:=new.exam_id;
  elsif tg_table_name='scope_preferences' then
    entry:=new.enrollment;
    target:=new.scope;
  else
    entry:=new.id;
  end if;
  insert into checkpoint_changes
    select k.id,m.scope,m.area,entry from checkpoint_members m
    join checkpoints k on k.grade=m.grade and k.course=m.course
    where m.enrollment=entry and academic_today() between k.starts and k.ends
      and (target is not null or exists(select 1 from scope_preferences f where f.enrollment=entry and f.scope=m.scope and f.enabled))
      and (target is null or target=m.scope)
      and (exam_id is null or exists(select 1 from checkpoint_requirements r where r.checkpoint=k.id and r.exam=exam_id))
    order by k.id,m.scope,m.area
    on conflict(checkpoint,scope,area,enrollment) do update set enrollment=excluded.enrollment;
  return new;
end $$;
revoke all on function rankup_ranking_internal.queue_checkpoint_change() from public,anon,authenticated;
create trigger rankup_queue_certification after insert or update of status on public.rankup_grade_submissions
  for each row when(new.status='certified') execute function rankup_ranking_internal.queue_checkpoint_change();
create trigger rankup_queue_consent after insert or update on rankup_ranking_internal.scope_preferences
  for each row execute function rankup_ranking_internal.queue_checkpoint_change();
create trigger rankup_queue_transfer after update of status on public.rankup_enrollments
  for each row when(old.status='approved') execute function rankup_ranking_internal.queue_checkpoint_change();

create function rankup_ranking_internal.fill_scores(p_cut uuid,p_entries uuid[])
returns void language sql set search_path=pg_catalog,rankup_ranking_internal,pg_temp as $$
  with required as (
    select * from checkpoint_requirements where checkpoint=p_cut
  ), components as (
    select g.enrollment_id,r.subject,r.kind,count(*) amount,avg(g.score*100/r.maximum) grade,
      case r.kind when 'systematic' then 20 when 'partial' then 30 when 'final' then 50 end weight
    from required r join public.rankup_grade_submissions g on g.exam_id=r.exam and g.status='certified'
      and g.max_score=r.maximum and g.enrollment_id=any(p_entries)
    group by g.enrollment_id,r.subject,r.kind
  ), subjects as (
    select enrollment_id,subject,sum(amount) amount,sum(grade*weight)/sum(weight) grade
    from components group by enrollment_id,subject
  )
  insert into checkpoint_scores
    select p_cut,enrollment_id,round(avg(grade),2) from subjects group by enrollment_id
    having sum(amount)=(select count(*) from required)
  on conflict do nothing;
$$;

-- One immutable edition per change, shared by every reader in the same area.
create function rankup_ranking_internal.refresh_area(p_cut uuid,p_scope text,p_area text,p_correction boolean default false)
returns bigint language plpgsql set search_path=pg_catalog,rankup_ranking_internal,pg_temp as $$
declare
  k checkpoints; previous bigint; edition bigint; missing uuid[]; eligible boolean;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_cut::text||p_scope||p_area,1));
  select * into strict k from checkpoints where id=p_cut;
  select id into previous from checkpoint_publications
    where checkpoint=p_cut and scope=p_scope and area=p_area order by id desc limit 1;
  if p_correction and previous is null then return null; end if;
  if not p_correction and academic_today() not between k.starts and k.ends then return previous; end if;
  if not p_correction then
    delete from checkpoint_changes where checkpoint=p_cut and scope=p_scope and area=p_area;
    if not found and previous is not null then return previous; end if;
  end if;
  select array_agg(m.enrollment) into missing from checkpoint_members m
    join scope_preferences f using(enrollment,scope)
    where m.scope=p_scope and m.area=p_area and m.grade=k.grade and m.course=k.course
      and m.status='approved' and f.enabled
      and not exists(select 1 from checkpoint_scores s where s.checkpoint=p_cut and s.enrollment=m.enrollment);
  if missing is not null then perform fill_scores(p_cut,missing); end if;
  if p_correction then
    perform fill_scores(p_cut,array(select enrollment from checkpoint_results where publication=previous));
  end if;

  -- Do not insert a duplicate edition when nothing changed.
  if not p_correction and previous is not null and not exists(
    select 1 from (
      select m.enrollment,s.score,m.division from checkpoint_members m
      join scope_preferences f using(enrollment,scope)
      join checkpoint_scores s using(enrollment)
      where m.scope=p_scope and m.area=p_area and m.grade=k.grade and m.course=k.course
        and m.status='approved' and f.enabled and s.checkpoint=p_cut
    ) a full join (select enrollment,score,division from checkpoint_results where publication=previous) b
    using(enrollment,score,division) where a.enrollment is null or b.enrollment is null
  ) then return previous; end if;

  insert into checkpoint_publications(checkpoint,scope,area,visible,corrected)
    values(p_cut,p_scope,p_area,false,p_correction) returning id into edition;
  insert into checkpoint_results
  select edition,t.enrollment,t.score,rank() over(order by t.score desc),t.division from (
    select m.enrollment,s.score,m.division from checkpoint_members m
    join scope_preferences f using(enrollment,scope)
    join checkpoint_scores s using(enrollment)
    where not p_correction and m.scope=p_scope and m.area=p_area and m.grade=k.grade and m.course=k.course
      and m.status='approved' and f.enabled and s.checkpoint=p_cut
    union all
    select r.enrollment,s.score,r.division from checkpoint_results r join checkpoint_scores s using(enrollment)
      where p_correction and r.publication=previous and s.checkpoint=p_cut
  ) t;
  select count(*)>=3 and count(distinct division)>=case when p_scope in ('classroom','school') then 1 else 2 end
    into eligible from checkpoint_results where publication=edition;
  update checkpoint_publications set visible=eligible where id=edition;
  return edition;
end $$;

-- Drain closing-day events before commit, including the last batch of
-- certifications. Never replay a past checkpoint with a later roster.
create function rankup_ranking_internal.flush_closing_changes() returns trigger
language plpgsql security definer set search_path=pg_catalog,rankup_ranking_internal,pg_temp as $$
declare item record;
begin
  for item in
    select distinct d.checkpoint,d.scope,d.area from checkpoint_changes d
    join checkpoints k on k.id=d.checkpoint
    where d.enrollment=new.enrollment and k.ends=academic_today()
    order by d.checkpoint,d.scope,d.area
  loop
    perform pg_advisory_xact_lock_shared(hashtextextended(item.checkpoint::text,2));
    perform refresh_area(item.checkpoint,item.scope,item.area);
  end loop;
  return null;
end $$;
revoke all on function rankup_ranking_internal.flush_closing_changes() from public,anon,authenticated;
create index checkpoint_changes_entry on rankup_ranking_internal.checkpoint_changes(enrollment);
create constraint trigger checkpoint_closing_refresh after insert or update on rankup_ranking_internal.checkpoint_changes
  deferrable initially deferred for each row execute function rankup_ranking_internal.flush_closing_changes();

-- Deliver every active requirement to the owner's grade workspace, even before the privacy floor.
create function public.rankup_current_checkpoints(p_entry uuid)
returns jsonb language sql stable security definer set search_path=pg_catalog,rankup_ranking_internal,pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',k.id,'label',k.label,'mode',k.mode,
    'exam_ids',(select jsonb_agg(distinct r.exam) from checkpoint_requirements r where r.checkpoint=k.id),
    'official',true,'closed_at',k.created_at,'published_at',k.starts) order by k.mode desc),'[]')
  from checkpoints k join checkpoint_members m on m.grade=k.grade and m.course=k.course
  where m.enrollment=p_entry and m.student_id=auth.uid() and m.status='approved' and m.scope='classroom'
    and academic_today() between k.starts and k.ends
$$;

create function public.rankup_checkpoint_report(p_entry uuid,p_scope text,p_mode text,p_history uuid,p_page integer)
returns jsonb language plpgsql security definer set search_path=pg_catalog,rankup_ranking_internal,pg_temp as $$
declare
  member checkpoint_members; k checkpoints; pub checkpoint_publications; edition bigint;
  history jsonb; me jsonb; details jsonb; extras jsonb; output jsonb := '[]';
  enabled boolean; previous_position integer; my_position integer; my_score numeric; total bigint:=0;
begin
  select * into member from checkpoint_members where enrollment=p_entry and student_id=auth.uid() and scope=p_scope;
  if not found then
    if exists(select 1 from public.rankup_enrollments where id=p_entry and student_id=auth.uid() and status in ('approved','transferred')) then
      return jsonb_build_object('unlinked',true,'rows','[]'::jsonb,'history','[]'::jsonb);
    end if;
    raise insufficient_privilege;
  end if;
  if p_page is null or p_page not between 1 and 1000000 then raise invalid_parameter_value; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',q.id,'label',q.label,'starts',q.starts) order by q.starts desc),'[]')
    into history from checkpoints q where q.grade=member.grade and q.course=member.course and q.mode=p_mode
    and q.ends<academic_today() and exists(select 1 from checkpoint_publications h where h.checkpoint=q.id
      and h.scope=p_scope and h.area=member.area and h.visible);
  select * into k from checkpoints q where q.grade=member.grade and q.course=member.course and q.mode=p_mode
    and ((p_history is null and academic_today() between q.starts and q.ends and member.status='approved')
      or (q.id=p_history and q.ends<academic_today()));
  select f.enabled into enabled from scope_preferences f where f.enrollment=p_entry and f.scope=p_scope;
  if k.id is null then
    return jsonb_build_object('history',history,'rows',output,'enabled',coalesce(enabled,false));
  end if;
  perform pg_advisory_xact_lock_shared(hashtextextended(k.id::text,2));
  edition:=refresh_area(k.id,p_scope,member.area);
  select * into pub from checkpoint_publications where id=edition;
  if pub.visible and p_history is null then
    select count(*) into total from checkpoint_results where publication=pub.id;
    select r.position,r.score into my_position,my_score from checkpoint_results r
      where r.publication=pub.id and r.enrollment=p_entry;
    select coalesce(jsonb_agg(to_jsonb(t)-'enrollment' order by t.position,t.enrollment),'[]') into output from (
      select r.position,a.alias,r.score,r.enrollment from checkpoint_results r
      join public.rankup_enrollments e on e.id=r.enrollment
      join public.rankup_student_aliases a on a.student_id=e.student_id
      where r.publication=pub.id order by r.position,r.enrollment limit 10 offset (p_page-1)*10
    ) t;
  elsif pub.visible then
    -- A withdrawal removes the alias even from a historical edition. Reapply both
    -- privacy floors and avoid leaking the withdrawn position through gaps.
    with authorized as materialized (
      select r.enrollment,r.division,r.score,a.alias,rank() over(order by r.score desc) position
      from checkpoint_results r join scope_preferences f on f.enrollment=r.enrollment and f.scope=p_scope and f.enabled
      join public.rankup_enrollments e on e.id=r.enrollment join public.rankup_student_aliases a on a.student_id=e.student_id
      where r.publication=pub.id
    ), summary as (
      select count(*) n,max(position) filter(where enrollment=p_entry) pos,max(score) filter(where enrollment=p_entry) score
      from authorized having count(*)>=3 and count(distinct division)>=case when p_scope in ('classroom','school') then 1 else 2 end
    )
    select n,pos,score,(select jsonb_agg(t order by t.position,t.alias) from (
      select position,alias,score from authorized order by position,alias limit 10 offset (p_page-1)*10
    ) t) into total,my_position,my_score,output from summary;
    total:=coalesce(total,0);
    output:=coalesce(output,'[]');
  end if;
  if my_position is not null then
    select r.position into previous_position from checkpoint_results r where r.enrollment=p_entry and r.publication=(
      select h.id from checkpoint_publications h where h.checkpoint=k.id and h.scope=p_scope and h.area=member.area
      and h.visible and h.id<pub.id order by h.id desc limit 1);
  end if;
  select jsonb_agg(jsonb_build_object('name',v.name,'score',v.score,'max',v.maximum,'status',v.status) order by v.name),
    jsonb_build_object('required',count(*),'certified',count(v.score),'subjects',cardinality(k.subjects),
      'position',my_position,'score',my_score,'change',previous_position-my_position)
    into details,me from (
    select distinct r.exam,array_to_string(array_agg(r.subject order by r.subject),' / ')||' · '||x.exam_label name,
      r.maximum,case when g.status='certified' then g.score end score,coalesce(g.status,'missing') status
    from checkpoint_requirements r join public.rankup_exams x on x.id=r.exam
    left join public.rankup_current_grade_submissions g on g.enrollment_id=p_entry and g.exam_id=x.id and g.max_score=r.maximum
    where r.checkpoint=k.id group by r.exam,x.exam_label,r.maximum,g.status,g.score
  ) v;
  select coalesce(jsonb_agg(jsonb_build_object('name',x.subject_label||' · '||x.exam_label,
    'future',cp.sequence>active.sequence) order by cp.sequence,x.subject_label),'[]') into extras
  from public.rankup_grade_submissions g join public.rankup_exams x on x.id=g.exam_id
  join public.rankup_capture_periods cp on cp.id=x.capture_period_id
  join public.rankup_capture_periods active on active.id=k.period_id
  where g.enrollment_id=p_entry and g.status='certified' and not exists(
    select 1 from checkpoint_requirements r where r.checkpoint=k.id and r.exam=x.id);
  return jsonb_build_object('history',history,'enabled',coalesce(enabled,false),'rows',output,'total',total,
    'cut',jsonb_build_object('label',k.label,'starts',k.starts,'ends',k.ends,'minimum',k.minimum,
      'period',(select label from public.rankup_capture_periods where id=k.period_id),
      'final',k.definitive,'updated',pub.published_at,'corrected',pub.corrected),
    'me',me,'details',case when p_history is null then details else '[]'::jsonb end,
    'extras',case when p_history is null then extras else '[]'::jsonb end);
end $$;

-- Certified scores are only writable through an audited correction by an explicitly appointed officer.
create or replace function public.rankup_stamp_grade_decision() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if old.status='certified' and new.status='certified' and new.score<>old.score
    and (to_jsonb(new)-'score'-'recognized_from_transfer')=(to_jsonb(old)-'score'-'recognized_from_transfer') then
    if exists(select 1 from rankup_ranking_internal.grade_corrections a
      where a.original=coalesce(old.recognized_from_id,old.id) and a.author=auth.uid()
        and a.before_score=old.score and a.after_score=new.score and a.xmin::text=pg_current_xact_id()::text) then
      return new;
    end if;
  end if;
  if old.status <> 'pending' or new.status not in ('returned','certified') then raise check_violation; end if;
  new.reviewed_at:=statement_timestamp();
  new.reviewed_by:=auth.uid();
  return new;
end $$;

create function public.rankup_correct_certificate(p_original uuid,p_expected numeric,p_score numeric,p_reason text)
returns void language plpgsql security definer set search_path=pg_catalog,rankup_ranking_internal,pg_temp as $$
declare
  g public.rankup_grade_submissions; affected uuid[]; c uuid; h record;
begin
  if not exists(select 1 from correction_officers where officer=auth.uid()) then raise insufficient_privilege; end if;
  select * into strict g from public.rankup_grade_submissions where id=p_original and status='certified' and recognized_from_id is null for update;
  if exists(select 1 from public.rankup_enrollments where id=g.enrollment_id and student_id=auth.uid()) then raise insufficient_privilege; end if;
  if p_expected is distinct from g.score then raise serialization_failure; end if;
  if p_score is null or p_score=g.score or p_score not between 0 and g.max_score or p_score<>round(p_score,2) then raise check_violation; end if;
  insert into grade_corrections(original,before_score,after_score,reason,author)
    values(g.id,g.score,p_score,btrim(p_reason),auth.uid());
  with changed as (update public.rankup_grade_submissions set score=p_score where id=g.id or recognized_from_id=g.id returning enrollment_id)
    select array_agg(enrollment_id) into affected from changed;
  for c in select distinct checkpoint from checkpoint_requirements where exam=g.exam_id order by checkpoint loop
    perform pg_advisory_xact_lock(hashtextextended(c::text,2));
    delete from checkpoint_scores where checkpoint=c and enrollment=any(affected);
    for h in select distinct a.scope,a.area from checkpoint_publications a join checkpoint_results r on r.publication=a.id
        where a.checkpoint=c and r.enrollment=any(affected) loop
      perform refresh_area(c,h.scope,h.area,true);
    end loop;
  end loop;
end $$;

-- Optional service-side sweep. Interactive reads use the same path.
create function rankup_ranking_internal.publish_due_checkpoints() returns void
language plpgsql set search_path=pg_catalog,rankup_ranking_internal,pg_temp as $$
declare item record;
begin
  for item in select distinct k.id,m.scope,m.area from checkpoints k
    join checkpoint_members m on m.grade=k.grade and m.course=k.course
    join scope_preferences f on f.enrollment=m.enrollment and f.scope=m.scope
    where academic_today() between k.starts and k.ends and f.enabled and m.status='approved'
    order by k.id,m.scope,m.area loop
    perform pg_advisory_xact_lock_shared(hashtextextended(item.id::text,2));
    perform refresh_area(item.id,item.scope,item.area);
  end loop;
end $$;

do $$
declare t text;
begin
  foreach t in array array['checkpoints','checkpoint_requirements','scope_preferences','checkpoint_publications',
    'checkpoint_results','checkpoint_scores','grade_corrections','correction_officers'] loop
    execute format('alter table rankup_ranking_internal.%I enable row level security',t);
    execute format('revoke all on rankup_ranking_internal.%I from public,anon,authenticated',t);
  end loop;
end $$;
revoke all on rankup_ranking_internal.checkpoint_members from public,anon,authenticated;
revoke all on function rankup_ranking_internal.academic_today(),rankup_ranking_internal.fill_scores(uuid,uuid[]),
  rankup_ranking_internal.refresh_area(uuid,text,text,boolean),rankup_ranking_internal.publish_due_checkpoints()
  from public,anon,authenticated;
revoke all on function public.rankup_checkpoint_admin(text,jsonb),public.rankup_checkpoint_consent(uuid,text,boolean),
  public.rankup_checkpoint_report(uuid,text,text,uuid,integer),public.rankup_current_checkpoints(uuid),
  public.rankup_correct_certificate(uuid,numeric,numeric,text) from public,anon,authenticated;
grant execute on function public.rankup_checkpoint_admin(text,jsonb),public.rankup_checkpoint_consent(uuid,text,boolean),
  public.rankup_checkpoint_report(uuid,text,text,uuid,integer),public.rankup_current_checkpoints(uuid),
  public.rankup_correct_certificate(uuid,numeric,numeric,text) to authenticated;
commit;
