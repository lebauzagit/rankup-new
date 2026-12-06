import { avatarType } from '../../../shared/utils/account-settings'
import { accountAvatars, requireAccount } from '../../utils/rankup-account-settings'

export default defineEventHandler(async (event) => {
  const { client, user } = await requireAccount(event)
  const { data, error } = await client.storage.from(accountAvatars).download(user.id + '/avatar')
  if (error) {
    const code = 'statusCode' in error ? String(error.statusCode) : ''
    if (code === '404' || code === '400' || ('code' in error && error.code === 'NoSuchKey')) {
      throw createError({ statusCode: 404, statusMessage: 'No avatar' })
    }
    throw createError({ statusCode: 503, statusMessage: 'Avatar unavailable' })
  }
  const bytes = Buffer.from(await data.arrayBuffer())
  const type = avatarType(bytes)
  if (!type) throw createError({ statusCode: 404, statusMessage: 'No avatar' })
  setResponseHeaders(event, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': 'default-src \'none\'; sandbox' })
  return bytes
})
