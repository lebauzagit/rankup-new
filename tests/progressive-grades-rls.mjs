import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

if (!process.env.RANKUP_TEST_PGLITE) throw Error('Set RANKUP_TEST_PGLITE to a local PGlite entry point.')
const { PGlite } = await import(pathToFileURL(process.env.RANKUP_TEST_PGLITE).href)
const db = new PGlite()
try {
  await db.exec(`
    create role anon; create role authenticated; create schema auth;
    create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz, invited_at timestamptz,
      is_anonymous boolean not null default false, deleted_at timestamptz, banned_until timestamptz,
      raw_user_meta_data jsonb not null default '{}'::jsonb,
      aud text, role text, encrypted_password text, created_at timestamptz, updated_at timestamptz,
      raw_app_meta_data jsonb not null default '{}'::jsonb, instance_id uuid);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    grant usage on schema auth to public;
    create schema storage;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
  `)
  const directory = new URL('../supabase/migrations/', import.meta.url)
  for (const file of (await readdir(directory)).filter(name => name.endsWith('.sql')).sort()) {
    if (file === '20261211194000_rankup_student_alias.sql') {
      await db.exec(await readFile(new URL('student-alias-migration-before.sql', import.meta.url), 'utf8'))
    }
    await db.exec(await readFile(new URL(file, directory), 'utf8'))
    if (file === '20261211194000_rankup_student_alias.sql') {
      await db.exec(await readFile(new URL('student-alias-migration-after.sql', import.meta.url), 'utf8'))
      console.log('PASS: global alias migration retains public identity and consent.')
    }
  }
  const functions = await db.query(`select proname from pg_proc where proname in ('rankup_process_grade_batch', 'rankup_manage_ranking_cycles', 'rankup_cycle_standings')`)
  assert.equal(functions.rows.length, 3, 'Batch capture and closed-cycle ranking must be enforced in PostgreSQL')
  await db.exec(await readFile(new URL('progressive-grades-rls.sql', import.meta.url), 'utf8'))
  console.log('PASS: batch atomicity, permissions, immutable cycles, early ranking and privacy.')
  for (const file of ['enrollment-transfers.sql', 'enrollment-grade-recognition.sql', 'exclusive-academic-roles.sql', 'capture-periods-rls.sql', 'official-checkpoints.sql']) {
    await db.exec('begin;\n' + await readFile(new URL(file, import.meta.url), 'utf8') + '\nrollback;')
    console.log('PASS: ' + file)
  }
} catch (error) {
  console.error(error.message)
  if (error.where) console.error(error.where)
  process.exitCode = 1
} finally {
  await db.close()
}
