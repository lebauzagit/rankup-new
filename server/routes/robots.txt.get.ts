export default defineEventHandler((event) => {
  const origin = configuredSiteOrigin(event)
  setResponseHeader(event, 'Content-Type', 'text/plain; charset=utf-8')
  setResponseHeader(event, 'Cache-Control', 'public, max-age=3600')
  // Do not disallow authentication pages: crawlers must read their noindex.
  return `User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ${origin}/sitemap.xml\n`
})
