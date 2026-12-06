import type { HomeRole } from './dashboard-home.ts'

export const studentLearningTabs = [
  { label: 'Matrícula', value: '/enrollment', icon: 'i-lucide-school' },
  { label: 'Notas', value: '/grades', icon: 'i-lucide-clipboard-check' }
] as const

export type StudentLearningTab = typeof studentLearningTabs[number]['value']

export function studentLearningTab(role: HomeRole | undefined, path: string): StudentLearningTab | undefined {
  if (role !== 'student') return
  const normalizedPath = path.replace(/\/+$/, '')
  return studentLearningTabs.find(tab => tab.value === normalizedPath)?.value
}
