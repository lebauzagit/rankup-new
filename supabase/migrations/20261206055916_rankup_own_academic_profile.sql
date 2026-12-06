-- Return only the caller's own enrollment or classroom assignments.
create function rankup_ranking_internal.own_academic_profile()
returns jsonb language sql stable security definer set search_path = '' as $$
  with caller as (
    select u.id
    from auth.users u
    where u.id = (select auth.uid()) and not u.is_anonymous and u.deleted_at is null
  ),
  contexts as (
    select c.id, c.school_name, c.grade_label, c.classroom_label, c.period_key,
      e.status, 'student'::text as context_role
    from caller
    join public.rankup_enrollments e on e.student_id = caller.id
    join public.rankup_classrooms c on c.id = e.classroom_id
    where e.status in ('pending', 'approved')
    union all
    select c.id, c.school_name, c.grade_label, c.classroom_label, c.period_key,
      null::text, 'reviewer'::text
    from caller
    join public.rankup_classroom_reviewers r on r.reviewer_id = caller.id
    join public.rankup_classrooms c on c.id = r.classroom_id
  ),
  visible as (
    select * from contexts order by period_key desc, school_name, grade_label, classroom_label, id limit 101
  ),
  page as (
    select * from visible order by period_key desc, school_name, grade_label, classroom_label, id limit 100
  )
  select jsonb_build_object(
    'hasMore', (select count(*) > 100 from visible),
    'items', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'classroomId', p.id, 'role', p.context_role, 'status', p.status,
          'school', coalesce(s.name, p.school_name), 'grade', p.grade_label,
          'classroom', p.classroom_label, 'period', p.period_key,
          'province', m.region_name, 'municipality', m.name,
          'supervisors', coalesce((
            select jsonb_agg(jsonb_build_object('name', profile.name) order by profile.name nulls last, u.id)
            from public.rankup_classroom_reviewers r
            join auth.users u on u.id = r.reviewer_id
            left join lateral (
              select btrim(v.name) as name from (
                values (1, u.raw_user_meta_data->>'display_name'), (2, u.raw_user_meta_data->>'full_name'),
                       (3, u.raw_user_meta_data->>'name')
              ) as v(priority, name)
              where length(btrim(v.name)) between 2 and 120
                and v.name !~ '[@[:cntrl:]]'
              order by v.priority limit 1
            ) profile on true
            where p.context_role = 'student' and p.status = 'approved' and r.classroom_id = p.id
              and u.email_confirmed_at is not null and not u.is_anonymous and u.deleted_at is null
              and (u.banned_until is null or u.banned_until <= now())
          ), '[]'::jsonb)
        ) order by p.period_key desc, p.school_name, p.grade_label, p.classroom_label, p.id
      )
      from page p
      left join rankup_ranking_internal.classroom_schools cs on cs.classroom_id = p.id
      left join rankup_ranking_internal.schools s on s.id = cs.school_id
      left join rankup_ranking_internal.municipalities m on m.id = s.municipality_id
    ), '[]'::jsonb)
  );
$$;

create function public.rankup_own_academic_profile()
returns jsonb language sql stable security invoker set search_path = '' as $$
  select rankup_ranking_internal.own_academic_profile();
$$;

revoke all on function rankup_ranking_internal.own_academic_profile(),
  public.rankup_own_academic_profile() from public, anon, authenticated;
grant execute on function rankup_ranking_internal.own_academic_profile(),
  public.rankup_own_academic_profile() to authenticated;
