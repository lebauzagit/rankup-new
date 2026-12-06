import { avatarMaxBytes, avatarType } from '../../shared/utils/account-settings.ts'

type Identity = { provider: string, identity_data?: Record<string, unknown> }

export function googlePhotoUrl(identities: readonly Identity[] | undefined): URL | null {
  const identity = identities?.find(item => item.provider === 'google')
  for (const candidate of [identity?.identity_data?.picture, identity?.identity_data?.avatar_url]) {
    if (typeof candidate !== 'string' || candidate.length > 2048) continue
    try {
      const url = new URL(candidate)
      if (url.protocol === 'https:' && /^lh[3-6]\.googleusercontent\.com$/.test(url.hostname)
        && !url.username && !url.password && !url.port) return url
    } catch {
      // Ignore malformed provider metadata.
    }
  }
  return null
}

export async function readGoogleAvatar(
  identities: readonly Identity[] | undefined,
  fetchPhoto: typeof fetch = fetch
): Promise<Uint8Array | null> {
  const url = googlePhotoUrl(identities)
  if (!url) return null
  try {
    const result = await fetchPhoto(url, {
      redirect: 'error',
      signal: AbortSignal.timeout(2500),
      headers: { Accept: 'image/png, image/jpeg, image/webp' }
    })
    const reader = result.body?.getReader()
    if (!reader) return null
    try {
      if (!result.ok || Number(result.headers.get('content-length')) > avatarMaxBytes) return null
      const chunks: Uint8Array[] = []
      let size = 0
      for (;;) {
        const { value, done } = await reader.read()
        if (done) break
        size += value.length
        if (size > avatarMaxBytes) return null
        chunks.push(value)
      }
      const bytes = Buffer.concat(chunks, size)
      return avatarType(bytes) ? bytes : null
    } finally {
      await reader.cancel().catch(() => {})
    }
  } catch {
    return null
  }
}
