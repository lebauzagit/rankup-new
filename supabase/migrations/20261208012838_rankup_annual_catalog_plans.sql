-- Annual catalog plans use a deterministic course key and ordered months.
create function rankup_ranking_internal.academic_course_months(p_period text)
returns jsonb language plpgsql immutable strict set search_path = '' as $$
declare
  years text[] := pg_catalog.regexp_match(p_period, '^curso-([1-9][0-9]{3})-([1-9][0-9]{3})$');
  start_year integer;
begin
  if years is null then return null; end if;
  start_year := years[1]::integer;
  if years[2]::integer <> start_year + 1 then return null; end if;
  return (
    select jsonb_agg(to_char(make_date(start_year + (i + 8) / 12, (i + 8) % 12 + 1, 1), 'YYYY-MM') order by i)
    from generate_series(0,9) as m(i)
  );
end;
$$;

revoke all on function rankup_ranking_internal.academic_course_months(text) from public, anon, authenticated;

create or replace function rankup_ranking_internal.require_canonical_catalog_grade()
returns trigger language plpgsql set search_path = '' as $$
begin
  if left(new.period_key, 6) = 'curso-' and (
    rankup_ranking_internal.academic_course_months(new.period_key) is null
    or new.plan->'months' is distinct from rankup_ranking_internal.academic_course_months(new.period_key)
  ) then
    raise exception 'Academic course requires September through June' using errcode = '23514';
  end if;

  -- The editor uses INSERT ON CONFLICT for updates. Let the existing exact
  -- key and revision checks handle saved drafts, even if their label is old.
  if exists (select 1 from rankup_ranking_internal.catalog_drafts d
    where d.grade_label = new.grade_label and d.period_key = new.period_key) then
    return new;
  end if;

  if new.grade_label !~ '^(1[0-2]|[7-9])$' then
    raise exception 'Use a canonical academic grade code from 7 to 12' using errcode = '22023';
  end if;

  if rankup_ranking_internal.academic_course_months(new.period_key) is null then
    raise exception 'Use an annual academic course key' using errcode = '23514';
  end if;

  if exists (
    select 1 from (
      select grade_label from rankup_ranking_internal.catalog_drafts where period_key = new.period_key
      union all
      select grade_label from rankup_ranking_internal.plans where period_key = new.period_key
      union all
      select grade_label from public.rankup_exams where period_key = new.period_key
      union all
      select grade_label from public.rankup_classrooms where period_key = new.period_key
    ) existing
    where rankup_ranking_internal.academic_grade_code(existing.grade_label) = new.grade_label
  ) then
    raise exception 'This grade and period already have an academic catalog' using errcode = '23505';
  end if;

  return new;
end;
$$;
