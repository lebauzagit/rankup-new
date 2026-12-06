import { recoveryCallback } from '../../../../shared/utils/password-recovery'
import { rankUpRecovery, recoveryHeaders, setRecoveryGrant } from '../../../utils/rankup-recovery'

export default defineEventHandler(async (event) => {
  recoveryHeaders(event)
  const failed = '/reset-password?recovery=failed'
  const query = recoveryCallback.safeParse(getQuery(event))
  if (!query.success) return sendRedirect(event, failed, 303)

  try {
    const auth = rankUpRecovery(event)
    const { code, sb_flow_id } = query.data
    const { data, error } = await auth.exchangeCodeForSession(code, sb_flow_id ? { flowId: sb_flow_id } : undefined)
    if (error || !data.session) return sendRedirect(event, failed, 303)
    // auth-js returns this PKCE purpose at runtime, but AuthTokenResponse omits it.
    if (!('redirectType' in data) || data.redirectType !== 'recovery') {
      await auth.signOut({ scope: 'local' })
      return sendRedirect(event, failed, 303)
    }
    setRecoveryGrant(event, data.session.access_token)
    return sendRedirect(event, '/reset-password', 303)
  } catch {
    return sendRedirect(event, failed, 303)
  }
})
