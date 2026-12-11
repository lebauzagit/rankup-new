-- Preserve all historical keys. Only new editor entries must use 1–12.
-- Keep the alias set aligned with shared/utils/academic-grade.ts.
create function rankup_ranking_internal.academic_grade_code(raw text)
returns text language sql immutable strict set search_path = '' as $$
  select (pg_catalog.regexp_match(raw,
    '^[[:space:]]*(?:grado[[:space:]]+)?(1[0-2]|[1-9])[[:space:]]*(?:\.[[:space:]]*)?(?:[º°ª]|ro|ra|er|ero|era|do|da|to|ta|vo|va|no|na|mo|ma|o|a)?(?:[[:space:]]+grado)?[[:space:]]*$', 'i'))[1];
$$;

create function rankup_ranking_internal.require_canonical_catalog_grade()
returns trigger language plpgsql set search_path = '' as $$
begin
  -- The editor uses INSERT ON CONFLICT for updates. Let the existing exact
  -- key and revision checks handle saved drafts, even if their label is old.
  if exists (select 1 from rankup_ranking_internal.catalog_drafts d
    where d.grade_label = new.grade_label and d.period_key = new.period_key) then
    return new;
  end if;

  if new.grade_label !~ '^(1[0-2]|[1-9])$' then
    raise exception 'Use a canonical academic grade code' using errcode = '22023';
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

create trigger rankup_canonical_catalog_grade
  before insert on rankup_ranking_internal.catalog_drafts
  for each row execute function rankup_ranking_internal.require_canonical_catalog_grade();

revoke all on function rankup_ranking_internal.require_canonical_catalog_grade() from public, anon, authenticated;
revoke all on function rankup_ranking_internal.academic_grade_code(text) from public, anon, authenticated;
