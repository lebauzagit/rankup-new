import * as z from 'zod'

const tokenHash = z.string().regex(/^[a-f0-9]{56}$/i)

export const inviteCredentials = z.object({
  tokenHash,
  password: z.string().min(12).max(128)
}).strict()

export function invitationToken(fragment: string) {
  const hashes = new URLSearchParams(fragment.slice(1)).getAll('token_hash')
  return hashes.length === 1 && tokenHash.safeParse(hashes[0]).success ? hashes[0]! : null
}

export function isLegacyInvite(fragment: string) {
  return new URLSearchParams(fragment.slice(1)).get('type') === 'invite'
}
