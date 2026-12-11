import { siteOrigin } from '../../shared/utils/public-site.ts'

export function configuredSiteOrigin(event: Parameters<typeof useRuntimeConfig>[0]) {
  const config = useRuntimeConfig(event)
  const origin = siteOrigin(config.public.siteUrl || config.rankupAppOrigin, import.meta.dev)
  if (!origin) {
    throw createError({ statusCode: 503, statusMessage: 'Public site origin is not configured' })
  }
  return origin
}
