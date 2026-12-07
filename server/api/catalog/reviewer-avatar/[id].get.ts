import * as z from 'zod'
import { avatarType } from '../../../../shared/utils/account-settings'
import { accountAvatars } from '../../../utils/rankup-account-settings'
import { requireEnrollmentSession } from '../../../utils/rankup-enrollment'

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { client } = await requireEnrollmentSession(event)
  const id = z.uuid().safeParse(getRouterParam(event, 'id'))
  if (!id.success) throw createError({ statusCode: 404, statusMessage: 'No avatar' })

  const { data: allowed, error: accessError } = await client.rpc('rankup_catalog_allowed')
  if (accessError || allowed !== true) throw createError({ statusCode: 403, statusMessage: 'Catalog administrator required' })

  // Storage RLS only grants access to the administrator's own photo and active
  // managed reviewers; there is no privileged client or public bucket here.
  const { data, error } = await client.storage.from(accountAvatars).download(id.data + '/avatar')
  if (error || !data) throw createError({ statusCode: 404, statusMessage: 'No avatar' })
  const bytes = Buffer.from(await data.arrayBuffer())
  const type = avatarType(bytes)
  if (!type) throw createError({ statusCode: 404, statusMessage: 'No avatar' })
  setResponseHeaders(event, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': 'default-src \'none\'; sandbox' })
  return bytes
})
