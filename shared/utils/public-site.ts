export const publicPagePaths = [
  '/',
  '/about',
  '/docs/getting-started',
  '/docs/getting-started/cuenta',
  '/docs/getting-started/alumno',
  '/docs/getting-started/supervisor',
  '/docs/getting-started/administrador',
  '/docs/getting-started/ranking',
  '/docs/getting-started/traslados'
] as const

export function publicPagePath(path: string): string | undefined {
  // Accept only known paths, never full URLs, query strings or account IDs.
  const clean = path === '/' ? path : path.replace(/\/$/, '')
  return publicPagePaths.find(page => page === clean)
}

export function siteOrigin(value: string, allowLocal = false): string {
  if (!value) return ''
  const url = new URL(value)
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  if (url.username || url.password || url.pathname !== '/' || url.search || url.hash
    || (local ? !allowLocal : url.protocol !== 'https:')
    || !['http:', 'https:'].includes(url.protocol)) {
    throw new Error('Configure a public HTTPS site origin without a path, credentials or query')
  }
  return url.origin
}

export function publicPageUrl(origin: string, path: string): string | undefined {
  const page = publicPagePath(path)
  return origin && page ? origin + page : undefined
}

export function sitemapXml(origin: string): string {
  const escaped = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')
  return '<?xml version="1.0" encoding="UTF-8"?>\n'
    + '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
    + publicPagePaths.map(path => `<url><loc>${escaped(origin + path)}</loc></url>`).join('')
    + '</urlset>'
}
