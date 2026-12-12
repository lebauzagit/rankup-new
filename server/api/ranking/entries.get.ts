import { requireEnrollmentSession } from '../../utils/rankup-enrollment'

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { userId, client } = await requireEnrollmentSession(event)
  const { data, error } = await client.from('rankup_enrollments')
    .select('id,status,period_key,classroom:rankup_classrooms(school_name,grade_label,classroom_label)')
    .eq('student_id', userId).in('status', ['approved', 'transferred']).order('status').order('requested_at', { ascending: false })
    .limit(20).overrideTypes<Array<{ id: string, status: string, period_key: string, classroom: { school_name: string, grade_label: string, classroom_label: string } }>, { merge: false }>()
  if (error) throw createError({ statusCode: 503, statusMessage: 'Entries unavailable' })
  return data.map(row => ({
    id: row.id, active: row.status === 'approved',
    label: [row.classroom.school_name, row.classroom.grade_label, row.classroom.classroom_label, row.period_key, row.status === 'transferred' ? 'Historial' : ''].filter(Boolean).join(' · ')
  }))
})
