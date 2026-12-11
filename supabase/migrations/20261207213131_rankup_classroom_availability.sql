-- Keep archived classrooms and all dependent academic records intact.
alter table public.rankup_classrooms
  add column disabled boolean not null default false,
  add constraint rankup_disabled_classroom_closed check (not disabled or not accepting_requests);

create function rankup_ranking_internal.classroom_availability(
  p_action text, p_classroom uuid, p_disabled boolean
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  catalog jsonb;
begin
  if not rankup_ranking_internal.catalog_allowed() then
    raise exception 'Catalog administrator required' using errcode = '42501';
  end if;

  if p_action = 'list' then
    catalog := rankup_ranking_internal.list_classrooms_with_reviewers();
    return jsonb_set(catalog, '{classrooms}', coalesce((
      select jsonb_agg(rows.room || jsonb_build_object(
        'disabled', c.disabled, 'accepting_requests', c.accepting_requests
      ) order by rows.ordinality)
      from jsonb_array_elements(catalog->'classrooms') with ordinality as rows(room, ordinality)
      join public.rankup_classrooms c on c.id = (rows.room->>'id')::uuid
    ), '[]'::jsonb));
  end if;

  if p_action is distinct from 'availability' or p_classroom is null or p_disabled is null then
    raise exception 'Invalid classroom availability operation' using errcode = '22023';
  end if;

  update public.rankup_classrooms c
    set disabled = p_disabled,
        accepting_requests = case when p_disabled then false else c.accepting_requests end
    from rankup_ranking_internal.managed_classrooms m
    where m.classroom_id = c.id and c.id = p_classroom;
  if not found then
    raise exception 'Managed classroom not found' using errcode = 'P0002';
  end if;
  return jsonb_build_object('id', p_classroom);
end;
$$;

revoke all on function rankup_ranking_internal.classroom_availability(text,uuid,boolean) from public, anon, authenticated;
grant execute on function rankup_ranking_internal.classroom_availability(text,uuid,boolean) to authenticated;

create or replace function public.rankup_manage_classrooms(
  p_action text, p_grade text default null, p_period text default null, p_school text default null,
  p_label text default null, p_classroom uuid default null, p_reviewer_email text default null, p_open boolean default null
) returns jsonb language sql security invoker set search_path = '' as $$
  select case when p_action in ('list', 'availability')
    then rankup_ranking_internal.classroom_availability(p_action,p_classroom,p_open)
    else rankup_ranking_internal.manage_classrooms(p_action,p_grade,p_period,p_school,p_label,p_classroom,p_reviewer_email,p_open)
  end;
$$;
