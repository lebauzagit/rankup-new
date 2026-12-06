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
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    grant usage on schema auth to public;
  `)
  for (const name of (await readdir(migrations)).filter(name => name.endsWith('.sql')).sort()) {
    await db.exec(await readFile(new URL(name, migrations), 'utf8'))
  }
  const checks = await readFile(new URL('catalog-rls.sql', import.meta.url), 'utf8')
  await db.exec('begin;\n' + checks + '\nrollback;')
  console.log('Academic catalog: authorization, drafts, validation, activation and ranking isolation passed.')
} finally {
  await db.close()
}
