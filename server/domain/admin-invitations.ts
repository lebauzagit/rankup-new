import * as z from 'zod'

const inviteRequest = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  schoolId: z.uuid().optional(),
  resendId: z.uuid().optional()
}).strict().refine(body => !body.resendId || !!body.schoolId)

type InvitationFailure = 'email_exists' | 'rate_limited' | 'unavailable' | 'invalid_school' | 'delivery_failed' | 'pending' | 'changed'
type InvitationError = { error: InvitationFailure }

const failureStatus = {
  email_exists: 409,
  pending: 409,
  changed: 409,
  rate_limited: 429,
  unavailable: 503,
  invalid_school: 422,
  delivery_failed: 502
} as const

interface InvitationDependencies {
  claim: (email: string, schoolId: string | null, resendId: string | null) => Promise<{ claimId: string } | InvitationError>
  release: (email: string, claimId: string) => Promise<void>
  prepare: (email: string) => Promise<{ accountId: string } | InvitationError>
  refresh: (email: string, schoolId: string, accountId: string) => Promise<InvitationFailure | undefined>
  register: (email: string, schoolId: string, accountId: string) => Promise<InvitationFailure | undefined>
  send: (email: string, redirectTo: string) => Promise<{ sent: true } | InvitationError>
}

export async function createInvitation(allowed: boolean, body: unknown, origin: string, deps: InvitationDependencies) {
  if (!allowed) return { status: 403 } as const
  const parsed = inviteRequest.safeParse(body)
  if (!parsed.success) return { status: 400 } as const

  const { email, schoolId, resendId } = parsed.data
  const failure = (reason: InvitationFailure) => ({ status: failureStatus[reason], reason })
  const claim = await deps.claim(email, schoolId ?? null, resendId ?? null)
  if ('error' in claim) return failure(claim.error)

  try {
    if (schoolId) {
      // Set the authorized scope before delivery. A resend uses the existing account
      // and leaves token rotation to the actual sending operation.
      const prepared = resendId ? { accountId: resendId } : await deps.prepare(email)
      if ('error' in prepared) return failure(prepared.error)
      const registrationFailure = resendId
        ? await deps.refresh(email, schoolId, resendId)
        : await deps.register(email, schoolId, prepared.accountId)
      if (registrationFailure) return failure(registrationFailure)
    }
    const delivery = await deps.send(email, new URL('/auth/invite', origin).toString())
    if ('error' in delivery) return failure(delivery.error)
    return { status: 200, sent: true, email } as const
  } finally {
    // A transient release failure cannot change the outcome of a delivered email.
    await deps.release(email, claim.claimId).catch(() => {})
  }
}
