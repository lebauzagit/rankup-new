import { recoveryCookieName, recoveryCookieScope, recoveryPassword } from '../../../../shared/utils/password-recovery'
import { requireRankUpOrigin } from '../../../utils/rankup-auth'
import { rankUpRecovery, recoveryHeaders, recoveryUser } from '../../../utils/rankup-recovery'

export default defineEventHandler(async (event) => {
  recoveryHeaders(event)
  requireRankUpOrigin(event)
  const body = recoveryPassword.safeParse(await readBody(event))
  if (!body.success) throw createError({ statusCode: 400, statusMessage: 'Invalid password form' })

  const auth = rankUpRecovery(event)
  if (!await recoveryUser(event, auth)) {
    throw createError({ statusCode: 401, statusMessage: 'Valid recovery session required' })
  }

  const { error } = await auth.updateUser({ password: body.data.password })
  if (error) {
    const status = error.status
    throw createError({ statusCode: status === 429 ? 429 : !status || status >= 500 ? 503 : 422, statusMessage: 'Could not reset password' })
  }
  // The normal sign-in session uses separate cookies.
  await auth.signOut({ scope: 'local' }).catch(() => undefined)
  for (const name of Object.keys(parseCookies(event))) {
    if (recoveryCookieName(name)) deleteCookie(event, name, { path: recoveryCookieScope.path })
  }
  return { ok: true }
})
