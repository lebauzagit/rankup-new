import { randomBytes } from 'node:crypto'
import { createServerClient } from '@supabase/ssr'
import { recoveryCookieName, recoveryCookieScope } from '../../shared/utils/password-recovery'
import { createRecoveryGrant, recoveryGrantSeconds, validRecoveryGrant } from '../domain/recovery-grant'
import { rankUpOrigin } from './rankup-auth'

type RecoveryEvent = Parameters<typeof rankUpOrigin>[0]

export function recoveryHeaders(event: RecoveryEvent) {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  setResponseHeader(event, 'Referrer-Policy', 'no-referrer')
}

export function rankUpRecovery(event: RecoveryEvent) {
  recoveryHeaders(event)
  const config = useRuntimeConfig(event)
  if (!config.supabaseUrl || !config.supabasePublishableKey) {
    throw createError({ statusCode: 503, statusMessage: 'Authentication is not configured' })
  }
  recoverySigningKey(event)
  return createServerClient(config.supabaseUrl, config.supabasePublishableKey, {
    cookieOptions: {
      ...recoveryCookieScope,
      httpOnly: true,
      sameSite: 'lax',
      secure: rankUpOrigin(event).startsWith('https://')
    },
    cookies: {
      getAll: () => Object.entries(parseCookies(event))
        .filter(([name]) => recoveryCookieName(name))
        .map(([name, value]) => ({ name, value })),
      setAll: (cookies) => {
        for (const { name, value, options } of cookies) {
          if (recoveryCookieName(name)) {
            const maxAge = options.maxAge === 0 ? 0 : name.includes('-code-verifier') ? 3600 : 600
            setCookie(event, name, value, { ...options, maxAge })
          }
        }
      }
    }
  }).auth
}

const devRecoverySigningKey = import.meta.dev ? randomBytes(32).toString('hex') : ''
const grantCookie = 'rankup-password-recovery-grant'

function recoverySigningKey(event: RecoveryEvent) {
  const key = useRuntimeConfig(event).rankupRecoverySigningKey || devRecoverySigningKey
  if (key.length < 32) throw createError({ statusCode: 503, statusMessage: 'Recovery is not configured' })
  return key
}

export function setRecoveryGrant(event: RecoveryEvent, accessToken: string) {
  setCookie(event, grantCookie, createRecoveryGrant(recoverySigningKey(event), accessToken), {
    path: recoveryCookieScope.path,
    secure: rankUpOrigin(event).startsWith('https://'),
    httpOnly: true,
    sameSite: 'lax',
    maxAge: recoveryGrantSeconds
  })
}

export async function recoveryUser(event: RecoveryEvent, auth: ReturnType<typeof rankUpRecovery>) {
  const grant = getCookie(event, grantCookie)
  if (!grant) return null
  const { data: { session } } = await auth.getSession()
  if (!session || !validRecoveryGrant(recoverySigningKey(event), grant, session.access_token)) return null
  const { data, error } = await auth.getUser(session.access_token)
  return !error && data.user?.email && !data.user.is_anonymous ? data.user : null
}
