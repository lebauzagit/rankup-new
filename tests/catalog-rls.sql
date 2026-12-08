-- Run in an isolated database, or in development between BEGIN and ROLLBACK.
-- Uses the real authenticated role and asserts authorization and data changes.
insert into auth.users(id) values
  ('3bd246c4-a580-4110-af44-cb994bdc0051'), ('3bd246c4-a580-4110-af44-cb994bdc0052');
insert into rankup_ranking_internal.catalog_admins
  values ('3bd246c4-a580-4110-af44-cb994bdc0051');
insert into rankup_ranking_internal.plans values
  ('9.º','catalog-qa-existing',array['Historia'],array[date '2027-02-01']);
insert into public.rankup_ranking_boards(school_label,grade_label,period_key,published,is_demo)
  values ('QA existente','9.º','catalog-qa-existing',true,true);

set local role anon;
do $test$ begin
  begin
    perform public.rankup_catalog_allowed();
    raise exception 'anon could access catalog';
  exception when insufficient_privilege then null; end;
end $test$;
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub','3bd246c4-a580-4110-af44-cb994bdc0052',true);
select set_config('request.jwt.claims','{"sub":"3bd246c4-a580-4110-af44-cb994bdc0052","role":"authenticated"}',true);
do $test$ begin
  if public.rankup_catalog_allowed() then raise exception 'non-admin was allowed'; end if;
  begin
    perform public.rankup_catalog_manage('list');
    raise exception 'non-admin listed drafts';
  exception when insufficient_privilege then null; end;
  begin
    insert into rankup_ranking_internal.catalog_admins values ('3bd246c4-a580-4110-af44-cb994bdc0052');
    raise exception 'non-admin self-assigned';
  exception when insufficient_privilege then null; end;
end $test$;

select set_config('request.jwt.claim.sub','3bd246c4-a580-4110-af44-cb994bdc0051',true);
select set_config('request.jwt.claims','{"sub":"3bd246c4-a580-4110-af44-cb994bdc0051","role":"authenticated"}',true);
do $test$
declare
  incomplete constant jsonb := '{"months":["2027-02","2027-04"],"subjects":[{"label":"Historia","systematics":[1,0],"partials":1,"final":true}]}';
  correct constant jsonb := '{"months":["2027-02","2027-04"],"subjects":[{"label":"Historia","systematics":[1,1],"partials":1,"final":true},{"label":"Matemáticas","systematics":[1,1],"partials":1,"final":true}]}';
  duplicate_month constant jsonb := '{"months":["2027-02","2027-02"],"subjects":[{"label":"Historia","systematics":[1,1],"partials":1,"final":true}]}';
  result jsonb;
begin
  if not public.rankup_catalog_allowed() then raise exception 'admin was denied'; end if;
  begin
    perform public.rankup_catalog_manage('save','9','catalog-qa-existing',correct,0);
    raise exception 'existing catalog was editable';
  exception when unique_violation then null; end;
  begin
    perform public.rankup_catalog_manage('save','9','catalog-qa-invalid',duplicate_month,0);
    raise exception 'duplicate month was accepted';
  exception when invalid_parameter_value then null; end;
  begin
    perform public.rankup_catalog_manage('save','9no','catalog-qa-noncanonical',correct,0);
    raise exception 'noncanonical grade was accepted';
  exception when invalid_parameter_value then null; end;
  perform public.rankup_catalog_manage('save','9','catalog-qa-extra',
    jsonb_set(correct,'{subjects,0,systematics,0}','2'),0);
  begin
    perform public.rankup_catalog_manage('activate','9','catalog-qa-extra',null,1);
    raise exception 'A plan with two systematics activated';
  exception when check_violation then null; end;
  result := public.rankup_catalog_manage('save','9','catalog-qa-new',incomplete,0);
  if (result->>'revision')::int <> 1 or result->>'activated_at' is not null then raise exception 'save did not return draft'; end if;
  begin
    perform public.rankup_catalog_manage('activate','9','catalog-qa-new',null,1);
    raise exception 'incomplete plan activated';
  exception when check_violation then null; end;
  result := public.rankup_catalog_manage('save','9','catalog-qa-new',correct,1);
  if (result->>'revision')::int <> 2 then raise exception 'update lost track of revision'; end if;
  begin
    perform public.rankup_catalog_manage('activate','9','catalog-qa-new',null,1);
    raise exception 'stale plan activated';
  exception when serialization_failure then null; end;
  result := public.rankup_catalog_manage('activate','9','catalog-qa-new',null,2);
  if result->>'activated_at' is null then raise exception 'complete plan did not activate'; end if;
  begin
    perform public.rankup_catalog_manage('save','9','catalog-qa-new',correct,2);
    raise exception 'active plan remained editable';
  exception when unique_violation then null; end;
  if not exists (select 1 from jsonb_array_elements(public.rankup_catalog_manage('list')) as p
    where p->>'period_key'='catalog-qa-new' and p->>'activated_at' is not null) then
    raise exception 'active plan missing from editor';
  end if;
end $test$;

reset role;
do $test$ begin
  if not exists (select 1 from rankup_ranking_internal.plans where period_key='catalog-qa-new'
      and systematic_minimum=1 and academic_months=array[date '2027-02-01',date '2027-04-01'])
    or (select count(*) from public.rankup_exams where period_key='catalog-qa-new' and ranking_kind='systematic' and max_score=20) <> 4
    or (select count(*) from public.rankup_exams where period_key='catalog-qa-new' and ranking_kind='partial' and max_score=100) <> 2
    or (select count(*) from public.rankup_exams where period_key='catalog-qa-new' and ranking_kind='final' and max_score=100) <> 2
    or not exists (select 1 from rankup_ranking_internal.plans where period_key='catalog-qa-existing' and systematic_minimum=2)
    or exists (select 1 from public.rankup_exams where period_key in ('catalog-qa-invalid','catalog-qa-extra'))
    or exists (select 1 from public.rankup_ranking_boards where period_key='catalog-qa-new')
    or not exists (select 1 from public.rankup_ranking_boards where period_key='catalog-qa-existing' and published) then
    raise exception 'Expected exam scales, plan, or preserved ranking missing';
  end if;
end $test$;
