-- The catalog administrator may read only reviewer names and managed
-- assignments from the canonical school selected for this request.
create function rankup_ranking_internal.reviewer_directory(p_school uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not rankup_ranking_internal.catalog_allowed() then
    raise exception 'Catalog administrator required' using errcode = '42501';
  end if;
  if not exists(select 1 from rankup_ranking_internal.schools where id=p_school) then
    raise exception 'School not found' using errcode = 'P0002';
  end if;

  return coalesce((
    select jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'classrooms', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id, 'label', c.classroom_label, 'grade', c.grade_label, 'period', c.period_key
      ) order by c.period_key desc, c.grade_label, c.classroom_label, c.id)
      from public.rankup_classroom_reviewers a
      join rankup_ranking_internal.classroom_schools s on s.classroom_id=a.classroom_id and s.school_id=p_school
      join rankup_ranking_internal.managed_classrooms m on m.classroom_id=a.classroom_id
      join public.rankup_classrooms c on c.id=a.classroom_id
      where a.reviewer_id=r.id
    ), '[]'::jsonb)) order by r.name nulls last, r.id)
    from (
      select v.id, v.name
      from rankup_ranking_internal.school_reviewer_candidates(p_school, null) v
      order by v.name nulls last, v.id limit 101
    ) r
  ), '[]'::jsonb);
end;
$$;

create function public.rankup_reviewer_directory(p_school uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select rankup_ranking_internal.reviewer_directory(p_school);
$$;

revoke all on function rankup_ranking_internal.reviewer_directory(uuid), public.rankup_reviewer_directory(uuid)
  from public, anon, authenticated;
grant execute on function rankup_ranking_internal.reviewer_directory(uuid), public.rankup_reviewer_directory(uuid)
  to authenticated;
