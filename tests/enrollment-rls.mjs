import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

// Requires an isolated PGlite install; no network or hosted database is used.
const pgModule = process.env.RANKUP_TEST_PGLITE
const [migration, namesMigration] = process.argv.slice(2)
if (!pgModule || !migration) throw new Error('Set RANKUP_TEST_PGLITE and pass the migration path.')
const { PGlite } = await import(pathToFileURL(pgModule).href)
const db = new PGlite()
const student = '10000000-0000-4000-8000-000000000001'
const other = '10000000-0000-4000-8000-000000000002'
const reviewer = '10000000-0000-4000-8000-000000000003'
const a = '20000000-0000-4000-8000-000000000001'
const b = '20000000-0000-4000-8000-000000000002'
const closed = '20000000-0000-4000-8000-000000000003'
const asUser = id => db.exec('set role authenticated; select set_config(\'request.jwt.claim.sub\', \'' + id + '\', false)')
const count = async (condition = '') => (await db.query('select id from public.rankup_enrollments ' + condition)).rows.length
const request = classroom => db.query('insert into public.rankup_enrollments (classroom_id, period_key) values ($1, \'pilot\') returning id, status', [classroom])
const denied = (work, code = '42501') => assert.rejects(work, { code })

try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    create function auth.jwt() returns jsonb language sql stable as $$
      select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb)
    $$;
    grant usage on schema auth to public;
  `)
  await db.exec(await readFile(migration, 'utf8'))
  if (namesMigration) await db.exec(await readFile(namesMigration, 'utf8'))
  for (const id of [student, other, reviewer]) await db.query('insert into auth.users values ($1)', [id])
  for (const [id, label, open] of [[a, 'A', true], [b, 'B', true], [closed, 'C', false]]) {
    await db.query('insert into public.rankup_classrooms values ($1, \'Demo\', \'9\', $2, \'pilot\', $3)', [id, label, open])
  }
  await db.query('insert into public.rankup_classroom_reviewers values ($1, $2)', [reviewer, a])

  await db.exec('set role anon')
  await denied(() => db.query('select id from public.rankup_classrooms'))
  await denied(() => count())
  await asUser(student)
  await denied(() => request(closed))
  await denied(() => db.query('insert into public.rankup_enrollments (student_id, classroom_id, period_key) values ($1, $2, \'pilot\')', [other, a]))
  await denied(() => db.query('insert into public.rankup_classroom_reviewers values ($1, $2)', [student, a]))
  const { id, status } = (await request(a)).rows[0]
  assert.equal(status, 'pending')
  await denied(() => request(a), '23505')
  await denied(() => request(b), '23505')
  assert.equal(await count(), 1)
  assert.equal((await db.query('update public.rankup_enrollments set status = \'approved\' where id = $1 returning id', [id])).rows.length, 0)

  await asUser(other)
  assert.equal(await count(), 0)
  await request(b)
  assert.equal(await count(), 1)
  assert.equal((await db.query('update public.rankup_enrollments set status = \'rejected\' where id = $1 returning id', [id])).rows.length, 0)

  await asUser(reviewer)
  assert.equal(await count(), 1)
  assert.equal(await count('where classroom_id = \'' + b + '\''), 0)
  await denied(() => request(a))
  await denied(() => db.query('update public.rankup_enrollments set reviewed_at = now() where id = $1', [id]))
  const decision = (await db.query('update public.rankup_enrollments set status = \'approved\' where id = $1 returning status, reviewed_at', [id])).rows[0]
  assert.equal(decision.status, 'approved')
  assert.ok(decision.reviewed_at)
  assert.equal((await db.query('update public.rankup_enrollments set status = \'rejected\' where id = $1 returning id', [id])).rows.length, 0)

  await asUser(other)
  const rejectionTarget = (await request(a).catch(() => null))
  assert.equal(rejectionTarget, null, 'One pending request per period')
  await db.exec('reset role')
  await db.query('delete from public.rankup_enrollments where student_id = $1', [other])
  await asUser(other)
  const second = (await request(a)).rows[0].id
  await asUser(reviewer)
  assert.equal((await db.query('update public.rankup_enrollments set status = \'rejected\' where id = $1 returning status', [second])).rows[0].status, 'rejected')
  await asUser(other)
  assert.equal((await request(b)).rows[0].status, 'pending')
  assert.equal(await count(), 2)
  await asUser(student)
  assert.equal(await count(), 1)
  await denied(() => request(b), '23505')

  if (namesMigration) {
    const getName = async () => (await db.query(
      'select student_name from public.rankup_enrollments where id = $1', [id]
    )).rows[0]?.student_name
    const addName = async name => (await db.query(
      'select public.rankup_add_enrollment_student_name($1, $2) as saved', [id, name]
    )).rows[0].saved

    await asUser(other)
    assert.equal(await addName('Persona ajena'), false)
    assert.equal(await getName(), undefined)
    await asUser(reviewer)
    assert.equal(await addName('Nombre del supervisor'), false)
    assert.equal(await getName(), null)
    await asUser(student)
    await denied(() => addName('X'), '23514')
    assert.equal(await addName('  Ana de Prueba  '), true)
    assert.equal(await addName('Otro nombre'), false)
    assert.equal(await getName(), 'Ana de Prueba')
    await asUser(reviewer)
    assert.equal(await getName(), 'Ana de Prueba')
    await denied(() => db.query('update public.rankup_enrollments set student_name = $1 where id = $2', ['Otro nombre', id]))
    await asUser(other)
    assert.equal(await getName(), undefined)
    await db.exec('reset role; set role anon')
    await denied(() => getName())
    await denied(() => addName('Nombre anónimo'))
  }

  console.log('Matrícula: aislamiento, acreditación, aprobación, rechazo y duplicados verificados en PostgreSQL.')
} finally {
  await db.close()
}
