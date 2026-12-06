import type { RankUpAccount } from '../../../shared/types/account'
import { readAccountDisplayName } from '../../utils/rankup-student-name'

export default defineEventHandler(async (event) => {
  const { data, error } = await rankUpAuth(event).getUser()
  if (error && error.name !== 'AuthSessionMissingError' && (!error.status || error.status >= 500)) {
    throw createError({ statusCode: 503, statusMessage: 'Authentication is unavailable' })
  }
  if (error || !data.user?.email) {
    throw createError({ statusCode: 401, statusMessage: 'Sign in required' })
  }
  return {
    email: data.user.email,
    displayName: readAccountDisplayName(data.user.user_metadata ?? {}),
    canChangePassword: data.user.identities?.some(identity => identity.provider === 'email') ?? false
  } satisfies RankUpAccount
})
