export default defineEventHandler(async (event) => {
  requireRankUpOrigin(event)
  const body = loginCredentials.safeParse(await readBody(event))
  if (!body.success) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid form' })
  }
  const { error } = await rankUpAuth(event).signInWithPassword(body.data)
  if (error) {
    const status = error.status
    throw createError({ statusCode: status === 429 ? 429 : !status || status >= 500 ? 503 : 401, statusMessage: 'Could not sign in' })
  }
  return { ok: true }
})
