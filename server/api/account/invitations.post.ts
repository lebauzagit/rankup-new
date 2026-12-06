import { createClient } from '@supabase/supabase-js'
import { createInvitation } from '../../domain/admin-invitations'
import { requireAccount } from '../../utils/rankup-account-settings'
import { rankUpOrigin, requireRankUpOrigin } from '../../utils/rankup-auth'

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  setResponseHeader(event, 'Referrer-Policy', 'no-referrer')
  requireRankUpOrigin(event)
  const { client } = await requireAccount(event)
  const { data: allowed, error: authorityError } = await client.rpc('rankup_catalog_allowed')
  if (authorityError) throw createError({ statusCode: 503, statusMessage: 'Invitation permissions unavailable' })
  if (allowed !== true) throw createError({ statusCode: 403, statusMessage: 'Administrator required' })

  const origin = rankUpOrigin(event)
  const result = await createInvitation(allowed === true, await readBody(event), origin, async (email) => {
    const { supabaseUrl, rankupInvitationSecret } = useRuntimeConfig(event)
    if (!rankupInvitationSecret.startsWith('sb_secret_')) return { error: 'unavailable' }
    const admin = createClient(supabaseUrl, rankupInvitationSecret, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
    })
    const { data, error } = await admin.auth.admin.generateLink({ type: 'invite', email })
    if (error?.code === 'email_exists' || error?.code === 'user_already_exists') return { error: 'email_exists' }
    if (error?.status === 429) return { error: 'rate_limited' }
    if (error || data.properties?.verification_type !== 'invite') return { error: 'unavailable' }
    return { hash: data.properties.hashed_token }
  })

  if (result.status !== 200) {
    throw createError({ statusCode: result.status, statusMessage: 'Could not create invitation' })
  }
  return { email: result.email, url: result.url }
})
