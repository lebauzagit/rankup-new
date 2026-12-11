import { studentAliasSchema } from '../../../shared/types/student-alias'
import { requireRankUpOrigin } from '../../utils/rankup-auth'
import { requireAccount } from '../../utils/rankup-account-settings'

export default defineEventHandler(async (event) => {
  requireRankUpOrigin(event)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { client } = await requireAccount(event)
  const input = studentAliasSchema.safeParse(await readBody(event))
  if (!input.success) throw createError({ statusCode: 400, statusMessage: 'Invalid student alias' })
  const { data, error } = await client.rpc('rankup_set_student_alias', { p_alias: input.data.alias })
  if (error?.code === '23505') throw createError({ statusCode: 409, statusMessage: 'Alias already in use' })
  if (error?.code === '22023' || error?.code === '23514') throw createError({ statusCode: 400, statusMessage: 'Invalid student alias' })
  if (error) throw createError({ statusCode: 503, statusMessage: 'Student alias unavailable' })
  return { alias: data as string }
})
