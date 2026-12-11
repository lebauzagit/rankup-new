
do $verify$
declare
  months constant jsonb := '["2077-09","2077-10","2077-11","2077-12","2078-01","2078-02","2078-03","2078-04","2078-05","2078-06"]';
  plan jsonb;
begin
  if rankup_ranking_internal.academic_course_months('curso-2077-2078') is distinct from months
    or rankup_ranking_internal.academic_course_months('curso-2077-2079') is not null then
    raise exception 'Invalid academic course mapping';
  end if;
  plan := jsonb_build_object('months',months);
  begin
    insert into rankup_ranking_internal.catalog_drafts(grade_label,period_key,plan) values ('6','curso-2077-2078',plan);
    raise exception 'grade 6 accepted';
  exception when invalid_parameter_value then null; end;
  begin
    insert into rankup_ranking_internal.catalog_drafts(grade_label,period_key,plan) values ('7','qa-legacy-period-b7',plan);
    raise exception 'custom period accepted';
  exception when check_violation then null; end;
  begin
    insert into rankup_ranking_internal.catalog_drafts(grade_label,period_key,plan) values ('7','curso-2077-2078',jsonb_build_object('months',months - 0));
    raise exception 'missing September accepted';
  exception when check_violation then null; end;
  insert into rankup_ranking_internal.catalog_drafts(grade_label,period_key,plan) values ('7','curso-2077-2078',plan);
  begin
    insert into rankup_ranking_internal.catalog_drafts(grade_label,period_key,plan) values ('7','curso-2077-2078',jsonb_build_object('months',months - 0))
      on conflict (grade_label,period_key) do update set plan=excluded.plan;
    raise exception 'monthly edit accepted';
  exception when check_violation then null; end;
  insert into rankup_ranking_internal.catalog_drafts as draft(grade_label,period_key,plan) values ('6','qa-legacy-period-b7','{}')
      on conflict (grade_label,period_key) do update set revision=draft.revision+1;
  if not exists (select 1 from rankup_ranking_internal.catalog_drafts where grade_label='6' and period_key='qa-legacy-period-b7' and revision=2)
    then raise exception 'existing legacy draft was blocked'; end if;
end;
$verify$;


insert into auth.users(id) values ('cfbfc5df-c620-4fc0-9899-e4be3d9f39b7');
insert into rankup_ranking_internal.catalog_admins(user_id) values ('cfbfc5df-c620-4fc0-9899-e4be3d9f39b7');
set local role authenticated;
select set_config('request.jwt.claim.sub','cfbfc5df-c620-4fc0-9899-e4be3d9f39b7',true);
select set_config('request.jwt.claims','{"sub":"cfbfc5df-c620-4fc0-9899-e4be3d9f39b7","role":"authenticated"}',true);
do $test$
declare
  plan constant jsonb := '{"months":["2077-09","2077-10","2077-11","2077-12","2078-01","2078-02","2078-03","2078-04","2078-05","2078-06"],"subjects":[{"label":"Historia","systematics":[1,1,1,1,1,1,1,1,1,1],"partials":2,"final":true}]}';
  result jsonb;
begin
  result := public.rankup_catalog_manage('save','11','curso-2077-2078',plan,0);
  if (result->>'revision')::int is distinct from 1 then raise exception 'Annual save failed'; end if;
  begin
    perform public.rankup_catalog_manage('save','11','curso-2077-2078',plan,0);
    raise exception 'Duplicate draft accepted';
  exception when serialization_failure then null; end;
  result := public.rankup_catalog_manage('activate','11','curso-2077-2078',null,1);
  if result->>'activated_at' is null then raise exception 'Annual activation failed'; end if;
end
$test$;
reset role;
do $test$
begin
  if (select count(*) from public.rankup_exams where grade_label='11' and period_key='curso-2077-2078') <> 13
  then raise exception 'Expected 13 annual assessments'; end if;
end
$test$;
