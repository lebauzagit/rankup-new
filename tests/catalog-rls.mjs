import { readFile, readdir } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

const modulePath = process.env.RANKUP_TEST_PGLITE
if (!modulePath) throw new Error('Set RANKUP_TEST_PGLITE to the PGlite JavaScript entry point.')
const { PGlite } = await import(pathToFileURL(modulePath).href)
const db = new PGlite()
const migrations = new URL('../supabase/migrations/', import.meta.url)
let annualCatalogPlanMigration
let annualClassroomProvisioningMigration

try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create table auth.users (
      id uuid primary key,
      email text,
      raw_user_meta_data jsonb,
      email_confirmed_at timestamptz,
      invited_at timestamptz,
      encrypted_password text,
      is_anonymous boolean not null default false,
      deleted_at timestamptz,
      banned_until timestamptz
    );
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    grant usage on schema auth to public;
    create schema storage;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (bucket_id text, name text);
    alter table storage.objects enable row level security;
    grant usage on schema storage to authenticated;
    grant select on storage.objects to authenticated;
  `)
  for (const name of (await readdir(migrations)).filter(name => name.endsWith('.sql')).sort()) {
    const migration = await readFile(new URL(name, migrations), 'utf8')
    if (name.endsWith('_rankup_annual_catalog_plans.sql')) {
      annualCatalogPlanMigration = migration
      continue
    }
    if (name.endsWith('_rankup_auto_annual_classroom.sql')) {
      annualClassroomProvisioningMigration = migration
      continue
    }
    // Preserve migrations that explicitly control their own transaction.
    await db.exec(/^\s*begin\s*;/i.test(migration) ? migration : 'begin;\n' + migration + '\ncommit;')
  }
  const checks = await readFile(new URL('catalog-rls.sql', import.meta.url), 'utf8')
  await db.exec('begin;\n' + checks + '\nrollback;')
  console.log('Academic catalog: authorization, drafts, validation, activation and ranking isolation passed.')
  const annualCatalog = await readFile(new URL('academic-year-catalog.sql', import.meta.url), 'utf8')
  const annualFirstLink = await readFile(new URL('annual-first-link.sql', import.meta.url), 'utf8')
  const enrollmentCatalog = await readFile(new URL('enrollment-catalog.sql', import.meta.url), 'utf8')
  const reviewerInvitations = await readFile(new URL('school-reviewer-invitations.sql', import.meta.url), 'utf8')
  const schoolReviewers = await readFile(new URL('school-reviewers.sql', import.meta.url), 'utf8')
  const annualTransfers = await readFile(new URL('annual-transfers.sql', import.meta.url), 'utf8')
  await db.exec('begin;\n' + annualCatalog + '\n' + annualFirstLink + '\n' + annualTransfers + '\n' + enrollmentCatalog + '\n' + schoolReviewers + '\n' + reviewerInvitations + '\nrollback;')
  console.log('Academic year: explicit mappings, first approval, transfers and certified grade continuity passed.')
  const reviewerDirectory = await readFile(new URL('reviewer-directory.sql', import.meta.url), 'utf8')
  const reviewerAccess = await readFile(new URL('reviewer-invitation-management.sql', import.meta.url), 'utf8')
  await db.exec('begin;\n' + reviewerDirectory + '\n' + reviewerAccess + '\nrollback;')
  console.log('Reviewer management: school scoping, cancellation and retained history passed.')
  const formats = await readFile(new URL('assessment-formats.sql', import.meta.url), 'utf8')
  await db.exec('begin;\n' + formats + '\nrollback;')
  console.log('Assessment formats: priority, activities and scoring slots passed.')
  const classrooms = await readFile(new URL('classrooms-rls.sql', import.meta.url), 'utf8')
  await db.exec('begin;\n' + classrooms + '\nrollback;')
  console.log('Classrooms: scoped accreditation and enrollment workflow passed.')
  const publication = await readFile(new URL('school-ranking-publication-rls.sql', import.meta.url), 'utf8')
  await db.exec('begin;\n' + publication + '\nrollback;')
  console.log('School ranking: private draft, checked preview, publication and privacy floor passed.')
  const territories = await readFile(new URL('territorial-catalog-rls.sql', import.meta.url), 'utf8')
  await db.exec('begin;\n' + territories + '\nrollback;')
  console.log('Territorial catalog: authorized explicit links and homonymous schools passed.')
  const schoolPicker = await readFile(new URL('classroom-school-picker.sql', import.meta.url), 'utf8')
  await db.exec('begin;\n' + schoolPicker + '\nrollback;')
  console.log('Classroom creation: canonical school links, homonyms and permissions passed.')
  const schoolRecords = await readFile(new URL('territorial-school-records.sql', import.meta.url), 'utf8')
  await db.exec('begin;\n' + schoolRecords + '\nrollback;')
  console.log('School records: explicit deletion, retained links and restricted access passed.')
  const municipal = await readFile(new URL('municipal-preview-rls.sql', import.meta.url), 'utf8')
  await db.exec('begin;\n' + municipal + '\nrollback;')
  console.log('Municipal preview: territorial scope, role checks, ties and privacy floor passed.')

  // Run the preceding scenarios against the legacy catalog contract. Then
  // apply the annual rule over an existing draft and verify both behaviors.
  if (!annualCatalogPlanMigration) throw new Error('Annual catalog migration missing')
  const annualPlans = await readFile(new URL('annual-catalog-plans.sql', import.meta.url), 'utf8')
  const legacyDraft = 'insert into rankup_ranking_internal.catalog_drafts(grade_label,period_key,plan) values (\'6\',\'qa-legacy-period-b7\',\'{}\');'
  await db.exec('begin;\n' + legacyDraft + '\n' + annualCatalogPlanMigration + '\n' + annualPlans + '\nrollback;')
  console.log('Annual plans: official grades, calendar enforcement and historical draft continuity passed.')

  if (!annualClassroomProvisioningMigration) throw new Error('Annual classroom provisioning migration missing')
  const annualProvisioning = await readFile(new URL('annual-classroom-provisioning.sql', import.meta.url), 'utf8')
  await db.exec('begin;\n' + annualCatalogPlanMigration + '\n' + annualClassroomProvisioningMigration + '\n' + annualProvisioning + '\nrollback;')
  console.log('Annual classroom provisioning: new courses, historical isolation and enrollment lifecycle passed.')

  const subjects = await readFile(new URL('subject-catalog-rls.sql', import.meta.url), 'utf8')
  await db.exec('begin;\n' + subjects + '\nrollback;')
  console.log('Subject catalog: role checks, official models, aliases and concurrent edits passed.')
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
} finally {
  await db.close()
}
