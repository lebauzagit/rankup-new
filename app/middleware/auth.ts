export default defineNuxtRouteMiddleware(async () => {
  const response = await useRequestFetch().raw<{ email: string }>('/api/auth/session', { ignoreResponseError: true })
  if (import.meta.server) {
    const cookies = response.headers.getSetCookie()
    if (cookies.length) {
      const header = useResponseHeader('set-cookie')
      const previous = header.value
      header.value = [...(Array.isArray(previous) ? previous : previous ? [String(previous)] : []), ...cookies]
    }
  }
  const account = useState<{ email: string } | null>('rankup-account', () => null)
  if (response.status === 401) {
    account.value = null
    return navigateTo('/login')
  }
  if (!response.ok || !response._data?.email) {
    account.value = null
    throw createError({ statusCode: 503, statusMessage: 'No se pudo verificar la sesión' })
  }
  account.value = response._data
})
