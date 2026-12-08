insert into auth.users(id) values ('a5deefe3-260e-4256-8d48-90c68906bc2d'),('a5deefe3-260e-4256-8d48-90c68906bc2e');
insert into rankup_ranking_internal.catalog_admins(user_id) values ('a5deefe3-260e-4256-8d48-90c68906bc2d');

set local role authenticated;
select set_config('request.jwt.claim.sub','a5deefe3-260e-4256-8d48-90c68906bc2e',true);
select set_config('request.jwt.claims','{"sub":"a5deefe3-260e-4256-8d48-90c68906bc2e","role":"authenticated"}',true);
do $test$ begin
  begin
    perform public.rankup_manage_subject_catalog('list');
    raise exception 'non-admin could read catalog';
  exception when insufficient_privilege then null; end;
end $test$;

select set_config('request.jwt.claim.sub','a5deefe3-260e-4256-8d48-90c68906bc2d',true);
select set_config('request.jwt.claims','{"sub":"a5deefe3-260e-4256-8d48-90c68906bc2d","role":"authenticated"}',true);
do $test$
declare
  entry jsonb := '{"label":"Asignatura temporal QA 8f4b","model":"standard","partialFormat":"seminar","finalFormat":"tickets","active":true}';
  saved jsonb;
  changed jsonb;
  math jsonb;
begin
  select value into math from jsonb_array_elements(public.rankup_manage_subject_catalog('list')) where value->>'label'='Matemática';
  if math->>'model' is distinct from 'priority' then raise exception 'math seed missing'; end if;
  saved := public.rankup_manage_subject_catalog('create',entry);
  if saved->>'finalFormat' is distinct from 'tickets' then raise exception 'subject was not created'; end if;
  changed := public.rankup_manage_subject_catalog('update',saved || '{"finalFormat":"project","active":false}');
  if changed->>'revision' is distinct from '2' or changed->>'active' is distinct from 'false'
  then raise exception 'subject was not updated'; end if;
  begin
    perform public.rankup_manage_subject_catalog('update',saved);
    raise exception 'stale write accepted';
  exception when serialization_failure then null; end;
  begin
    perform public.rankup_manage_subject_catalog('update',math || '{"model":"standard"}');
    raise exception 'fixed model overridden';
  exception when check_violation then null; end;
  begin
    perform public.rankup_manage_subject_catalog('create',entry || '{"label":"MATEMATICAS","model":"priority","partialFormat":"exam","finalFormat":"exam"}');
    raise exception 'subject alias duplicated';
  exception when unique_violation then null; end;
end
$test$;
reset role;
