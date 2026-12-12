import * as z from 'zod'
import { checkpointRpc } from '../../features/ranking/checkpoints'
import { requireRankUpOrigin } from '../../utils/rankup-auth'

const correction = z.strictObject({
  original: z.guid(), expected: z.number().nonnegative(), score: z.number().nonnegative(),
  reason: z.string().trim().min(5).max(500), confirmed: z.literal(true)
})

export default defineEventHandler(async (event) => {
  requireRankUpOrigin(event)
  const body = await readValidatedBody(event, correction.parse)
  await checkpointRpc(event, 'rankup_correct_certificate', {
    p_original: body.original, p_expected: body.expected, p_score: body.score, p_reason: body.reason
  }, z.null().optional())
  return { corrected: true }
})
