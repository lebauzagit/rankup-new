
insert into auth.users(id,email_confirmed_at) values ('00000000-0000-0000-0044-000000000050',now());
insert into rankup_ranking_internal.catalog_admins values ('00000000-0000-0000-0044-000000000050');

insert into public.rankup_classrooms(id,school_name,grade_label,classroom_label,period_key)
values ('00000000-0000-0000-0044-000000000051','Escuela QA','9','Sin vínculo','qa-year-first');
insert into rankup_ranking_internal.managed_classrooms(classroom_id) values ('00000000-0000-0000-0044-000000000051');

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0044-000000000021',true);
do $$
begin
  begin
    perform public.rankup_school_reviewers('00000000-0000-0000-0044-000000000005');
    raise exception 'Student read school reviewer candidates';
  exception when insufficient_privilege then null; end;
end;
$$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0044-000000000050',true);
do $$
declare
  target constant uuid:='00000000-0000-0000-0044-000000000005';
  eligible constant uuid:='00000000-0000-0000-0044-000000000022';
  homonymous constant uuid:='00000000-0000-0000-0044-000000000023';
  found_options jsonb;
begin
  found_options := public.rankup_school_reviewers(target);
  if jsonb_array_length(found_options->'reviewers') <> 1
   or found_options->'reviewers'->0->>'id' <> eligible::text then
    raise exception 'Found the wrong candidates or included an existing assignment';
  end if;
  begin
    perform public.rankup_school_reviewers(target,homonymous);
    raise exception 'Assigned reviewer from a homonymous school';
  exception when no_data_found then null; end;
  if public.rankup_school_reviewers(target,eligible)->>'id' <> target::text
    or jsonb_array_length(public.rankup_school_reviewers(target)->'reviewers')<>0 then
    raise exception 'Reviewer was not assigned or remained selectable';
  end if;
  if (public.rankup_school_reviewers('00000000-0000-0000-0044-000000000051')->>'schoolLinked')::boolean then
    raise exception 'Unlinked classroom got a guessed school';
  end if;
end;
$$;
reset role;
