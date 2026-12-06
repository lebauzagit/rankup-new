import * as z from 'zod'
import { summarizeClassrooms } from '../../shared/utils/dashboard-home'
import { requireAccount } from '../utils/rankup-account-settings'
import { rankUpDashboardRole } from '../utils/rankup-dashboard-role'

const managedClassrooms = z.object({
  classrooms: z.array(z.object({ accepting_requests: z.boolean(), reviewer_count: z.number().int().nonnegative() }))
})
const managedRankings = z.object({
  boards: z.array(z.object({ published: z.boolean() }))
})
const activeEnrollment = z.object({
  id: z.guid(),
  period_key: z.string(),
  classroom: z.object({ school_name: z.string(), grade_label: z.string(), classroom_label: z.string() })
})

function unavailable(): never {
  throw createError({ statusCode: 503, statusMessage: 'Dashboard summary unavailable' })
}

function exactCount(result: { error: unknown, count: number | null }) {
  if (result.error || result.count === null) return unavailable()
  return result.count
}

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { client, user } = await requireAccount(event)
  const { role } = await rankUpDashboardRole(client)

  if (role === 'admin') {
    const [rooms, rankings] = await Promise.all([
      client.rpc('rankup_manage_classrooms', { p_action: 'list' }),
      client.rpc('rankup_manage_school_rankings', { p_action: 'list' })
    ])
    const roomData = managedClassrooms.safeParse(rooms.data)
    const rankData = managedRankings.safeParse(rankings.data)
    if (rooms.error || rankings.error || !roomData.success || !rankData.success) return unavailable()
    const classroomStats = summarizeClassrooms(roomData.data.classrooms)
    return {
      role,
      ...classroomStats,
      published: rankData.data.boards.filter(board => board.published).length,
      rankingSampleLimited: rankData.data.boards.length >= 100
    }
  }

  if (role === 'reviewer') {
    // The same RLS policies as the review queues restrict rows to this reviewer's assigned rooms.
    const [rooms, enrollment, grades] = await Promise.all([
      client.from('rankup_classroom_reviewers').select('classroom_id', { count: 'exact', head: true }).eq('reviewer_id', user.id),
      client.from('rankup_enrollments').select('id', { count: 'exact', head: true }).eq('status', 'pending').neq('student_id', user.id),
      client.from('rankup_grade_submissions').select('id, enrollment:rankup_enrollments!inner(student_id)', { count: 'exact', head: true })
        .eq('status', 'pending').neq('enrollment.student_id', user.id)
    ])
    return { role, classrooms: exactCount(rooms), pendingEnrollment: exactCount(enrollment), pendingGrades: exactCount(grades) }
  }

  if (role === 'student') {
    const [approved, pending] = await Promise.all([
      client.from('rankup_enrollments')
        .select('id, period_key, classroom:rankup_classrooms(school_name, grade_label, classroom_label)')
        .eq('student_id', user.id).eq('status', 'approved')
        .order('requested_at', { ascending: false }).order('id').limit(1).maybeSingle(),
      client.from('rankup_enrollments').select('id', { count: 'exact', head: true })
        .eq('student_id', user.id).eq('status', 'pending')
    ])
    if (approved.error) return unavailable()
    const pendingEnrollment = exactCount(pending)
    if (!approved.data) return { role, pendingEnrollment, active: null }
    const room = activeEnrollment.safeParse(approved.data)
    if (!room.success) return unavailable()
    const { id, period_key: period, classroom } = room.data
    const [exams, certified, waiting] = await Promise.all([
      client.from('rankup_exams').select('id', { count: 'exact', head: true })
        .eq('grade_label', classroom.grade_label).eq('period_key', period),
      client.from('rankup_current_grade_submissions').select('id', { count: 'exact', head: true })
        .eq('enrollment_id', id).eq('status', 'certified'),
      client.from('rankup_current_grade_submissions').select('id', { count: 'exact', head: true })
        .eq('enrollment_id', id).eq('status', 'pending')
    ])
    return {
      role,
      pendingEnrollment,
      active: {
        classroom: classroom.classroom_label,
        school: classroom.school_name,
        grade: classroom.grade_label,
        period,
        exams: exactCount(exams),
        certified: exactCount(certified),
        waiting: exactCount(waiting)
      }
    }
  }

  // A newly authenticated account has permission to start enrollment, not to see academic metrics.
  return { role }
})
