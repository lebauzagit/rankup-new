import { createHmac, timingSafeEqual } from 'node:crypto'

export const recoveryGrantSeconds = 600

function digest(key: string, expires: number, accessToken: string) {
  return createHmac('sha256', key).update(String(expires)).update(':').update(accessToken).digest('hex')
}

export function createRecoveryGrant(key: string, accessToken: string, now = Date.now()) {
  const expires = Math.floor(now / 1000) + recoveryGrantSeconds
  return expires + '.' + digest(key, expires, accessToken)
}

export function validRecoveryGrant(key: string, grant: string | undefined, accessToken: string, now = Date.now()) {
  const [rawExpiry, signature] = grant?.split('.') ?? []
  if (!signature || !/^[a-f0-9]{64}$/.test(signature) || !rawExpiry || !/^\d{1,12}$/.test(rawExpiry)) return false
  const expiry = Number(rawExpiry)
  const clock = Math.floor(now / 1000)
  if (expiry <= clock || expiry > clock + recoveryGrantSeconds) return false
  return timingSafeEqual(Buffer.from(signature, 'hex'), Buffer.from(digest(key, expiry, accessToken), 'hex'))
}
