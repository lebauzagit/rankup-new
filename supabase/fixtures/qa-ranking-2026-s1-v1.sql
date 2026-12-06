-- RankUp: one-time development fixture. See docs/ranking-demo-data.md.
-- New records only. Run manually against the verified RankUp development project.
begin;
select pg_advisory_xact_lock(hashtext('qa-ranking-2026-s1-v1'));
do $seed$
declare
  p constant text := 'qa-ranking-2026-s1-v1';
  g constant text := '9.º';
  schools constant text[] := array['[DEMO] Escuela Mirador del Alba','[DEMO] Escuela Sendero de la Brisa'];
  subjects constant text[] := array['Matemáticas','Español','Historia'];
  months constant date[] := array[date '2026-02-01', date '2026-03-01', date '2026-04-01', date '2026-05-01'];
  raw_levels constant int[] := array[100,92,92,85,73,78,82,88,0,96,87,81,76,69,0,71];
  reviewer constant uuid := '7cb1447d-fa2b-4d5d-9c4f-1f54fe8316dd';
  n int; school int; group_num int; subject_num int; group_label text;
  classroom uuid; board uuid; student uuid; enrollment uuid; exam uuid; submission uuid;
  x record; result text; raw numeric; score numeric;
  expected jsonb; actual jsonb;
begin
  if not exists (select 1 from auth.users where id = reviewer and email = 'rankup-demo-revisor@example.com') or
     not exists (select 1 from public.rankup_ranking_boards where is_demo and period_key = 'ranking-demo-2026') then
    raise exception 'Missing RankUp development fixture anchors; refusing to load';
  end if;
  if exists (select 1 from public.rankup_classrooms where period_key=p)
    or exists (select 1 from public.rankup_exams where period_key=p)
    or exists (select 1 from public.rankup_ranking_boards where period_key=p)
    or exists (select 1 from rankup_ranking_internal.plans where period_key=p) then
    raise exception 'Fixture period already exists; no records changed';
  end if;

  insert into rankup_ranking_internal.plans(grade_label,period_key,subjects,academic_months)
  values(g,p,subjects,months);
  for subject_num in 1..3 loop
    for x in
      select 'systematic' kind, j seq, months[(j+1)/2] as month_start, 'Sistemática ' || j label, 20 maximum
      from generate_series(1,8) j
      union all
      select 'partial', j, null::date, 'Control parcial ' || j, 100
      from generate_series(1,case when subject_num=2 then 1 else 2 end) j
      union all select 'final',1,null::date,'Prueba final',100
    loop
      insert into public.rankup_exams(id,grade_label,period_key,subject_label,exam_label,max_score,ranking_kind,ranking_month)
      values(md5(p||':exam:'||subject_num||':'||x.kind||':'||x.seq)::uuid,g,p,subjects[subject_num],x.label,x.maximum,x.kind,x.month_start);
    end loop;
  end loop;

  for school in 1..2 loop
    board := md5(p||':board:'||school)::uuid;
    insert into public.rankup_ranking_boards(id,school_label,grade_label,period_key,is_demo,published,minimum_participants)
    values(board,schools[school],g,p,true,false,3);
    for group_num in 1..2 loop
      classroom := md5(p||':class:'||school||':'||group_num)::uuid;
      group_label := case when group_num=1 then 'A' else 'B' end;
      insert into public.rankup_classrooms(id,school_name,grade_label,classroom_label,period_key,accepting_requests)
      values(classroom,schools[school],g,group_label,p,true);
      insert into rankup_ranking_internal.board_classrooms(classroom_id,board_id) values(classroom,board);
      insert into public.rankup_classroom_reviewers(reviewer_id,classroom_id) values(reviewer,classroom);
    end loop;
  end loop;

  for n in 1..16 loop
    school := case when n<=9 then 1 else 2 end;
    classroom := md5(p||':class:'||school||':'||(1+n%2))::uuid;
    student := md5(p||':student:'||n)::uuid;
    enrollment := md5(p||':enrollment:'||n)::uuid;

    -- Inert FK anchors: no email, password, phone or provider identity.
    -- Use the existing demo logins to interact with this fixture.
    insert into auth.users(id,aud,role,raw_app_meta_data,created_at,updated_at)
    values(student,'authenticated','authenticated',jsonb_build_object('rankup_fixture',p),now(),now());
    insert into public.rankup_enrollments(id,student_id,classroom_id,period_key,requested_at)
    values(enrollment,student,classroom,p,timestamptz '2026-02-02 13:00:00+00' + n*interval '1 minute');
    if n=9 then continue; end if;
    perform set_config('request.jwt.claim.sub',reviewer::text,true);
    update public.rankup_enrollments set status=case when n=15 then 'rejected' else 'approved' end where id=enrollment;
    if n=15 then continue; end if;
    insert into public.rankup_ranking_preferences(enrollment_id,opted_in) values(enrollment,n<>8);
    for subject_num in 1..3 loop
      for x in
        select 'systematic' kind,j seq from generate_series(1,8) j
        union all select 'partial',j from generate_series(1,case when subject_num=2 then 1 else 2 end) j
        union all select 'final',1
      loop
        exam := md5(p||':exam:'||subject_num||':'||x.kind||':'||x.seq)::uuid;
        result := 'certified';
        if subject_num=3 and x.kind='final' then
          if n=14 then continue; end if;
          if n=6 then result := 'pending'; end if;
          if n=7 then result := 'returned'; end if;
          if n=16 then result := 'draft'; end if;
        end if;
        raw := raw_levels[n]+(subject_num-2)*3+((case when n=3 then 2 else n end +subject_num*3+x.seq*7)%11)-5;
        score := case
          when n=1 and x.kind='systematic' then 20
          when n=1 then 100
          when n=13 and subject_num=3 and x.kind='systematic' and x.seq=1 then 0
          when x.kind='systematic' then least(20,greatest(0,raw/5))
          else least(100,greatest(0,raw)) end;
        insert into public.rankup_grade_drafts(enrollment_id,exam_id,score) values(enrollment,exam,score);
        if result='draft' then continue; end if;
        submission := md5(p||':submission:'||n||':'||exam)::uuid;
        perform set_config('request.jwt.claim.sub',student::text,true);
        insert into public.rankup_grade_submissions(id,enrollment_id,exam_id,submitted_at)
        values(submission,enrollment,exam,timestamptz '2026-05-29 13:00:00+00' + n*interval '1 minute');
        if result='pending' then continue; end if;
        perform set_config('request.jwt.claim.sub',reviewer::text,true);
        update public.rankup_grade_submissions
        set status=result, return_reason=case when result='returned' then 'Caso ficticio: confirma la nota final del acta.' end
        where id=submission;
      end loop;
    end loop;
  end loop;

  update public.rankup_ranking_boards set published=true where period_key=p;
  perform set_config('request.jwt.claim.sub',reviewer::text,true);
  for school in 1..2 loop
    expected := case when school=1 then '[[1,100],[2,91.38],[2,91.38],[4,85.92],[5,74.28]]'::jsonb
      else '[[1,95.23],[2,87.13],[3,79.56],[4,74.7]]'::jsonb end;
    select jsonb_agg(jsonb_build_array("position",s.score) order by "position",s.alias) into actual
    from public.rankup_school_standings(md5(p||':board:'||school)::uuid) s;
    if actual is distinct from expected then
      raise exception 'Unexpected standings for school %: % (expected %)', school, actual, expected;
    end if;
    -- Verify the exact eligible aliases as well, not just counts or scores.
    select jsonb_agg(q.alias order by q.alias) into expected
    from public.rankup_ranking_preferences q
    where q.enrollment_id in (
      select md5(p||':enrollment:'||i)::uuid
      from generate_series(case when school=1 then 1 else 10 end,case when school=1 then 5 else 13 end) i
    );
    select jsonb_agg(s.alias order by s.alias) into actual
    from public.rankup_school_standings(md5(p||':board:'||school)::uuid) s;
    if actual is distinct from expected then
      raise exception 'Unexpected participants for school %', school;
    end if;
  end loop;
end
$seed$;
commit;
