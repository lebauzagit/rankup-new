import { createClient } from '@supabase/supabase-js'
import { createInvitation } from '../../domain/admin-invitations'
import { requireAccount } from '../../utils/rankup-account-settings'
import { rankUpOrigin, requireRankUpOrigin } from '../../utils/rankup-auth'

function providerFailure(error: { code?: string, status?: number }, fallback: 'unavailable' | 'delivery_failed') {
  if (error.code === 'email_exists' || error.code === 'user_already_exists') return 'email_exists'
  if (error.status === 429) return 'rate_limited'
  return fallback
}

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  setResponseHeader(event, 'Referrer-Policy', 'no-referrer')
  requireRankUpOrigin(event)
  const { client } = await requireAccount(event)
  const { data: allowed, error: authorityError } = await client.rpc('rankup_catalog_allowed')
  if (authorityError) throw createError({ statusCode: 503, statusMessage: 'Invitation permissions unavailable' })
  if (allowed !== true) throw createError({ statusCode: 403, statusMessage: 'Administrator required' })

  const { supabaseUrl, rankupInvitationSecret } = useRuntimeConfig(event)
  if (!supabaseUrl || !rankupInvitationSecret.startsWith('sb_secret_')) {
    throw createError({ statusCode: 503, statusMessage: 'Invitations are not configured' })
  }
  const admin = createClient(supabaseUrl, rankupInvitationSecret, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  })

  async function register(email: string, schoolId: string, account: string | null) {
    const { data, error } = await client.rpc('rankup_register_school_reviewer_invitation', {
      p_school: schoolId,
      p_account: account,
      p_email: email
    })
    if (error?.code === 'P0002' || (!error && data === false)) return 'invalid_school' as const
    if (error || data !== true) return 'unavailable' as const
  }

  const result = await createInvitation(true, await readBody(event), rankUpOrigin(event), {
    validateSchool: (email, school) => register(email, school, null),
    prepare: async (email) => {
      const { data, error } = await admin.auth.admin.generateLink({ type: 'invite', email })
      if (error) return { error: providerFailure(error, 'unavailable') }
      if (!data.user?.id || data.properties?.verification_type !== 'invite') return { error: 'unavailable' }
      return { accountId: data.user.id }
    },
    register,
    send: async (email, redirectTo) => {
      const { data, error } = await admin.auth.admin.inviteUserByEmail(email, { redirectTo })
      if (error) return { error: providerFailure(error, 'delivery_failed') }
      if (!data.user?.id) return { error: 'delivery_failed' }
      return { sent: true }
    }
  })

  if (result.status !== 200) {
    throw createError({ statusCode: result.status, statusMessage: 'Could not send invitation' })
  }
  return { email: result.email, sent: result.sent }
})
