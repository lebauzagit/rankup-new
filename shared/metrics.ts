import { z } from 'zod'
import { publicPagePath } from './utils/public-site.ts'

const common = {
  page: z.string().refine(path => publicPagePath(path) === path),
  device: z.enum(['mobile', 'desktop'])
}

export const siteMetric = z.discriminatedUnion('type', [
  z.strictObject({ ...common, type: z.literal('pageview') }),
  z.strictObject({
    ...common,
    type: z.literal('vital'),
    name: z.enum(['LCP', 'INP', 'CLS']),
    value: z.number().finite().nonnegative().max(3600000),
    // A library-generated measurement ID, never an account/session identifier.
    id: z.string().regex(/^[a-zA-Z0-9-]{1,80}$/)
  })
])

export type SiteMetric = ReturnType<typeof siteMetric.parse>

export function createMetricsQuota(maximum = 6000, interval = 60000) {
  let start = 0
  let count = 0
  return (now = Date.now()) => {
    if (now - start >= interval) {
      start = now
      count = 0
    }
    return ++count <= maximum
  }
}
