import { avatarType } from '../../../shared/utils/account-settings'
import { accountAvatars, requireAccount } from '../../utils/rankup-account-settings'
import { readGoogleAvatar } from '../../utils/rankup-google-avatar'

export default defineEventHandler(async (event) => {
  const { client, user } = await requireAccount(event)
  const { data, error } = await client.storage.from(accountAvatars).download(user.id + '/avatar')
  let bytes: Uint8Array | null
  if (error) {
    const code = 'statusCode' in error ? String(error.statusCode) : ''
    const missing = code === '404' || code === '400' || ('code' in error && error.code === 'NoSuchKey')
    if (!missing) throw createError({ statusCode: 503, statusMessage: 'Avatar unavailable' })
    bytes = await readGoogleAvatar(user.identities)
  } else {
    bytes = Buffer.from(await data.arrayBuffer())
  }
  const type = bytes && avatarType(bytes)
  if (!type) throw createError({ statusCode: 404, statusMessage: 'No avatar' })
  setResponseHeaders(event, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': 'default-src \'none\'; sandbox' })
  return bytes
})
