import { changePasswordInput } from '../../../shared/utils/account-settings'
import { passwordVerifier, requireAccount } from '../../utils/rankup-account-settings'
import { requireRankUpOrigin } from '../../utils/rankup-auth'

export default defineEventHandler(async (event) => {
  requireRankUpOrigin(event)
  const { client, user, email } = await requireAccount(event)
  const parsed = changePasswordInput.safeParse(await readBody(event))
  if (!parsed.success) throw createError({ statusCode: 400, statusMessage: 'Invalid password form' })
  if (!user.identities?.some(identity => identity.provider === 'email')) {
    throw createError({ statusCode: 422, statusMessage: 'No password identity for this account' })
  }
  const { currentPassword, newPassword } = parsed.data
  // Validate using a separate session: some Supabase projects do not enforce current_password.
  const verifier = passwordVerifier(event)
  const verification = await verifier.signInWithPassword({ email, password: currentPassword })
  if (verification.error) {
    const status = verification.error.status
    throw createError({ statusCode: status === 429 ? 429 : !status || status >= 500 ? 503 : 403, statusMessage: 'Could not verify current password' })
  }
  try {
    if (verification.data.user?.id !== user.id) throw createError({ statusCode: 403, statusMessage: 'Could not verify current password' })
    const { error } = await client.auth.updateUser({ current_password: currentPassword, password: newPassword })
    if (error) {
      const status = error.status
      throw createError({ statusCode: status === 429 ? 429 : !status || status >= 500 ? 503 : 422, statusMessage: 'Could not change password' })
    }
    return { ok: true }
  } finally {
    // Revoke the isolated verification session, never the browser session.
    await verifier.signOut({ scope: 'local' }).catch(() => {})
  }
})
