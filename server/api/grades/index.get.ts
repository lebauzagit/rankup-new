import * as z from 'zod'
import type { GradeSubmission } from '../../../shared/types/certification'
import type { GradeDraft, GradeEnrollment, GradeExam } from '../../../shared/types/grades'
import { requireEnrollmentSession } from '../../utils/rankup-enrollment'

export default defineEventHandler(async (event) => {
  const { client, userId } = await requireEnrollmentSession(event)
  const input = z.object({ enrollment: z.uuid().optional() }).safeParse(getQuery(event))
  if (!input.success) throw createError({ statusCode: 400, statusMessage: 'Invalid enrollment' })

  const role = await client.from('rankup_academic_roles').select('role').maybeSingle()
  if (role.error) throw createError({ statusCode: 503, statusMessage: 'Grades are unavailable' })
  if (role.data?.role === 'reviewer') {
    return { isReviewer: true, enrollments: [], activeId: null, exams: [], drafts: [], submissions: [], moreExams: false }
  }

  const { data: enrollments, error } = await client.from('rankup_enrollments')
    .select('id, period_key, classroom:rankup_classrooms(school_name, grade_label, classroom_label)')
    .eq('student_id', userId).eq('status', 'approved')
    .order('requested_at', { ascending: false }).limit(20)
    .overrideTypes<GradeEnrollment[], { merge: false }>()
  if (error) throw createError({ statusCode: 503, statusMessage: 'Grades are unavailable' })

  const active = input.data.enrollment
    ? enrollments.find(row => row.id === input.data.enrollment)
    : enrollments[0]
  if (input.data.enrollment && !active) {
    throw createError({ statusCode: 404, statusMessage: 'Enrollment unavailable' })
  }
  if (!active) return { isReviewer: false, enrollments, activeId: null, exams: [], drafts: [], submissions: [], moreExams: false }

  const [catalog, drafts, submissions] = await Promise.all([
    client.from('rankup_exams').select('id, subject_label, exam_label, max_score')
      .eq('grade_label', active.classroom.grade_label).eq('period_key', active.period_key)
      .order('subject_label').order('exam_label').order('id').limit(101)
      .overrideTypes<GradeExam[], { merge: false }>(),
    client.from('rankup_grade_drafts').select('exam_id, score').eq('enrollment_id', active.id)
      .overrideTypes<GradeDraft[], { merge: false }>(),
    client.from('rankup_current_grade_submissions').select('id, enrollment_id, exam_id, score, max_score, status, return_reason')
      .eq('enrollment_id', active.id).overrideTypes<GradeSubmission[], { merge: false }>()
  ])
  if (catalog.error || drafts.error || submissions.error) throw createError({ statusCode: 503, statusMessage: 'Grades are unavailable' })
  return {
    isReviewer: false,
    enrollments,
    activeId: active.id,
    exams: catalog.data.slice(0, 100),
    drafts: drafts.data,
    submissions: submissions.data,
    moreExams: catalog.data.length > 100
  }
})
