-- Run inside the disposable catalog test database.
insert into rankup_ranking_internal.academic_years values (2031),(2032);
insert into rankup_ranking_internal.academic_year_periods (period_key,start_year)
values ('qa-year-first',2031),('qa-year-second',2031),('qa-other-year',2032);

insert into rankup_ranking_internal.municipalities
  (id,country_code,region_code,region_name,municipality_code,name,source_reference)
values ('00000000-0000-0000-0044-000000000001','CU','TEST','Provincia QA','QA','Municipio QA','Fixture explicit');
insert into rankup_ranking_internal.schools (id,municipality_id,school_code,name,source_reference)
values
  ('00000000-0000-0000-0044-000000000002','00000000-0000-0000-0044-000000000001','QA1','Escuela QA','Fixture explicit'),
  ('00000000-0000-0000-0044-000000000003','00000000-0000-0000-0044-000000000001','QA2','Escuela QA','Fixture explicit');
insert into public.rankup_classrooms (id,school_name,grade_label,classroom_label,period_key)
values
  ('00000000-0000-0000-0044-000000000004','Escuela QA','9','A','qa-year-first'),
  ('00000000-0000-0000-0044-000000000005','Escuela QA','9','A','qa-year-second'),
  ('00000000-0000-0000-0044-000000000006','Escuela QA','9','A','qa-year-second'),
  ('00000000-0000-0000-0044-000000000007','Escuela QA','10','A','qa-year-second'),
  ('00000000-0000-0000-0044-000000000008','Escuela QA','9','A','qa-unmapped');
insert into rankup_ranking_internal.managed_classrooms(classroom_id)
select id from public.rankup_classrooms where period_key in ('qa-year-first','qa-year-second');
insert into rankup_ranking_internal.classroom_schools(classroom_id,school_id)
values
  ('00000000-0000-0000-0044-000000000004','00000000-0000-0000-0044-000000000002'),
  ('00000000-0000-0000-0044-000000000005','00000000-0000-0000-0044-000000000002'),
  ('00000000-0000-0000-0044-000000000006','00000000-0000-0000-0044-000000000003'),
  ('00000000-0000-0000-0044-000000000007','00000000-0000-0000-0044-000000000002');
insert into rankup_ranking_internal.annual_classrooms(id,start_year,school_id,grade_label,cohort_code)
values
  ('00000000-0000-0000-0044-000000000009',2031,'00000000-0000-0000-0044-000000000002','9','A'),
  ('00000000-0000-0000-0044-000000000010',2031,'00000000-0000-0000-0044-000000000003','9','A');
insert into rankup_ranking_internal.annual_classroom_periods
values
  ('00000000-0000-0000-0044-000000000004','00000000-0000-0000-0044-000000000009',2031,'qa-year-first','00000000-0000-0000-0044-000000000002','9'),
  ('00000000-0000-0000-0044-000000000005','00000000-0000-0000-0044-000000000009',2031,'qa-year-second','00000000-0000-0000-0044-000000000002','9');

do $test$
begin
  begin
    update rankup_ranking_internal.annual_classroom_periods
    set classroom_id = '00000000-0000-0000-0044-000000000006', school_id = '00000000-0000-0000-0044-000000000003'
    where classroom_id = '00000000-0000-0000-0044-000000000005';
    raise exception 'A homonymous school contaminated another annual classroom';
  exception when foreign_key_violation then null; end;
  begin
    update rankup_ranking_internal.annual_classroom_periods set grade_label = '10'
      where classroom_id = '00000000-0000-0000-0044-000000000005';
    raise exception 'Accepted a mismatched grade';
  exception when foreign_key_violation then null; end;
  begin
    update rankup_ranking_internal.academic_year_periods set start_year = 2032 where period_key = 'qa-year-second';
    raise exception 'Moved a mapped period to another year';
  exception when foreign_key_violation then null; end;
end
$test$;

insert into rankup_ranking_internal.annual_classroom_periods
values ('00000000-0000-0000-0044-000000000006','00000000-0000-0000-0044-000000000010',2031,'qa-year-second','00000000-0000-0000-0044-000000000003','9');
insert into auth.users (id) values
  ('00000000-0000-0000-0044-000000000011'),
  ('00000000-0000-0000-0044-000000000012'),
  ('00000000-0000-0000-0044-000000000013');
insert into public.rankup_enrollments (student_id,classroom_id,period_key,status,reviewed_at)
values
  ('00000000-0000-0000-0044-000000000011','00000000-0000-0000-0044-000000000004','qa-year-first','approved',now()),
  ('00000000-0000-0000-0044-000000000011','00000000-0000-0000-0044-000000000005','qa-year-second','approved',now()),
  ('00000000-0000-0000-0044-000000000012','00000000-0000-0000-0044-000000000004','qa-year-first','approved',now()),
  ('00000000-0000-0000-0044-000000000012','00000000-0000-0000-0044-000000000006','qa-year-second','approved',now()),
  ('00000000-0000-0000-0044-000000000013','00000000-0000-0000-0044-000000000004','qa-year-first','pending',null),
  ('00000000-0000-0000-0044-000000000013','00000000-0000-0000-0044-000000000005','qa-year-second','pending',null);

do $test$
begin
  if not exists (select 1 from rankup_ranking_internal.academic_year_migration_audit where issue='period_without_year' and scope='qa-unmapped')
    or not exists (select 1 from rankup_ranking_internal.academic_year_migration_audit where issue='classroom_without_annual_mapping' and scope='qa-year-second' and affected_count=1)
    or not exists (select 1 from rankup_ranking_internal.academic_year_migration_audit where issue='multiple_approved_period_records' and scope='2031' and affected_count=2)
    or not exists (select 1 from rankup_ranking_internal.academic_year_migration_audit where issue='different_approved_annual_classrooms' and scope='2031' and affected_count=1)
    or not exists (select 1 from rankup_ranking_internal.academic_year_migration_audit where issue='multiple_pending_period_requests' and scope='2031' and affected_count=1)
    or (select count(*) from public.rankup_enrollments where period_key in ('qa-year-first','qa-year-second')) <> 6
    then raise exception 'Annual audit missed incomplete mappings or changed legacy enrollments'; end if;
  if has_table_privilege('authenticated','rankup_ranking_internal.annual_classroom_periods','select')
    or has_table_privilege('authenticated','rankup_ranking_internal.annual_classroom_periods','insert')
    or has_table_privilege('authenticated','rankup_ranking_internal.academic_year_migration_audit','select')
    or has_table_privilege('anon','rankup_ranking_internal.academic_year_migration_audit','select')
    then raise exception 'Annual catalog or audit exposed to the application roles'; end if;
end
$test$;
