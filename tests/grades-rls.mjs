import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

const pgModule = process.env.RANKUP_TEST_PGLITE
const migrations = process.argv.slice(2)
if (!pgModule || migrations.length !== 2) throw new Error('Provide PGlite and the enrollment and grades migrations in order.')
const { PGlite } = await import(pathToFileURL(pgModule).href)
const db = new PGlite()
const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0')
const [student, pending, reviewer, peer, aula, own, waiting, another, exam, otherGrade, otherPeriod, exam2] = Array.from({ length: 12 }, (_, n) => id(n + 1))
const run = (sql, args) => db.query(sql, args)
const as = async (uid) => {
  await db.exec('set role authenticated')
  await run('select set_config(\'request.jwt.claim.sub\', $1, false)', [uid])
}
const save = (enrollment, test, score) => run('select public.rankup_save_grade_draft($1, $2, $3)', [enrollment, test, score])
const read = () => run('select exam_id, score::text from public.rankup_grade_drafts order by exam_id')
const deny = (work, code = '42501') => assert.rejects(work, { code })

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
  for (const path of migrations) await db.exec(await readFile(path, 'utf8'))

  for (const uid of [student, pending, reviewer, peer]) await run('insert into auth.users values ($1)', [uid])
  await run('insert into public.rankup_classrooms values ($1, \'Demo\', \'9\', \'A\', \'pilot\', false)', [aula])
  await run('insert into public.rankup_classroom_reviewers values ($1, $2)', [reviewer, aula])
  for (const [uid, who, status] of [[own, student, 'approved'], [waiting, pending, 'pending'], [another, peer, 'approved']]) {
    await run('insert into public.rankup_enrollments (id, student_id, classroom_id, period_key, status, reviewed_at) values ($1, $2, $3, \'pilot\', $4, case when $4 = \'approved\' then now() end)', [uid, who, aula, status])
  }
  for (const [uid, grade, period, label, max] of [[exam, '9', 'pilot', 'Parcial 1', 20], [otherGrade, '8', 'pilot', 'Parcial 1', 20], [otherPeriod, '9', 'prior', 'Parcial 1', 20], [exam2, '9', 'pilot', 'Parcial 2', 50]]) {
    await run('insert into public.rankup_exams values ($1, $2, $3, \'Matemáticas\', $4, $5)', [uid, grade, period, label, max])
  }

  await db.exec('set role anon')
  await deny(read)
  await deny(() => save(own, exam, 10))

  await as(pending)
  assert.equal((await run('select id from public.rankup_exams')).rows.length, 0)
  await deny(() => save(waiting, exam, 10))

  await as(student)
  assert.deepEqual((await run('select id from public.rankup_exams order by id')).rows.map(r => r.id), [exam, exam2])
  await deny(() => save(own, otherGrade, 10))
  await deny(() => save(own, otherPeriod, 10))
  await deny(() => save(another, exam, 10))
  await deny(() => save(own, exam, 21))
  await deny(() => save(own, exam, 7.125), '23514')
  await deny(() => save(own, exam, -1), '23514')
  await deny(() => run('update public.rankup_exams set max_score = 100'))
  await save(own, exam, 0)
  assert.equal((await read()).rows[0].score, '0')
  await save(own, exam, 17.25)
  await deny(() => save(own, exam, 21))
  assert.deepEqual((await read()).rows, [{ exam_id: exam, score: '17.25' }])

  await as(reviewer)
  assert.equal((await run('select id from public.rankup_enrollments where status = \'approved\'')).rows.length, 2)
  assert.equal((await read()).rows.length, 0)
  await deny(() => save(own, exam, 11))

  await as(peer)
  assert.equal((await read()).rows.length, 0)
  await save(another, exam2, 45)
  assert.deepEqual((await read()).rows, [{ exam_id: exam2, score: '45' }])

  console.log('PASS: anonymous, pending, reviewer and peer isolation; grade/period/scale; zero; partial and edited drafts.')
} finally {
  await db.close()
}
