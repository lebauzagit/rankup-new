import * as z from 'zod'

export const studentAliasSchema = z.strictObject({
  alias: z.string().trim().min(3).max(40).regex(/^[\p{L}\p{N}][\p{L}\p{N} ._-]*$/u)
})
