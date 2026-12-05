export default defineEventHandler(async (event) => {
  requireRankUpOrigin(event)
  if (String(useRuntimeConfig(event).public.rankupGoogleEnabled) !== 'true') {
    throw createError({ statusCode: 503, statusMessage: 'Google sign-in is not enabled' })
  }

  const { data, error } = await rankUpAuth(event).signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: rankUpOrigin(event) + '/auth/confirm',
      skipBrowserRedirect: true
    }
  })

  if (error || !data.url) {
    throw createError({ statusCode: 503, statusMessage: 'Could not start Google sign-in' })
  }

  return { url: data.url }
})
