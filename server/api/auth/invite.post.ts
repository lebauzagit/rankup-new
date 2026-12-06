import { inviteCredentials } from '../../../shared/utils/invitation'
import { passwordVerifier } from '../../utils/rankup-account-settings'
import { rankUpAuth, requireRankUpOrigin } from '../../utils/rankup-auth'

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  requireRankUpOrigin(event)
  const input = inviteCredentials.safeParse(await readBody(event))
  if (!input.success) throw createError({ statusCode: 400, statusMessage: 'Invalid invitation form' })

  // No existing browser cookies are used to select the account to update.
  const inviteAuth = passwordVerifier(event)
  const { data, error } = await inviteAuth.verifyOtp({ token_hash: input.data.tokenHash, type: 'invite' })
  if (error || !data.session) {
    const status = error?.status
    throw createError({ statusCode: status === 429 ? 429 : !status || status >= 500 ? 503 : 422, statusMessage: 'Could not verify invitation' })
  }

  let established = false
  try {
    const { error: updateError } = await inviteAuth.updateUser({ password: input.data.password })
    if (updateError) {
      throw createError({ statusCode: 409, statusMessage: 'Invitation verified but password was not saved' })
    }
    const { error: sessionError } = await rankUpAuth(event).setSession({
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token
    })
    established = !sessionError
    return { signedIn: established }
  } finally {
    if (!established) await inviteAuth.signOut({ scope: 'local' }).catch(() => {})
  }
})
