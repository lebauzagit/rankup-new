export function routeRobots(meta: { layout?: unknown, middleware?: unknown }): 'noindex' | undefined {
  const middleware = Array.isArray(meta.middleware) ? meta.middleware : [meta.middleware]
  return meta.layout === 'dashboard' || meta.layout === 'auth' || middleware.includes('auth')
    ? 'noindex'
    : undefined
}

export const privatePageRule = {
  prerender: false,
  headers: {
    'cache-control': 'private, no-store',
    'x-robots-tag': 'noindex'
  }
}
