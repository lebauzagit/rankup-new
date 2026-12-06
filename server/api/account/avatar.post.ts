import { avatarMaxBytes, avatarType } from '../../../shared/utils/account-settings'
import { accountAvatars, requireAccount } from '../../utils/rankup-account-settings'
import { requireRankUpOrigin } from '../../utils/rankup-auth'

export default defineEventHandler(async (event) => {
  requireRankUpOrigin(event)
  const { client, user } = await requireAccount(event)
  const length = Number(getRequestHeader(event, 'content-length'))
  if (!Number.isSafeInteger(length) || length < 1) {
    throw createError({ statusCode: 411, statusMessage: 'Avatar content length required' })
  }
  if (length > avatarMaxBytes) throw createError({ statusCode: 413, statusMessage: 'Avatar too large' })
  const content = await readRawBody(event, false)
  if (!content || content.length > avatarMaxBytes) throw createError({ statusCode: 413, statusMessage: 'Avatar too large' })
  const type = avatarType(content)
  if (!type || type !== getRequestHeader(event, 'content-type')) {
    throw createError({ statusCode: 415, statusMessage: 'Unsupported avatar image' })
  }
  const { error } = await client.storage.from(accountAvatars).upload(user.id + '/avatar', content, { contentType: type, cacheControl: '0', upsert: true })
  if (error) throw createError({ statusCode: 503, statusMessage: 'Could not save avatar' })
  return { ok: true }
})
