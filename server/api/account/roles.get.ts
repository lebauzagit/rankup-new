import { profileRoleLabels } from '../../../shared/utils/account-settings'
import { requireAccount } from '../../utils/rankup-account-settings'
import { rankUpDashboardRole } from '../../utils/rankup-dashboard-role'

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { client } = await requireAccount(event)
  const { academic, administrator, role } = await rankUpDashboardRole(client)
  return { roles: profileRoleLabels(academic, administrator), canInvite: administrator, hasAcademicRole: role === 'student' || role === 'reviewer', homeRole: role }
})
