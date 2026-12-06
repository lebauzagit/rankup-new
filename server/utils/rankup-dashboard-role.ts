import { resolveHomeRole } from '../../shared/utils/dashboard-home'
import type { requireAccount } from './rankup-account-settings'

export async function rankUpDashboardRole(client: Awaited<ReturnType<typeof requireAccount>>['client']) {
  const [academic, admin] = await Promise.all([
    client.from('rankup_academic_roles').select('role').maybeSingle(),
    client.rpc('rankup_catalog_allowed')
  ])
  if (academic.error || admin.error || typeof admin.data !== 'boolean') {
    throw createError({ statusCode: 503, statusMessage: 'Account roles unavailable' })
  }
  return {
    academic: academic.data?.role,
    administrator: admin.data,
    role: resolveHomeRole(academic.data?.role, admin.data)
  }
}
