import type { EnrollmentCatalog, EnrollmentClassroom, EnrollmentPageData, EnrollmentRow } from '../../../shared/types/enrollment'
import { enrollmentProjection, enrollmentUnavailable, requireEnrollmentSession } from '../../utils/rankup-enrollment'
import { suggestStudentName } from '../../utils/rankup-student-name'

export default defineEventHandler(async (event): Promise<EnrollmentPageData> => {
  const { client, userId, userMetadata } = await requireEnrollmentSession(event)
  const [role, catalogResult] = await Promise.all([
    client.from('rankup_academic_roles').select('role').maybeSingle(),
    client.rpc('rankup_enrollment_catalog')
  ])
  // The previous deployed schema can still serve its period-scoped catalog.
  const legacyCatalog = catalogResult.error?.code === 'PGRST202'
  if (role.error || (!legacyCatalog && (catalogResult.error || !catalogResult.data))) throw enrollmentUnavailable()
  const available = catalogResult.data as unknown as EnrollmentCatalog | null
  const annualPeriods = available?.annualPeriods ?? {}
  if (role.data?.role === 'reviewer') {
    const queue = await client.from('rankup_enrollments').select(enrollmentProjection)
      .eq('status', 'pending').neq('student_id', userId)
      .order('requested_at').order('id').limit(21).overrideTypes<EnrollmentRow[], { merge: false }>()
    if (queue.error) throw enrollmentUnavailable()
    return {
      canReview: true,
      suggestedStudentName: '',
      annualPeriods,
      classrooms: [],
      classroomLimitReached: false,
      own: [],
      queue: queue.data.slice(0, 20),
      morePending: queue.data.length > 20
    }
  }

  let ownQuery = client.from('rankup_enrollments').select(enrollmentProjection).eq('student_id', userId)
  if (!legacyCatalog) ownQuery = ownQuery.is('annual_origin_enrollment_id', null)
  const [catalog, own] = await Promise.all([
    legacyCatalog
      ? client.from('rankup_classrooms')
          .select('id, school_name, grade_label, classroom_label, period_key')
          .eq('accepting_requests', true)
          .order('school_name').order('grade_label').order('classroom_label').order('id').limit(101).overrideTypes<EnrollmentClassroom[], { merge: false }>()
      : { data: available?.classrooms ?? [], error: null },
    ownQuery.order('requested_at', { ascending: false }).order('id').limit(20).overrideTypes<EnrollmentRow[], { merge: false }>()
  ])
  if (catalog.error || own.error) throw enrollmentUnavailable()
  return {
    canReview: false,
    suggestedStudentName: suggestStudentName(userMetadata),
    annualPeriods,
    classrooms: catalog.data.slice(0, 100),
    classroomLimitReached: catalog.data.length > 100,
    own: own.data,
    queue: [],
    morePending: false
  }
})
