import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

const modulePath = process.env.RANKUP_TEST_PGLITE
const files = process.argv.slice(2)
if (!modulePath || files.length !== 3) throw new Error('Provide PGlite and the 3 migrations in order.')
const { PGlite } = await import(pathToFileURL(modulePath).href)
const db = new PGlite()
const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0')
const [student, reviewer, outsider, classroom, enrollment, exam, missing] = Array.from({ length: 7 }, (_, n) => id(n + 1))
const run = (sql, args) => db.query(sql, args)
const as = async (user) => {
  await db.exec('set role authenticated')
  await run('select set_config(\'request.jwt.claim.sub\', $1, false)', [user])
}
const submit = (test = exam) => run('insert into public.rankup_grade_submissions (enrollment_id, exam_id) values ($1, $2) returning id, score::text, status', [enrollment, test])
const decide = (submission, status, reason = null) => run('update public.rankup_grade_submissions set status=$2, return_reason=$3 where id=$1 returning status', [submission, status, reason])
const current = () => run('select id, status, score::text, return_reason from public.rankup_current_grade_submissions')
const edit = score => run('select public.rankup_save_grade_draft($1, $2, $3)', [enrollment, exam, score])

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
  for (const file of files) await db.exec(await readFile(file, 'utf8'))
  for (const user of [student, reviewer, outsider]) await run('insert into auth.users values ($1)', [user])
  await run('insert into public.rankup_classrooms values ($1, \'Demo\', \'9\', \'A\', \'pilot\', false)', [classroom])
  await run('insert into public.rankup_classroom_reviewers values ($1, $2)', [reviewer, classroom])
  await run('insert into public.rankup_enrollments (id,student_id,classroom_id,period_key,status,reviewed_at) values ($1,$2,$3,\'pilot\',\'approved\',now())', [enrollment, student, classroom])
  for (const [test, label] of [[exam, 'Parcial uno'], [missing, 'Parcial dos']]) {
    await run('insert into public.rankup_exams values ($1,\'9\',\'pilot\',\'Matemáticas\',$2,20)', [test, label])
  }
  await db.exec('set role anon')
  await assert.rejects(current, { code: '42501' })

  await as(student)
  await edit(15)
  await assert.rejects(() => submit(missing), { code: '42501' })
  await as(reviewer)
  assert.equal((await current()).rows.length, 0)
  assert.equal((await run('select exam_id from public.rankup_grade_drafts')).rows.length, 0)

  await as(student)
  const first = (await submit()).rows[0]
  assert.equal(first.status, 'pending')
  assert.equal(first.score, '15')
  assert.equal((await decide(first.id, 'certified')).rows.length, 0)
  await assert.rejects(() => submit(), { code: '23505' })
  await edit(13)

  await as(outsider)
  assert.equal((await current()).rows.length, 0)
  assert.equal((await decide(first.id, 'certified')).rows.length, 0)
  await assert.rejects(() => submit(), { code: '42501' })

  await as(reviewer)
  assert.equal((await current()).rows[0].score, '15')
  await assert.rejects(() => run('update public.rankup_grade_submissions set score=10'), { code: '42501' })
  await assert.rejects(() => decide(first.id, 'returned', '   '), { code: '23514' })
  assert.equal((await decide(first.id, 'returned', 'Revisar acta')).rows[0].status, 'returned')

  await as(student)
  assert.equal((await current()).rows[0].return_reason, 'Revisar acta')
  const second = (await submit()).rows[0]
  assert.notEqual(first.id, second.id)
  assert.equal(second.score, '13')

  await as(reviewer)
  assert.equal((await decide(second.id, 'certified')).rows[0].status, 'certified')
  assert.equal((await decide(second.id, 'returned', 'Cambiar')).rows.length, 0)

  await as(student)
  await edit(18)
  assert.equal((await current()).rows[0].score, '13')
  assert.equal((await current()).rows[0].status, 'certified')
  assert.equal((await current()).rows.length, 1)
  assert.equal((await run('select id from public.rankup_grade_submissions')).rows.length, 2)
  await assert.rejects(() => submit(), { code: '23505' })
  await db.exec('reset role')
  assert.equal((await run('select reviewed_by from public.rankup_grade_submissions where id=$1', [second.id])).rows[0].reviewed_by, reviewer)
  console.log('PASS: private drafts, scoped certification, immutable submission, return, resubmission and audit.')
} finally {
  await db.close()
}
