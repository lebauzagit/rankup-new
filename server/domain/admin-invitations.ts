import * as z from 'zod'

const inviteRequest = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  schoolId: z.uuid().optional()
}).strict()

type InvitationFailure = 'email_exists' | 'rate_limited' | 'unavailable' | 'invalid_school' | 'delivery_failed'
type InvitationError = { error: InvitationFailure }

const failureStatus = {
  email_exists: 409,
  rate_limited: 429,
  unavailable: 503,
  invalid_school: 422,
  delivery_failed: 502
} as const

interface InvitationDependencies {
  validateSchool: (email: string, schoolId: string) => Promise<InvitationFailure | undefined>
  prepare: (email: string) => Promise<{ accountId: string } | InvitationError>
  register: (email: string, schoolId: string, accountId: string) => Promise<InvitationFailure | undefined>
  send: (email: string, redirectTo: string) => Promise<{ sent: true } | InvitationError>
}

export async function createInvitation(allowed: boolean, body: unknown, origin: string, deps: InvitationDependencies) {
  if (!allowed) return { status: 403 } as const
  const parsed = inviteRequest.safeParse(body)
  if (!parsed.success) return { status: 400 } as const

  const { email, schoolId } = parsed.data
  if (schoolId) {
    const invalidSchool = await deps.validateSchool(email, schoolId)
    if (invalidSchool) return { status: failureStatus[invalidSchool] } as const

    // Prepare without mail so the account has its authorized scope before anyone opens the email.
    const prepared = await deps.prepare(email)
    if ('error' in prepared) return { status: failureStatus[prepared.error] } as const

    const registrationFailure = await deps.register(email, schoolId, prepared.accountId)
    if (registrationFailure) return { status: failureStatus[registrationFailure] } as const
  }

  const delivery = await deps.send(email, new URL('/auth/invite', origin).toString())
  if ('error' in delivery) return { status: failureStatus[delivery.error] } as const
  return { status: 200, sent: true, email } as const
}
