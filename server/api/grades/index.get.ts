import * as z from 'zod'
import type { GradeSubmission } from '../../../shared/types/certification'
import type { GradeDraft, GradeEnrollment, GradeExam } from '../../../shared/types/grades'
import { readGradePages } from '../../utils/read-grade-pages'
import { requireEnrollmentSession } from '../../utils/rankup-enrollment'

export default defineEventHandler(async (event) => {
  const { client, userId } = await requireEnrollmentSession(event)
  const input = z.object({ enrollment: z.guid().optional() }).safeParse(getQuery(event))
  if (!input.success) throw createError({ statusCode: 400, statusMessage: 'Invalid enrollment' })

  const role = await client.from('rankup_academic_roles').select('role').maybeSingle()
  if (role.error) throw createError({ statusCode: 503, statusMessage: 'Grades are unavailable' })
  if (role.data?.role === 'reviewer') {
    return { isReviewer: true, enrollments: [], activeId: null, historical: false, exams: [], drafts: [], submissions: [], moreExams: false }
  }

  const { data: enrollments, error } = await client.from('rankup_enrollments')
    .select('id, period_key, status, classroom:rankup_classrooms(school_name, grade_label, classroom_label)')
    .eq('student_id', userId).in('status', ['approved', 'transferred']).order('status')
    .order('requested_at', { ascending: false }).limit(20)
    .overrideTypes<(GradeEnrollment & { status: 'approved' | 'transferred' })[], { merge: false }>()
  if (error) throw createError({ statusCode: 503, statusMessage: 'Grades are unavailable' })

  const active = input.data.enrollment
    ? enrollments.find(row => row.id === input.data.enrollment)
    : enrollments[0]
  if (input.data.enrollment && !active) {
    throw createError({ statusCode: 404, statusMessage: 'Enrollment unavailable' })
  }
  if (!active) return { isReviewer: false, enrollments, activeId: null, historical: false, exams: [], drafts: [], submissions: [], moreExams: false }

  if (active.status === 'transferred') {
    const history = await client.from('rankup_grade_submissions')
      .select('id, enrollment_id, exam_id, score, max_score, status, return_reason, recognized_from_transfer, exam:rankup_exams!inner(id, subject_label, exam_label, max_score, shared_subjects)')
      .eq('enrollment_id', active.id).eq('status', 'certified')
      .order('id').limit(101)
      .overrideTypes<(GradeSubmission & { exam: GradeExam })[], { merge: false }>()
    if (history.error) throw createError({ statusCode: 503, statusMessage: 'Grades are unavailable' })
    const page = history.data.slice(0, 100)
    const exams = page.map(note => note.exam)
      .sort((a, b) => a.subject_label.localeCompare(b.subject_label, 'es') || a.exam_label.localeCompare(b.exam_label, 'es'))
    return {
      isReviewer: false, enrollments, activeId: active.id, historical: true,
      exams, drafts: [], submissions: page.map(({ exam: _exam, ...note }) => note), moreExams: history.data.length > 100
    }
  }

  const [exams, drafts, submissions] = await Promise.all([
    readGradePages((from, to) =>
      client.from('rankup_exams').select('id, subject_label, exam_label, max_score, shared_subjects')
        .eq('grade_label', active.classroom.grade_label).eq('period_key', active.period_key)
        .order('subject_label').order('exam_label').order('id').range(from, to)
        .overrideTypes<GradeExam[], { merge: false }>()),
    readGradePages((from, to) =>
      client.from('rankup_grade_drafts').select('exam_id, score').eq('enrollment_id', active.id)
        .order('exam_id').range(from, to).overrideTypes<GradeDraft[], { merge: false }>()),
    readGradePages((from, to) =>
      client.from('rankup_current_grade_submissions').select('id, enrollment_id, exam_id, score, max_score, status, return_reason, recognized_from_transfer')
        .eq('enrollment_id', active.id).order('id').range(from, to)
        .overrideTypes<GradeSubmission[], { merge: false }>())
  ])
  if (!exams || !drafts || !submissions) throw createError({ statusCode: 503, statusMessage: 'Grades are unavailable' })
  return { isReviewer: false, enrollments, activeId: active.id, historical: false, exams, drafts, submissions, moreExams: false }
})
