import * as z from 'zod'
import { consentRequest } from '../../../shared/features/ranking/checkpoints'
import { checkpointRpc } from '../../features/ranking/checkpoints'
import { requireRankUpOrigin } from '../../utils/rankup-auth'

export default defineEventHandler(async (event) => {
  requireRankUpOrigin(event)
  const body = await readValidatedBody(event, consentRequest.parse)
  await checkpointRpc(event, 'rankup_checkpoint_consent', {
    p_entry: body.entry, p_scope: body.scope, p_enabled: body.enabled
  }, z.nullish(z.null()))
  return { enabled: body.enabled }
})
