export default defineEventHandler(async (event) => {
  requireRankUpOrigin(event)
  const { error } = await rankUpAuth(event).signOut({ scope: 'local' })
  if (error && error.name !== 'AuthSessionMissingError') {
    throw createError({ statusCode: 503, statusMessage: 'Could not sign out' })
  }
  return { ok: true }
})
