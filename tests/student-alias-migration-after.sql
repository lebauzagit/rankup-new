do $$ begin
  if not exists(select 1 from public.rankup_student_aliases
    where student_id='00000000-0000-4000-8000-000000002201' and alias='Alias previamente público') then
    raise exception 'Migration lost the opted-in identity'; end if;
  if (select count(*) from public.rankup_ranking_preferences
    where enrollment_id in ('00000000-0000-4000-8000-000000002221','00000000-0000-4000-8000-000000002222') and alias='Alias previamente público')<>2 then
    raise exception 'Migration did not synchronize all identities'; end if;
  if not exists(select 1 from public.rankup_ranking_preferences where enrollment_id='00000000-0000-4000-8000-000000002221' and opted_in)
    or not exists(select 1 from public.rankup_ranking_preferences where enrollment_id='00000000-0000-4000-8000-000000002222' and not opted_in) then
    raise exception 'Migration changed consent'; end if;
end; $$;
