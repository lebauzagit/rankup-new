import * as z from 'zod'

export const studentNameInput = z.string().trim().min(2).max(120)
  .refine(value => !/[\p{Cc}\p{Cf}]/u.test(value))

export function suggestStudentName(metadata: Record<string, unknown>): string {
  for (const field of ['display_name', 'full_name', 'name']) {
    const result = studentNameInput.safeParse(metadata[field])
    if (result.success && !result.data.includes('@')) return result.data
  }
  return ''
}
