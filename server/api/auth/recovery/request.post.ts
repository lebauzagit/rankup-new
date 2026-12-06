import { recoveryCookieScope, recoveryRequest } from '../../../../shared/utils/password-recovery'
import { rankUpOrigin, requireRankUpOrigin } from '../../../utils/rankup-auth'
import { rankUpRecovery, recoveryHeaders } from '../../../utils/rankup-recovery'

export default defineEventHandler(async (event) => {
  recoveryHeaders(event)
  requireRankUpOrigin(event)
  const body = recoveryRequest.safeParse(await readBody(event))
  if (!body.success) throw createError({ statusCode: 400, statusMessage: 'Invalid recovery form' })

  // Do not disclose whether this email exists, whether it can receive mail, or its rate limit.
  await rankUpRecovery(event).resetPasswordForEmail(body.data.email, {
    redirectTo: rankUpOrigin(event) + recoveryCookieScope.path + '/callback'
  }).catch(() => undefined)
  return { ok: true }
})
