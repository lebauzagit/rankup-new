import { createMetricsQuota, siteMetric } from '../../shared/metrics.ts'

const accept = createMetricsQuota()

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  if (useRuntimeConfig(event).public.rankupMetricsEnabled !== true) return sendNoContent(event)
  if (getRequestHeader(event, 'origin') !== configuredSiteOrigin(event)) {
    throw createError({ statusCode: 403, statusMessage: 'Invalid request origin' })
  }
  if (!accept()) throw createError({ statusCode: 429, statusMessage: 'Metrics quota exceeded' })
  if (getRequestHeader(event, 'content-type') !== 'application/json') {
    throw createError({ statusCode: 415, statusMessage: 'Expected JSON' })
  }
  const reader = getRequestWebStream(event)?.getReader()
  if (!reader) throw createError({ statusCode: 400, statusMessage: 'Missing metric' })
  let size = 0
  const chunks: Uint8Array[] = []
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > 2048) {
        await reader.cancel()
        throw createError({ statusCode: 413, statusMessage: 'Metric too large' })
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }
  let body: unknown
  try {
    body = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw createError({ statusCode: 400, statusMessage: 'Invalid JSON' })
  }
  const parsed = siteMetric.safeParse(body)
  if (!parsed.success) throw createError({ statusCode: 400, statusMessage: 'Invalid metric' })
  // Only the validated allowlist enters the log. No headers, IP, cookies or URLs.
  console.info(JSON.stringify({ source: 'rankup-metrics', at: new Date().toISOString(), ...parsed.data }))
  return sendNoContent(event)
})
