
-- The enrollment catalog must collapse the two periods of each annual
-- classroom, retain homonymous schools separately and omit student records.
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0044-000000000021',true);
do $$
declare catalog jsonb := public.rankup_enrollment_catalog();
begin
  if catalog->'annualPeriods'->>'qa-year-second' <> '2031' then
    raise exception 'Annual period metadata was not provided'; end if;
  if (select count(*) from jsonb_array_elements(catalog->'classrooms') r where r->>'academic_year'='2031') <> 3 then
    raise exception 'Annual options are not grouped or an incomplete fixture leaked'; end if;
  if (select count(distinct r->>'school_id') from jsonb_array_elements(catalog->'classrooms') r where r->>'academic_year'='2031') <> 2 then
    raise exception 'Homonymous schools were merged'; end if;
  if exists (select 1 from jsonb_array_elements(catalog->'classrooms') r where r ? 'student_name' or r ? 'student_id' or r ? 'reviewer_id') then
    raise exception 'The catalog includes non-catalog records'; end if;
end;
$$;
reset role;
do $$
begin
  if has_function_privilege('anon','public.rankup_enrollment_catalog()','execute') then
    raise exception 'Anonymous accounts may not query the enrollment catalog';
  end if;
end;
$$;
