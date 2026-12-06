import type { EnrollmentClassroom, EnrollmentRow } from '../../../shared/types/enrollment'
import { enrollmentProjection, enrollmentUnavailable, requireEnrollmentSession } from '../../utils/rankup-enrollment'
import { suggestStudentName } from '../../utils/rankup-student-name'

export default defineEventHandler(async (event) => {
  const { client, userId, userMetadata } = await requireEnrollmentSession(event)
  const [catalog, own, assignments] = await Promise.all([
    client.from('rankup_classrooms')
      .select('id, school_name, grade_label, classroom_label, period_key')
      .eq('accepting_requests', true)
      .order('school_name').order('grade_label').order('classroom_label').order('id').limit(101).overrideTypes<EnrollmentClassroom[], { merge: false }>(),
    client.from('rankup_enrollments').select(enrollmentProjection)
      .eq('student_id', userId).order('requested_at', { ascending: false }).limit(20).overrideTypes<EnrollmentRow[], { merge: false }>(),
    client.from('rankup_classroom_reviewers').select('classroom_id').eq('reviewer_id', userId).limit(1)
  ])
  if (catalog.error || own.error || assignments.error) throw enrollmentUnavailable()
  const canReview = assignments.data.length > 0
  const queue = canReview
    ? await client.from('rankup_enrollments').select(enrollmentProjection)
        .eq('status', 'pending').neq('student_id', userId)
        .order('requested_at').order('id').limit(21).overrideTypes<EnrollmentRow[], { merge: false }>()
    : null
  if (queue?.error) throw enrollmentUnavailable()
  return {
    suggestedStudentName: suggestStudentName(userMetadata),
    classrooms: catalog.data.slice(0, 100),
    classroomLimitReached: catalog.data.length > 100,
    own: own.data,
    canReview,
    queue: queue?.data.slice(0, 20) ?? [],
    morePending: (queue?.data.length ?? 0) > 20
  }
})
