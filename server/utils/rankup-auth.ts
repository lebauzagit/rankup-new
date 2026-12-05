import { createServerClient } from '@supabase/ssr'
import * as z from 'zod'

type AuthEvent = Parameters<typeof getRequestHeader>[0]

export function rankUpOrigin(event: AuthEvent) {
  const origin = useRuntimeConfig(event).rankupAppOrigin
  if (!origin || !/^https?:\/\/[^/]+$/.test(origin)) {
    throw createError({ statusCode: 503, statusMessage: 'Authentication origin is not configured' })
  }
  return origin
}

export function requireRankUpOrigin(event: AuthEvent) {
  if (getRequestHeader(event, 'origin') !== rankUpOrigin(event)) {
    throw createError({ statusCode: 403, statusMessage: 'Invalid request origin' })
  }
}

export function rankUpSupabase(event: AuthEvent) {
  const config = useRuntimeConfig(event)
  if (!config.supabaseUrl || !config.supabasePublishableKey) {
    throw createError({ statusCode: 503, statusMessage: 'Authentication is not configured' })
  }
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  return createServerClient(config.supabaseUrl, config.supabasePublishableKey, {
    cookieOptions: {
      httpOnly: true,
      sameSite: 'lax',
      secure: rankUpOrigin(event).startsWith('https://'),
      path: '/'
    },
    cookies: {
      getAll: () => Object.entries(parseCookies(event)).map(([name, value]) => ({ name, value })),
      setAll: (cookies) => {
        for (const { name, value, options } of cookies) {
          setCookie(event, name, value, options)
        }
      }
    }
  })
}

export function rankUpAuth(event: AuthEvent) {
  return rankUpSupabase(event).auth
}

export const loginCredentials = z.object({
  email: z.email().max(254),
  password: z.string().min(1).max(128)
})

export const signupCredentials = loginCredentials.extend({
  password: z.string().min(12).max(128)
})
