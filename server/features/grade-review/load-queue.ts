import { createHash } from 'node:crypto'
import * as z from 'zod'
import type { GradeReviewItem } from '../../../shared/types/certification'
import { requireEnrollmentSession } from '../../utils/rankup-enrollment'

type GradeReviewRow = Omit<GradeReviewItem, 'studentKey' | 'enrollment'> & {
  submitted_at: string
  enrollment: GradeReviewItem['enrollment'] & { student_id: string }
}

const cursorSchema = z.object({ afterDate: z.iso.datetime({ offset: true }), afterId: z.guid() })
const pageSize = 20

export async function loadGradeReview(event: Parameters<typeof requireEnrollmentSession>[0]) {
  const { client, userId } = await requireEnrollmentSession(event)
  const params = getQuery(event)
  const cursor = params.afterDate === undefined && params.afterId === undefined ? null : cursorSchema.safeParse(params)
  if (cursor && !cursor.success) throw createError({ statusCode: 400, statusMessage: 'Invalid review cursor' })

  const role = await client.from('rankup_classroom_reviewers').select('classroom_id')
    .eq('reviewer_id', userId).limit(1)
  if (role.error) throw createError({ statusCode: 503, statusMessage: 'Grade review unavailable' })
  if (!role.data.length) return { canReview: false, items: [], nextCursor: null, cycles: [] }
  const cycles = await client.rpc('rankup_reviewer_ranking_cycles')
  if (cycles.error) throw createError({ statusCode: 503, statusMessage: 'Review cycles unavailable' })

  // RLS governs which classrooms are visible. Exclude submissions that the reviewer owns as a student.
  let query = client.from('rankup_grade_submissions')
    .select('id, enrollment_id, exam_id, status, score, max_score, return_reason, submitted_at, exam:rankup_exams(subject_label, exam_label, shared_subjects), enrollment:rankup_enrollments!inner(period_key, student_id, student_name, classroom_id, classroom:rankup_classrooms(school_name, grade_label, classroom_label))')
    .eq('status', 'pending').neq('enrollment.student_id', userId)
  if (cursor?.success) {
    const { afterDate, afterId } = cursor.data
    query = query.or(`submitted_at.gt.${afterDate},and(submitted_at.eq.${afterDate},id.gt.${afterId})`)
  }
  const { data, error } = await query.order('submitted_at').order('id').limit(pageSize + 1)
    .overrideTypes<GradeReviewRow[], { merge: false }>()
  if (error) throw createError({ statusCode: 503, statusMessage: 'Grade review unavailable' })

  const rows = data.slice(0, pageSize)
  const last = rows.at(-1)
  return {
    canReview: true,
    cycles: cycles.data,
    items: rows.map(({ enrollment: { student_id, ...enrollment }, ...item }): GradeReviewItem => ({
      ...item,
      exam: item.exam.shared_subjects?.length ? { ...item.exam, subject_label: item.exam.shared_subjects.join(' · ') } : item.exam,
      enrollment,
      studentKey: createHash('sha256').update(`${userId}:${student_id}`).digest('hex')
    })),
    nextCursor: data.length > pageSize && last
      ? { afterDate: last.submitted_at, afterId: last.id }
      : null
  }
}
