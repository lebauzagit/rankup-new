import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

const modulePath = process.env.RANKUP_TEST_PGLITE
const files = process.argv.slice(2)
if (!modulePath || files.length !== 4) throw new Error('Provide PGlite and the four migrations in order.')
const { PGlite } = await import(pathToFileURL(modulePath).href)
const db = new PGlite()
const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0')
const [student, peer, reviewer, outsider] = [1, 2, 3, 4].map(id)
const classroom = id(10)
const enrollment = id(11)
const peerEnrollment = id(12)
const otherClass = id(13)
const otherEnrollment = id(14)
const board = id(21)
const privateBoard = id(22)
const hidden = id(23)
const query = (sql, values) => db.query(sql, values)
const as = async (user) => {
  await db.exec('set role authenticated')
  await query('select set_config(\'request.jwt.claim.sub\', $1, false)', [user])
}
const admin = () => db.exec('reset role')
const rows = async (scope = board) => (await query('select * from public.rankup_school_standings($1)', [scope])).rows
const opt = (entry, on) => query('select public.rankup_set_ranking_preference($1, $2)', [entry, on])
async function exam(n, subject, title, kind, month, max) {
  await query('insert into public.rankup_exams (id,grade_label,period_key,subject_label,exam_label,max_score,ranking_kind,ranking_month) values ($1,\'9\',\'test\',$2,$3,$4,$5,$6)', [id(n), subject, title, max, kind, month])
}
async function send(user, entry, n, score) {
  await as(user)
  await query('select public.rankup_save_grade_draft($1,$2,$3)', [entry, id(n), score])
  const submission = await query('insert into public.rankup_grade_submissions(enrollment_id,exam_id) values ($1,$2) returning id', [entry, id(n)])
  return submission.rows[0].id
}
async function certify(submission) {
  await as(reviewer)
  const decision = await query('update public.rankup_grade_submissions set status=\'certified\' where id=$1 returning id', [submission])
  assert.equal(decision.rows.length, 1)
}
async function finish(user, entry, list) {
  for (const [n, score] of list) await certify(await send(user, entry, n, score))
}

try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key, email text);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    grant usage on schema auth to public;
  `)
  for (const file of files) await db.exec(await readFile(file, 'utf8'))
  for (const user of [student, peer, reviewer, outsider]) await query('insert into auth.users values ($1,\'private@example.com\')', [user])
  await query('insert into public.rankup_classrooms (id,school_name,grade_label,classroom_label,period_key) values ($1,\'Demo\',\'9\',\'A\',\'test\'),($2,\'Demo\',\'9\',\'B\',\'test\')', [classroom, otherClass])
  await query('insert into public.rankup_classroom_reviewers values ($1,$2),($1,$3)', [reviewer, classroom, otherClass])
  for (const [entry, owner, room] of [[enrollment, student, classroom], [peerEnrollment, peer, classroom], [otherEnrollment, outsider, otherClass]]) {
    await query('insert into public.rankup_enrollments (id,student_id,classroom_id,period_key,status,reviewed_at) values ($1,$2,$3,\'test\',\'approved\',now())', [entry, owner, room])
  }
  await query('insert into rankup_ranking_internal.plans values (\'9\',\'test\',array[\'Matemáticas\'],array[date \'2026-11-01\'])')
  await query('insert into public.rankup_ranking_boards values ($1,\'Demo\',\'9\',\'test\',true,true,1),($2,\'Privada\',\'9\',\'test\',false,true,3),($3,\'No publicada\',\'9\',\'test\',true,false,1)', [board, privateBoard, hidden])
  await query('insert into rankup_ranking_internal.board_classrooms values ($1,$2),($3,$4)', [classroom, board, otherClass, privateBoard])

  await exam(31, 'Matemáticas', 'S1', 'systematic', '2026-11-01', 20)
  await exam(32, 'Matemáticas', 'S2', 'systematic', '2026-11-01', 20)
  await exam(33, 'Matemáticas', 'P1', 'partial', null, 100)
  await exam(34, 'Matemáticas', 'P2', 'partial', null, 100)
  await exam(35, 'Matemáticas', 'F', 'final', null, 100)
  await assert.rejects(() => exam(36, 'Matemáticas', 'Escala inválida', 'partial', null, 30), { code: '23514' })

  await db.exec('set role anon')
  await assert.rejects(() => rows(), { code: '42501' })
  await as(outsider)
  await assert.rejects(() => opt(enrollment, true), { code: '42501' })
  await as(student)
  await opt(enrollment, true)
  await assert.rejects(() => query('update public.rankup_ranking_preferences set alias=\'nombre-real\''), { code: '42501' })

  await finish(student, enrollment, [[31, 17], [32, 19], [33, 80], [35, 92]])
  await as(outsider)
  assert.deepEqual(await rows(), [])
  await send(student, enrollment, 34, 90)
  await as(outsider)
  assert.deepEqual(await rows(), [])
  await as(reviewer)
  const pending = (await query('select id from public.rankup_grade_submissions where status=$1', ['pending'])).rows[0].id
  await certify(pending)
  await as(outsider)
  const one = (await rows())[0]
  assert.deepEqual(Object.keys(one).sort(), ['alias', 'position', 'score'])
  assert.match(one.alias, /^Estudiante-[0-9a-f]{12}$/)
  assert.equal(Number(one.score), 89.5)
  assert.equal(one.position, 1)
  assert.deepEqual(await rows(hidden), [])
  const math = [[31, 17], [32, 19], [33, 80], [34, 90], [35, 92]]
  await finish(peer, peerEnrollment, math)
  await as(peer)
  assert.equal((await rows()).length, 1, 'No ranking without opt-in')
  await opt(peerEnrollment, true)
  assert.deepEqual((await rows()).map(row => row.position), [1, 1])

  await finish(outsider, otherEnrollment, math)
  await as(outsider)
  await opt(otherEnrollment, true)
  assert.equal((await rows()).length, 2, 'Other classrooms and schools do not leak into the board')
  assert.deepEqual(await rows(privateBoard), [], 'Small real groups must not be exposed')
  await as(student)
  await opt(enrollment, false)
  assert.equal((await rows()).length, 1, 'Opt-out hides the alias immediately')
  await opt(enrollment, true)

  await admin()
  await query('update rankup_ranking_internal.plans set academic_months = array[date \'2026-10-01\',date \'2026-11-01\']')
  await as(outsider)
  assert.deepEqual(await rows(), [], 'An active month without two systematic evaluations invalidates publication')

  await admin()
  await query('update rankup_ranking_internal.plans set academic_months=array[date \'2026-11-01\'], subjects=array[\'Matemáticas\',\'Historia\']')
  await exam(41, 'Historia', 'S1', 'systematic', '2026-11-01', 20)
  await exam(42, 'Historia', 'S2', 'systematic', '2026-11-01', 20)
  await exam(43, 'Historia', 'P1', 'partial', null, 100)
  await exam(44, 'Historia', 'F', 'final', null, 100)
  await as(outsider)
  assert.deepEqual(await rows(), [], 'An incomplete subject cannot be skipped')
  await finish(student, enrollment, [[41, 20], [42, 20], [43, 100], [44, 100]])
  await as(outsider)
  assert.equal(Number((await rows())[0].score), 94.75, 'Subjects have equal weight with different exam counts')
  await admin()
  await exam(45, 'Historia', 'Sin tipo', null, null, 100)
  await as(outsider)
  assert.deepEqual(await rows(), [], 'Unclassified exams cannot be omitted')
  console.log('PASS: 89.50, 94.75, monthly minimum, complete certifications, equal subject weights, ties, school scope and alias privacy.')
} finally {
  await db.close()
}
