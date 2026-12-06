import { createClient } from '@supabase/supabase-js'
import { rankUpSupabase } from './rankup-auth'

type AccountEvent = Parameters<typeof rankUpSupabase>[0]

export async function requireAccount(event: AccountEvent) {
  const client = rankUpSupabase(event)
  const { data, error } = await client.auth.getUser()
  if (error && error.name !== 'AuthSessionMissingError' && (!error.status || error.status >= 500)) {
    throw createError({ statusCode: 503, statusMessage: 'Authentication is unavailable' })
  }
  if (error || !data.user?.email || data.user.is_anonymous) {
    throw createError({ statusCode: 401, statusMessage: 'Sign in required' })
  }
  return { client, user: data.user, email: data.user.email }
}

export function passwordVerifier(event: AccountEvent) {
  const config = useRuntimeConfig(event)
  return createClient(config.supabaseUrl, config.supabasePublishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  }).auth
}

export const accountAvatars = 'rankup-avatars'
