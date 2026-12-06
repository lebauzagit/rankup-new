-- Manage only classrooms created from plans activated in the catalog editor.
create table rankup_ranking_internal.managed_classrooms (
  classroom_id uuid primary key references public.rankup_classrooms(id) on delete restrict,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table rankup_ranking_internal.managed_classrooms enable row level security;
revoke all on rankup_ranking_internal.managed_classrooms from public, anon, authenticated;

create function rankup_ranking_internal.active_room_reviewers(p_classroom uuid)
returns integer language sql stable set search_path = '' as $$
  select count(*)::integer
  from public.rankup_classroom_reviewers r join auth.users u on u.id = r.reviewer_id
  where r.classroom_id = p_classroom and u.email_confirmed_at is not null
    and not u.is_anonymous and u.deleted_at is null and (u.banned_until is null or u.banned_until <= now());
$$;

create function rankup_ranking_internal.manage_classrooms(
  p_action text, p_grade text, p_period text, p_school text, p_label text,
  p_classroom uuid, p_reviewer_email text, p_open boolean
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  new_id uuid;
  actor uuid := auth.uid();
  reviewer uuid;
begin
  if not rankup_ranking_internal.catalog_allowed() then
    raise exception 'Catalog administrator required' using errcode = '42501';
  end if;

  if p_action = 'list' then
    return jsonb_build_object(
      'plans', coalesce((select jsonb_agg(to_jsonb(p) order by p.period_key desc,p.grade_label)
        from (select grade_label,period_key from rankup_ranking_internal.catalog_drafts
          where activated_at is not null order by period_key desc,grade_label limit 100) p), '[]'::jsonb),
      'classrooms', coalesce((select jsonb_agg(to_jsonb(v) order by v.period_key desc,v.school_name,v.classroom_label,v.id)
        from (select c.id,c.school_name,c.grade_label,c.classroom_label,c.period_key,c.accepting_requests,
          rankup_ranking_internal.active_room_reviewers(c.id) as reviewer_count
          from rankup_ranking_internal.managed_classrooms m join public.rankup_classrooms c on c.id=m.classroom_id
          order by m.created_at desc,c.id limit 100) v), '[]'::jsonb));
  end if;

  if p_action = 'create' then
    if p_grade is null or length(p_grade) not between 1 and 60 or p_grade <> btrim(p_grade)
      or p_period is null or p_period !~ '^[a-z0-9][a-z0-9_-]{0,39}$'
      or p_school is null or length(p_school) not between 1 and 160 or p_school <> btrim(p_school)
      or p_label is null or length(p_label) not between 1 and 60 or p_label <> btrim(p_label)
      or concat(p_grade,p_school,p_label) ~ '[[:cntrl:]]' then
      raise exception 'Invalid classroom data' using errcode = '22023';
    end if;
    perform pg_advisory_xact_lock(hashtext(p_grade),hashtext(p_period));
    if not exists (select 1 from rankup_ranking_internal.catalog_drafts d
      join rankup_ranking_internal.plans p using (grade_label,period_key)
      where d.grade_label=p_grade and d.period_key=p_period and d.activated_at is not null) then
      raise exception 'Activated catalog plan required' using errcode = '23514';
    end if;
    if exists (select 1 from public.rankup_classrooms c where c.grade_label=p_grade and c.period_key=p_period
      and lower(c.school_name)=lower(p_school) and lower(c.classroom_label)=lower(p_label)) then
      raise exception 'Classroom already exists' using errcode = '23505';
    end if;
    insert into public.rankup_classrooms(school_name,grade_label,classroom_label,period_key,accepting_requests)
      values(p_school,p_grade,p_label,p_period,false) returning id into new_id;
    insert into rankup_ranking_internal.managed_classrooms(classroom_id,created_by) values(new_id,actor);
    return jsonb_build_object('id',new_id);
  end if;

  if p_action is null or p_action not in ('assign','admissions') or p_classroom is null then
    raise exception 'Invalid action' using errcode = '22023';
  end if;
  perform 1 from public.rankup_classrooms c join rankup_ranking_internal.managed_classrooms m on m.classroom_id=c.id
    where c.id=p_classroom for update of c;
  if not found then raise exception 'Managed classroom not found' using errcode = 'P0002'; end if;

  if p_action = 'assign' then
    if p_reviewer_email is null or length(p_reviewer_email) not between 3 and 254
      or p_reviewer_email <> btrim(p_reviewer_email) or p_reviewer_email !~ '^[^[:space:]@]+@[^[:space:]@]+$' then
      raise exception 'Invalid reviewer email' using errcode = '22023';
    end if;
    select (array_agg(u.id))[1] into reviewer
    from auth.users u where lower(u.email)=lower(p_reviewer_email) and u.email_confirmed_at is not null
      and not u.is_anonymous and u.deleted_at is null and (u.banned_until is null or u.banned_until <= now())
    having count(*)=1;
    if reviewer is null or reviewer=actor then
      raise exception 'Reviewer account unavailable' using errcode = 'P0002';
    end if;
    insert into public.rankup_classroom_reviewers(reviewer_id,classroom_id) values(reviewer,p_classroom)
      on conflict (reviewer_id,classroom_id) do nothing;
  else
    if p_open is null then raise exception 'Missing admissions state' using errcode = '22023'; end if;
    if p_open and rankup_ranking_internal.active_room_reviewers(p_classroom)=0 then
      raise exception 'Assign an active reviewer before opening admissions' using errcode = '23514';
    end if;
    update public.rankup_classrooms set accepting_requests=p_open where id=p_classroom;
  end if;
  return jsonb_build_object('id',p_classroom);
end;
$$;

create function public.rankup_manage_classrooms(
  p_action text, p_grade text default null, p_period text default null, p_school text default null,
  p_label text default null, p_classroom uuid default null, p_reviewer_email text default null, p_open boolean default null
) returns jsonb language sql security invoker set search_path = '' as $$
  select rankup_ranking_internal.manage_classrooms(p_action,p_grade,p_period,p_school,p_label,p_classroom,p_reviewer_email,p_open);
$$;
revoke all on function rankup_ranking_internal.active_room_reviewers(uuid),
  rankup_ranking_internal.manage_classrooms(text,text,text,text,text,uuid,text,boolean),
  public.rankup_manage_classrooms(text,text,text,text,text,uuid,text,boolean) from public, anon, authenticated;
grant execute on function rankup_ranking_internal.manage_classrooms(text,text,text,text,text,uuid,text,boolean),
  public.rankup_manage_classrooms(text,text,text,text,text,uuid,text,boolean) to authenticated;
