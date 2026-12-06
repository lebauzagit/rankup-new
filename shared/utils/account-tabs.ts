export const accountTabs = [
  { label: 'Perfil', value: 'perfil', slot: 'perfil', icon: 'i-lucide-user-round' },
  { label: 'Avatar', value: 'avatar', slot: 'avatar', icon: 'i-lucide-image' },
  { label: 'Datos académicos', value: 'datos-academicos', slot: 'academico', icon: 'i-lucide-graduation-cap' },
  { label: 'Seguridad', value: 'seguridad', slot: 'seguridad', icon: 'i-lucide-lock-keyhole' }
] as const

export type AccountTab = typeof accountTabs[number]['value']

export function accountTabFromHash(hash: string): AccountTab {
  return accountTabs.find(tab => '#' + tab.value === hash)?.value ?? 'perfil'
}

export function accountHashForTab(value: unknown): string | null {
  const tab = accountTabs.find(tab => tab.value === value)
  return tab ? '#' + tab.value : null
}
