import * as z from 'zod'

const inviteRequest = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email().max(254))
}).strict()

type InviteProviderResult = { hash: string } | { error: 'email_exists' | 'rate_limited' | 'unavailable' }

export async function createInvitation(
  allowed: boolean,
  body: unknown,
  origin: string,
  issue: (email: string) => Promise<InviteProviderResult>
) {
  if (!allowed) return { status: 403 } as const
  const parsed = inviteRequest.safeParse(body)
  if (!parsed.success) return { status: 400 } as const

  const { email } = parsed.data
  const result = await issue(email)
  if ('error' in result) {
    return { status: result.error === 'email_exists' ? 409 : result.error === 'rate_limited' ? 429 : 503 } as const
  }
  if (!/^[a-f0-9]{56}$/.test(result.hash)) return { status: 503 } as const

  const url = new URL('/auth/invite', origin)
  url.hash = new URLSearchParams({ token_hash: result.hash }).toString()
  return { status: 200, url: url.toString(), email } as const
}
