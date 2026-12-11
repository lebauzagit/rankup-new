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
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(15000) }) }
  })

  async function register(email: string, schoolId: string, account: string) {
    const { data, error } = await client.rpc('rankup_register_school_reviewer_invitation', {
      p_school: schoolId,
      p_account: account,
      p_email: email
    }).abortSignal(AbortSignal.timeout(15000))
    if (error?.code === 'P0002' || (!error && data === false)) return 'invalid_school' as const
    if (error || data !== true) return 'unavailable' as const
  }

  const result = await createInvitation(true, await readBody(event), rankUpOrigin(event), {
    claim: async (email, school, resendId) => {
      const { data, error } = await client.rpc('rankup_claim_invitation_delivery', {
        p_email: email, p_school: school, p_resend: resendId
      }).abortSignal(AbortSignal.timeout(15000))
      if (error || !data) return { error: 'unavailable' }
      if (data.error === 'pending' || data.error === 'email_exists' || data.error === 'invalid_school' || data.error === 'changed') {
        return { error: data.error }
      }
      if (typeof data.claimId !== 'string') return { error: 'unavailable' }
      return { claimId: data.claimId }
    },
    release: async (email, claimId) => {
      await client.rpc('rankup_release_invitation_delivery', {
        p_email: email, p_claim: claimId
      }).abortSignal(AbortSignal.timeout(15000))
    },
    refresh: async (email, schoolId, account) => {
      const { data, error } = await client.rpc('rankup_refresh_reviewer_invitation', {
        p_email: email, p_school: schoolId, p_account: account
      }).abortSignal(AbortSignal.timeout(15000))
      if (error) return 'unavailable'
      if (data !== true) return 'changed'
    },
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
    throw createError({ statusCode: result.status, statusMessage: 'Could not send invitation', data: 'reason' in result ? { reason: result.reason } : undefined })
  }
  return { email: result.email, sent: result.sent }
})
