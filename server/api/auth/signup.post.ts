export default defineEventHandler(async (event) => {
  requireRankUpOrigin(event)
  const body = signupCredentials.safeParse(await readBody(event))
  if (!body.success) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid form' })
  }
  const { data, error } = await rankUpAuth(event).signUp({
    ...body.data,
    options: { emailRedirectTo: rankUpOrigin(event) + '/auth/confirm' }
  })
  if (error) {
    throw createError({ statusCode: error.status === 429 ? 429 : 422, statusMessage: 'Could not complete sign up' })
  }
  return { confirmationRequired: !data.session }
})
