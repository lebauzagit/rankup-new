import * as z from 'zod'
import { checkpointAction, preview } from '../../../shared/features/ranking/checkpoints'
import { checkpointRpc } from '../../features/ranking/checkpoints'
import { requireRankUpOrigin } from '../../utils/rankup-auth'

export default defineEventHandler(async (event) => {
  requireRankUpOrigin(event)
  const body = await readValidatedBody(event, checkpointAction.parse)
  const args = { p_action: body.action, p_data: body.data }
  return body.action === 'preview'
    ? checkpointRpc(event, 'rankup_checkpoint_admin', args, preview)
    : checkpointRpc(event, 'rankup_checkpoint_admin', args, z.object({ id: z.guid() }))
})
