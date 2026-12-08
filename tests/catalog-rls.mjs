import { readFile, readdir } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

const modulePath = process.env.RANKUP_TEST_PGLITE
if (!modulePath) throw new Error('Set RANKUP_TEST_PGLITE to the PGlite JavaScript entry point.')
const { PGlite } = await import(pathToFileURL(modulePath).href)
const db = new PGlite()
const migrations = new URL('../supabase/migrations/', import.meta.url)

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
    // Preserve migrations that explicitly control their own transaction.
    await db.exec(/^\s*begin\s*;/i.test(migration) ? migration : 'begin;\n' + migration + '\ncommit;')
  }
  const checks = await readFile(new URL('catalog-rls.sql', import.meta.url), 'utf8')
  await db.exec('begin;\n' + checks + '\nrollback;')
  console.log('Academic catalog: authorization, drafts, validation, activation and ranking isolation passed.')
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
  const municipal = await readFile(new URL('municipal-preview-rls.sql', import.meta.url), 'utf8')
  await db.exec('begin;\n' + municipal + '\nrollback;')
  console.log('Municipal preview: territorial scope, role checks, ties and privacy floor passed.')
} finally {
  await db.close()
}
