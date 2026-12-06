import * as z from 'zod'

// PostgreSQL also stores canonical UUID text from deterministic legacy/demo IDs.
const submissionId = z.guid()

export const gradeReviewDecision = z.discriminatedUnion('status', [
  z.strictObject({ id: submissionId, status: z.literal('certified') }),
  z.strictObject({ id: submissionId, status: z.literal('returned'), reason: z.string().trim().min(1).max(240) })
])
