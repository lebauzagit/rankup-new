import { requireAccount } from '../../utils/rankup-account-settings'

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { client, user } = await requireAccount(event)
  const { data, error } = await client.from('rankup_student_aliases').select('alias').eq('student_id', user.id).maybeSingle()
  if (error) throw createError({ statusCode: 503, statusMessage: 'Student alias unavailable' })
  return { alias: data?.alias as string | undefined ?? null }
})
