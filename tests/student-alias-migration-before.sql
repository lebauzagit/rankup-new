-- Existing enrollment-scoped identities, before the global-alias migration.
insert into auth.users(id,email,email_confirmed_at) values
  ('00000000-0000-4000-8000-000000002201','migration-alias@fixture.invalid',now());
insert into public.rankup_classrooms(id,school_name,grade_label,classroom_label,period_key) values
  ('00000000-0000-4000-8000-000000002211','Alias migration','legacy-alias','A','alias-old'),
  ('00000000-0000-4000-8000-000000002212','Alias migration','legacy-alias','A','alias-new');
insert into public.rankup_enrollments(id,student_id,classroom_id,period_key,status,reviewed_at,requested_at) values
  ('00000000-0000-4000-8000-000000002221','00000000-0000-4000-8000-000000002201','00000000-0000-4000-8000-000000002211','alias-old','approved',now(),'2025-09-01'),
  ('00000000-0000-4000-8000-000000002222','00000000-0000-4000-8000-000000002201','00000000-0000-4000-8000-000000002212','alias-new','approved',now(),'2026-09-01');
insert into public.rankup_ranking_preferences(enrollment_id,alias,opted_in) values
  ('00000000-0000-4000-8000-000000002221','Alias previamente público',true),
  ('00000000-0000-4000-8000-000000002222','Alias privado reciente',false);
