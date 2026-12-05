export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  setResponseHeader(event, 'Referrer-Policy', 'no-referrer')
  const { code } = getQuery(event)
  if (typeof code !== 'string' || !code || code.length > 512) {
    return sendRedirect(event, '/login?confirmation=failed', 303)
  }
  const { error } = await rankUpAuth(event).exchangeCodeForSession(code)
  return sendRedirect(event, error ? '/login?confirmation=failed' : '/dashboard', 303)
})
