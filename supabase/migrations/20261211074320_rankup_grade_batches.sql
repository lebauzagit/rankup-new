-- Atomic capture and sending retain the caller's RLS permissions.
create function public.rankup_process_grade_batch(p_enrollment uuid, p_items jsonb, p_submit boolean)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  item jsonb; exam uuid; value numeric; active public.rankup_grade_submissions%rowtype;
  answer jsonb := '[]'::jsonb; snapshot jsonb;
begin
  if p_submit is null or p_items is null or jsonb_typeof(p_items) <> 'array'
    or jsonb_array_length(p_items) not between 1 and 100 then
    raise exception 'Invalid grade batch' using errcode='22023';
  end if;
  if not exists (select 1 from public.rankup_enrollments e
    where e.id=p_enrollment and e.student_id=auth.uid() and e.status='approved') then
    raise exception 'Own approved enrollment required' using errcode='42501';
  end if;
  if (select count(distinct (x->>'examId')::uuid) from jsonb_array_elements(p_items) x) <> jsonb_array_length(p_items) then
    raise exception 'Duplicate exam' using errcode='22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_enrollment::text, 98123));
  for item in select x from jsonb_array_elements(p_items) x loop
    if jsonb_typeof(item) <> 'object' or jsonb_typeof(item->'score') <> 'string'
      or (item->>'score') !~ '^[0-9]{1,6}([.][0-9]{1,2})?$'
      or (item->>'examId') is null
      or (select count(*) from jsonb_object_keys(item)) <> 2 then
      raise exception 'Invalid grade' using errcode='22023';
    end if;
    exam := (item->>'examId')::uuid;
    value := (item->>'score')::numeric;
    -- Idempotent retry after an uncertain response, without altering the submitted snapshot.
    select n.id,n.enrollment_id,n.exam_id,n.score,n.max_score,n.status,n.return_reason,n.recognized_from_transfer
      into active.id,active.enrollment_id,active.exam_id,active.score,active.max_score,active.status,active.return_reason,active.recognized_from_transfer
    from public.rankup_grade_submissions n
    where n.enrollment_id=p_enrollment and n.exam_id=exam and n.status in ('pending','certified');
    if found then
      if not p_submit or active.score <> value then
        raise exception 'Grade already submitted' using errcode='23505';
      end if;
    else
      perform public.rankup_save_grade_draft(p_enrollment,exam,value);
      if p_submit then
        insert into public.rankup_grade_submissions(enrollment_id,exam_id)
        values (p_enrollment,exam)
        returning id,enrollment_id,exam_id,score,max_score,status,return_reason,recognized_from_transfer
          into active.id,active.enrollment_id,active.exam_id,active.score,active.max_score,active.status,active.return_reason,active.recognized_from_transfer;
      end if;
    end if;
    snapshot := case when p_submit then jsonb_build_object(
      'id',active.id,'enrollment_id',active.enrollment_id,'exam_id',active.exam_id,
      'score',active.score,'max_score',active.max_score,'status',active.status,'return_reason',active.return_reason,
      'recognized_from_transfer',active.recognized_from_transfer
    ) else null end;
    answer := answer || jsonb_build_array(jsonb_build_object('exam_id',exam,'score',value,'submission',snapshot));
  end loop;
  return answer;
end;
$$;
revoke all on function public.rankup_process_grade_batch(uuid,jsonb,boolean) from public, anon, authenticated;
grant execute on function public.rankup_process_grade_batch(uuid,jsonb,boolean) to authenticated;

create function public.rankup_review_grade_batch(p_ids uuid[],p_status text,p_reason text default null)
returns uuid[] language plpgsql security invoker set search_path = '' as $$
declare resolved uuid[];
begin
  if p_ids is null or cardinality(p_ids) not between 1 and 100
    or (select count(distinct x) from unnest(p_ids) x) <> cardinality(p_ids)
    or p_status is null or p_status not in ('certified','returned')
    or (p_status='returned' and (p_reason is null or length(btrim(p_reason)) not between 1 and 240))
    or (p_status='certified' and p_reason is not null) then
    raise exception 'Invalid grade decision batch' using errcode='22023';
  end if;
  -- Explicit ordering avoids deadlocks between overlapping review selections.
  perform n.id from public.rankup_grade_submissions n
    where n.id=any(p_ids) and n.status='pending' order by n.id for update;
  with changed as (
    update public.rankup_grade_submissions set status=p_status,
      return_reason=case when p_status='returned' then btrim(p_reason) else null end
    where id=any(p_ids) and status='pending' returning id
  ) select array_agg(id order by id) into resolved from changed;
  if coalesce(cardinality(resolved),0) <> cardinality(p_ids) then
    raise exception 'Selection changed or outside assigned classrooms' using errcode='40001';
  end if;
  return resolved;
end;
$$;
revoke all on function public.rankup_review_grade_batch(uuid[],text,text) from public, anon, authenticated;
grant execute on function public.rankup_review_grade_batch(uuid[],text,text) to authenticated;
