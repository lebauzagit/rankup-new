import { rankUpRecovery, recoveryUser } from '../../../utils/rankup-recovery'

export default defineEventHandler(async (event) => {
  const auth = rankUpRecovery(event)
  return { ready: !!await recoveryUser(event, auth) }
})
