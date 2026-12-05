export default defineEventHandler(async (event) => {
  const { data, error } = await rankUpAuth(event).getUser()
  if (error && error.name !== 'AuthSessionMissingError' && (!error.status || error.status >= 500)) {
    throw createError({ statusCode: 503, statusMessage: 'Authentication is unavailable' })
  }
  if (error || !data.user?.email) {
    throw createError({ statusCode: 401, statusMessage: 'Sign in required' })
  }
  return { email: data.user.email }
})
