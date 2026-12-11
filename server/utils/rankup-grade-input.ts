import * as z from 'zod'

// PostgreSQL stores canonical UUID text, including deterministic QA IDs.
const gradeIds = {
  enrollmentId: z.guid(),
  examId: z.guid()
}

export const gradeDraftInput = z.strictObject({
  ...gradeIds,
  score: z.string().regex(/^[0-9]{1,6}(?:[.][0-9]{1,2})?$/)
})

export const gradeSubmissionInput = z.strictObject(gradeIds)

export const gradeBatchInput = z.strictObject({
  enrollmentId: z.guid(),
  submit: z.boolean(),
  items: z.array(z.strictObject({
    examId: z.guid(),
    score: z.string().regex(/^[0-9]{1,6}(?:[.][0-9]{1,2})?$/)
  })).min(1).max(100).refine(items => new Set(items.map(item => item.examId.toLowerCase())).size === items.length)
})
