import * as z from 'zod'
import type { GradeSubmission } from '../../../shared/types/certification'
import type { GradeDraft, GradeEnrollment, GradeExam } from '../../../shared/types/grades'
import type { GradeWorkspace } from '../../../shared/features/student-grades/types'
import type { RankingCycle } from '../../../shared/features/ranking/types'
import { requireEnrollmentSession } from '../../utils/rankup-enrollment'

export async function collectGradePages<T>(load: (start: number, end: number) => PromiseLike<{ data: T[] | null, error: unknown }>): Promise<T[]> {
  const items: T[] = []
  for (let start = 0; start < 10000; start += 200) {
    const page = await load(start, start + 199)
    if (page.error || !page.data) throw createError({ statusCode: 503, statusMessage: 'Grades are unavailable' })
    items.push(...page.data)
    if (page.data.length < 200) return items
  }
  throw createError({ statusCode: 503, statusMessage: 'Grade catalog exceeds supported size' })
}

export async function loadGradeWorkspace(event: Parameters<typeof requireEnrollmentSession>[0]): Promise<GradeWorkspace> {
  const { client, userId } = await requireEnrollmentSession(event)
  const input = z.object({ enrollment: z.guid().optional() }).safeParse(getQuery(event))
  if (!input.success) throw createError({ statusCode: 400, statusMessage: 'Invalid enrollment' })
  const empty = { activeId: null, historical: false, exams: [], drafts: [], submissions: [], moreExams: false, cycles: [] }
  const role = await client.from('rankup_academic_roles').select('role').maybeSingle()
  if (role.error) throw createError({ statusCode: 503, statusMessage: 'Grades are unavailable' })
  if (role.data?.role === 'reviewer') return { ...empty, isReviewer: true, enrollments: [] }
  const entries = await client.from('rankup_enrollments')
    .select('id, period_key, status, classroom:rankup_classrooms(school_name, grade_label, classroom_label)')
    .eq('student_id', userId).in('status', ['approved', 'transferred']).order('status')
    .order('requested_at', { ascending: false }).limit(20)
    .overrideTypes<(GradeEnrollment & { status: 'approved' | 'transferred' })[], { merge: false }>()
  if (entries.error) throw createError({ statusCode: 503, statusMessage: 'Grades are unavailable' })
  const enrollments = entries.data
  const active = input.data.enrollment ? enrollments.find(row => row.id === input.data.enrollment) : enrollments[0]
  if (!active && input.data.enrollment) throw createError({ statusCode: 404, statusMessage: 'Enrollment unavailable' })
  if (!active) return { ...empty, isReviewer: false, enrollments }
  if (active.status === 'transferred') {
    const history = await collectGradePages((start, end) => client.from('rankup_grade_submissions')
      .select('id, enrollment_id, exam_id, score, max_score, status, return_reason, recognized_from_transfer, exam:rankup_exams!inner(id, subject_label, exam_label, max_score, shared_subjects, ranking_kind, ranking_month, capture_period:rankup_capture_periods(id,label,coverage_start,coverage_end,capture_date,sequence))')
      .eq('enrollment_id', active.id).eq('status', 'certified').order('id').range(start, end)
      .overrideTypes<(GradeSubmission & { exam: GradeExam })[], { merge: false }>())
    return { ...empty, isReviewer: false, enrollments, activeId: active.id, historical: true,
      exams: history.map(row => row.exam), submissions: history.map(({ exam: _exam, ...row }) => row) }
  }
  const [exams, drafts, submissions, cycles, official] = await Promise.all([
    collectGradePages((start, end) => client.from('rankup_exams')
      .select('id, subject_label, exam_label, max_score, ranking_kind, ranking_month, shared_subjects, capture_period:rankup_capture_periods(id,label,coverage_start,coverage_end,capture_date,sequence)')
      .eq('grade_label', active.classroom.grade_label).eq('period_key', active.period_key)
      .order('subject_label').order('exam_label').order('id').range(start, end)
      .overrideTypes<GradeExam[], { merge: false }>()),
    collectGradePages((start, end) => client.from('rankup_grade_drafts').select('exam_id, score')
      .eq('enrollment_id', active.id).order('exam_id').range(start, end)
      .overrideTypes<GradeDraft[], { merge: false }>()),
    collectGradePages((start, end) => client.from('rankup_current_grade_submissions')
      .select('id, enrollment_id, exam_id, score, max_score, status, return_reason, recognized_from_transfer')
      .eq('enrollment_id', active.id).order('exam_id').range(start, end)
      .overrideTypes<GradeSubmission[], { merge: false }>()),
    client.rpc('rankup_visible_ranking_cycles', { p_enrollment: active.id }),
    client.rpc('rankup_current_checkpoints', { p_entry: active.id })
  ])
  const legacy = official.error && ['PGRST202', '42883'].includes(official.error.code)
  if (cycles.error || (official.error && !legacy)) throw createError({ statusCode: 503, statusMessage: 'Academic cycles are unavailable' })
  const available = [...cycles.data, ...(official.data ?? [])] as RankingCycle[]
  return { ...empty, isReviewer: false, enrollments, activeId: active.id, exams, drafts, submissions, cycles: available }
}
