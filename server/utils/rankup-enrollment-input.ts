import * as z from 'zod'
import { studentNameInput as studentName } from './rankup-student-name.ts'

// Accept canonical PostgreSQL identifiers, including deterministic demo UUIDs.
const storedId = z.guid()

export const enrollmentInput = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('request'), classroomId: storedId, studentName }),
  z.strictObject({ action: z.literal('withdraw'), enrollmentId: storedId }),
  z.strictObject({ action: z.literal('add-name'), enrollmentId: storedId, studentName }),
  z.strictObject({
    action: z.literal('decide'),
    enrollmentId: storedId,
    decision: z.enum(['approved', 'rejected']),
    confirmTransfer: z.boolean().optional()
  })
])
