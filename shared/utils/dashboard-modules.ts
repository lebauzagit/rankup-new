import { homeAccessPaths, type HomeRole } from './dashboard-home.ts'

type DashboardLink = {
  label: string
  icon: string
  to: string
}

type DashboardModuleDefinition = {
  id: string
  label: string
  icon: string
  links: DashboardLink[]
  audience?: HomeRole
}

export type DashboardModule = Omit<DashboardModuleDefinition, 'audience'>

const modules: DashboardModuleDefinition[] = [
  {
    id: 'home',
    label: 'Inicio',
    icon: 'i-lucide-house',
    links: [{ label: 'Inicio', icon: 'i-lucide-house', to: '/dashboard' }]
  },
  {
    id: 'learning',
    label: 'Mi aprendizaje',
    icon: 'i-lucide-graduation-cap',
    audience: 'student',
    links: [
      { label: 'Matrícula', icon: 'i-lucide-school', to: '/enrollment' },
      { label: 'Notas', icon: 'i-lucide-clipboard-check', to: '/grades' }
    ]
  },
  {
    id: 'review',
    label: 'Supervisión',
    icon: 'i-lucide-clipboard-check',
    audience: 'reviewer',
    links: [
      { label: 'Solicitudes de matrícula', icon: 'i-lucide-school', to: '/enrollment' },
      { label: 'Certificar notas', icon: 'i-lucide-clipboard-check', to: '/grades' }
    ]
  },
  {
    id: 'management',
    label: 'Gestión académica',
    icon: 'i-lucide-graduation-cap',
    links: [
      { label: 'Planes académicos', icon: 'i-lucide-calendar-range', to: '/catalog' },
      { label: 'Aulas y supervisores', icon: 'i-lucide-users-round', to: '/classrooms' },
      { label: 'Gestión de supervisores', icon: 'i-lucide-user-round-check', to: '/reviewers' },
      { label: 'Invitaciones generales', icon: 'i-lucide-mail-plus', to: '/account-invitations' }
    ]
  },
  {
    id: 'school-network',
    label: 'Red escolar',
    icon: 'i-lucide-map-pin',
    links: [{ label: 'Escuelas y municipios', icon: 'i-lucide-map-pin', to: '/territorial-catalog' }]
  },
  {
    id: 'rankings',
    label: 'Rankings',
    icon: 'i-lucide-trophy',
    links: [
      { label: 'Ranking oficial', icon: 'i-lucide-trophy', to: '/ranking' },
      { label: 'Publicar ranking escolar', icon: 'i-lucide-megaphone', to: '/school-rankings' },
      { label: 'Vista previa municipal', icon: 'i-lucide-map', to: '/municipal-ranking' }
    ]
  }
]

export function dashboardModules(role?: HomeRole): DashboardModule[] {
  const allowed = homeAccessPaths(role)
  return modules
    .filter(module => !module.audience || module.audience === role)
    .map(({ id, label, icon, links }) => ({ id, label, icon, links: links.filter(link => allowed.includes(link.to)) }))
    .filter(module => module.links.length > 0)
}

export function activeDashboardModule(available: DashboardModule[], path: string): DashboardModule | undefined {
  const normalizedPath = path.replace(/\/+$/, '') || '/'
  return available.find(module => module.links.some(link => link.to === normalizedPath || normalizedPath.startsWith(link.to + '/'))) ?? available[0]
}

export type DashboardTab = { label: string, icon: string, value: string }

const tabbedModules: Partial<Record<HomeRole, string[]>> = {
  student: ['learning'],
  admin: ['home', 'management', 'school-network', 'rankings']
}

export function dashboardTabPanels(role?: HomeRole) {
  const ids = role ? tabbedModules[role] ?? [] : []
  return dashboardModules(role)
    .filter(module => ids.includes(module.id))
    .map(({ id, label, icon, links }) => ({
      id,
      label,
      icon,
      tabs: links.map(({ label, icon, to: value }) => ({ label, icon, value }))
    }))
}

export function activeDashboardTabPanel(panels: ReturnType<typeof dashboardTabPanels>, path: string) {
  const value = path.replace(/\/+$/, '')
  const panel = panels.find(panel => panel.tabs.some(tab => tab.value === value))
  return panel ? { ...panel, value } : undefined
}
