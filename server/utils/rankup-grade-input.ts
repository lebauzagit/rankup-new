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
