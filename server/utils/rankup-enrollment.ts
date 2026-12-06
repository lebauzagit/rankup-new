import { rankUpSupabase } from './rankup-auth'

export async function requireEnrollmentSession(event: Parameters<typeof rankUpSupabase>[0]) {
  const client = rankUpSupabase(event)
  const { data, error } = await client.auth.getUser()
  if (error && error.name !== 'AuthSessionMissingError' && (!error.status || error.status >= 500)) {
    throw createError({ statusCode: 503, statusMessage: 'Authentication is unavailable' })
  }
  if (error || !data.user || data.user.is_anonymous) {
    throw createError({ statusCode: 401, statusMessage: 'Sign in required' })
  }
  return { client, userId: data.user.id, userMetadata: data.user.user_metadata }
}

export const enrollmentProjection = 'id, classroom_id, period_key, status, is_transfer, student_name, requested_at, reviewed_at, classroom:rankup_classrooms(school_name, grade_label, classroom_label)'

export function enrollmentUnavailable() {
  return createError({ statusCode: 503, statusMessage: 'Enrollment is unavailable' })
}
