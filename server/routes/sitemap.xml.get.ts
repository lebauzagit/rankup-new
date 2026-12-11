import { sitemapXml } from '../../shared/utils/public-site.ts'

export default defineEventHandler((event) => {
  const origin = configuredSiteOrigin(event)
  setResponseHeader(event, 'Content-Type', 'application/xml; charset=utf-8')
  setResponseHeader(event, 'Cache-Control', 'public, max-age=3600')
  return sitemapXml(origin)
})
