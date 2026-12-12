import { report, reportQuery } from '../../../shared/features/ranking/checkpoints'
import { checkpointRpc } from '../../features/ranking/checkpoints'

export default defineEventHandler(async (event) => {
  const query = await getValidatedQuery(event, reportQuery.parse)
  return checkpointRpc(event, 'rankup_checkpoint_report', {
    p_entry: query.entry, p_scope: query.scope, p_mode: query.mode, p_history: query.history ?? null, p_page: query.page
  }, report)
})
