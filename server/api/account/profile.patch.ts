import * as z from 'zod'
import { requireAccount } from '../../utils/rankup-account-settings'
import { requireRankUpOrigin } from '../../utils/rankup-auth'
import { readAccountDisplayName, studentNameInput } from '../../utils/rankup-student-name'

const profileInput = z.strictObject({ displayName: studentNameInput.refine(value => !value.includes('@')) })

export default defineEventHandler(async (event) => {
  requireRankUpOrigin(event)
  const { client, email } = await requireAccount(event)
  const parsed = profileInput.safeParse(await readBody(event))
  if (!parsed.success) throw createError({ statusCode: 400, statusMessage: 'Invalid profile name' })
  const { data, error } = await client.auth.updateUser({ data: { display_name: parsed.data.displayName } })
  if (error) throw createError({ statusCode: error.status === 429 ? 429 : 503, statusMessage: 'Could not update profile' })
  return { email, displayName: readAccountDisplayName(data.user.user_metadata ?? {}) }
})
