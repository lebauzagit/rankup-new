import * as z from 'zod'

export const avatarMaxBytes = 1024 * 1024
export const avatarTypes = ['image/png', 'image/jpeg', 'image/webp'] as const

export function avatarType(bytes: Uint8Array): typeof avatarTypes[number] | null {
  if (bytes.length >= 8 && [137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => value === bytes[index])) return 'image/png'
  if (bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'image/jpeg'
  if (bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF'
    && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP') return 'image/webp'
  return null
}

export const changePasswordInput = z.strictObject({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(12).max(128)
}).refine(input => input.newPassword !== input.currentPassword)

export function profileRoleLabels(academicRole: unknown, catalogAdmin: boolean): string[] {
  const roles: string[] = []
  if (catalogAdmin) roles.push('Administrador')
  if (academicRole === 'student') roles.push('Alumno')
  if (academicRole === 'reviewer') roles.push('Supervisor')
  return roles
}
