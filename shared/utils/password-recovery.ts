import * as z from 'zod'

export const recoveryRequest = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email().max(254))
}).strict()

export const recoveryPassword = z.object({
  password: z.string().min(12, 'Usa al menos 12 caracteres').max(128)
}).strict()

export const recoveryCallback = z.object({
  code: z.string().regex(/^[a-zA-Z0-9_-]{1,512}$/),
  sb_flow_id: z.string().regex(/^[a-f0-9]{32}$/).optional()
}).strict()

export const recoveryCookieScope = { name: 'rankup-password-recovery', path: '/api/auth/recovery' }

export function recoveryCookieName(name: string) {
  const namespace = recoveryCookieScope.name
  return name === namespace || name.startsWith(namespace + '.') || name.startsWith(namespace + '-')
}
