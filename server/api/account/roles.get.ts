import { profileRoleLabels } from '../../../shared/utils/account-settings'
import { requireAccount } from '../../utils/rankup-account-settings'

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { client } = await requireAccount(event)
  const [academic, admin] = await Promise.all([
    client.from('rankup_academic_roles').select('role').maybeSingle(),
    client.rpc('rankup_catalog_allowed')
  ])
  if (academic.error || admin.error) throw createError({ statusCode: 503, statusMessage: 'Account roles unavailable' })
  return { roles: profileRoleLabels(academic.data?.role, admin.data === true), canInvite: admin.data === true }
})
