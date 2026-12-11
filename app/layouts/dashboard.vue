<script setup lang="ts">
import type { DropdownMenuItem, NavigationMenuItem } from '@nuxt/ui'
import type { RankUpAccount } from '../../shared/types/account'
import { homeAccessPaths } from '../../shared/utils/dashboard-home'

const route = useRoute()
const isClassroomDetail = computed(() => route.path.startsWith('/classrooms/'))
const isReviewerDirectory = computed(() => route.path === '/reviewers' || route.path.startsWith('/reviewers/'))
const isSchoolDetail = computed(() => route.path.startsWith('/territorial-catalog/escuelas/'))
const rankingPaths = new Set(['/ranking', '/municipal-ranking', '/school-rankings'])
const usesAlignedTabs = computed(() => route.path === '/account' || route.path === '/classrooms' || route.path === '/enrollment' || (route.path === '/grades' && profileRoles.value?.homeRole === 'reviewer') || route.path === '/territorial-catalog' || isClassroomDetail.value || isSchoolDetail.value || isReviewerDirectory.value || rankingPaths.has(route.path))
const open = ref(false)
const signingOut = ref(false)
const toast = useToast()
const account = useState<RankUpAccount | null>('rankup-account', () => null)

const accountName = computed(() => account.value?.displayName ?? 'Usuario')
const avatarVersion = useState('rankup-avatar-version', () => 0)
const colorMode = useColorMode()
const themeOptions = [
  { label: 'Sistema', value: 'system', icon: 'i-lucide-monitor' },
  { label: 'Claro', value: 'light', icon: 'i-lucide-sun' },
  { label: 'Oscuro', value: 'dark', icon: 'i-lucide-moon' }
] as const

const { data: profileRoles, refresh: refreshRoles } = useFetch('/api/account/roles', { server: false })
watch(() => route.path, () => {
  void refreshRoles()
})
const sections = computed(() => {
  const role = profileRoles.value?.homeRole
  const access = homeAccessPaths(role)
  return [
    { label: 'Inicio', icon: 'i-lucide-house', to: '/dashboard' },
    { label: 'Escuelas y municipios', icon: 'i-lucide-map-pin', to: '/territorial-catalog' },
    { label: 'Planes académicos', icon: 'i-lucide-calendar-range', to: '/catalog' },
    { label: 'Aulas y supervisores', icon: 'i-lucide-users-round', to: '/classrooms' },
    { label: 'Gestión de supervisores', icon: 'i-lucide-user-round-check', to: '/reviewers' },
    { label: 'Invitaciones generales', icon: 'i-lucide-mail-plus', to: '/account-invitations' },
    { label: role === 'reviewer' ? 'Solicitudes de aula' : 'Mi aula', icon: 'i-lucide-school', to: '/enrollment' },
    { label: role === 'reviewer' ? 'Notas por revisar' : 'Notas', icon: 'i-lucide-clipboard-check', to: '/grades' },
    { label: 'Publicar ranking escolar', icon: 'i-lucide-megaphone', to: '/school-rankings' },
    { label: 'Vista previa municipal', icon: 'i-lucide-map', to: '/municipal-ranking' },
    { label: 'Ranking oficial', icon: 'i-lucide-trophy', to: '/ranking' }
  ].filter(section => access.includes(section.to))
})
const title = computed(() => route.path === '/account'
  ? 'Mi cuenta'
  : route.path === '/academic-subjects'
    ? 'Catálogo de asignaturas'
    : isClassroomDetail.value
      ? 'Detalle del aula'
      : isSchoolDetail.value ? 'Detalle de la escuela' : isReviewerDirectory.value ? 'Gestión de supervisores' : sections.value.find(section => section.to === route.path)?.label ?? 'RankUp')
const links = computed<NavigationMenuItem[]>(() => sections.value.map(section => ({
  ...section,
  exact: section.to !== '/reviewers',
  onSelect: () => { open.value = false }
})))

async function signOut() {
  if (signingOut.value) return
  signingOut.value = true
  try {
    await $fetch('/api/auth/logout', { method: 'POST' })
    account.value = null
    await navigateTo('/login')
  } catch {
    toast.add({ title: 'No se pudo cerrar la sesión', description: 'Inténtalo de nuevo.', color: 'error' })
  } finally {
    signingOut.value = false
  }
}

const accountItems = computed<DropdownMenuItem[][]>(() => [
  [
    {
      label: 'Mi cuenta',
      icon: 'i-lucide-circle-user-round',
      to: '/account',
      onSelect: () => { open.value = false }
    },
    {
      label: 'Editar perfil',
      icon: 'i-lucide-user-pen',
      to: '/account#perfil',
      onSelect: () => { open.value = false }
    },
    {
      label: 'Guía de uso',
      icon: 'i-lucide-book-open',
      to: '/docs/getting-started',
      onSelect: () => { open.value = false }
    },
    {
      label: 'Avatar',
      icon: 'i-lucide-image',
      to: '/account#avatar',
      onSelect: () => { open.value = false }
    },
    {
      label: 'Seguridad',
      icon: 'i-lucide-lock-keyhole',
      to: '/account#seguridad',
      onSelect: () => { open.value = false }
    },
    {
      label: 'Tema',
      icon: 'i-lucide-palette',
      children: themeOptions.map(option => ({
        label: option.label,
        icon: option.icon,
        type: 'checkbox',
        checked: colorMode.preference === option.value,
        onUpdateChecked: () => { colorMode.preference = option.value }
      }))
    }
  ],
  [{
    label: 'Cerrar sesión',
    icon: 'i-lucide-log-out',
    onSelect: signOut
  }]
])
</script>

<template>
  <UDashboardGroup storage-key="rankup-dashboard">
    <UDashboardSidebar
      id="rankup-navigation"
      v-model:open="open"
      collapsible
      :default-size="16"
      :ui="{ header: 'h-(--ui-header-height) border-b border-default' }"
    >
      <template #header="{ collapsed }">
        <NuxtLink
          to="/dashboard"
          aria-label="RankUp, Inicio"
          class="flex min-w-0 items-center gap-2 px-1 font-semibold"
          @click="open = false"
        >
          <UIcon
            name="i-lucide-chart-no-axes-combined"
            class="size-5 shrink-0 text-primary"
          />
          <span v-if="!collapsed">RankUp</span>
        </NuxtLink>
      </template>
      <template #default="{ collapsed }">
        <UNavigationMenu
          aria-label="Navegación privada"
          orientation="vertical"
          :collapsed="collapsed"
          :items="links"
        />
      </template>
      <template #footer="{ collapsed }">
        <UDropdownMenu
          :items="accountItems"
          :content="{ align: 'start', side: 'top' }"
        >
          <UButton
            :key="avatarVersion"
            :avatar="{ as: { img: 'img' }, src: '/api/account/avatar?v=' + avatarVersion, alt: accountName }"
            :trailing-icon="collapsed ? undefined : 'i-lucide-chevrons-up-down'"
            :label="collapsed ? undefined : accountName"
            :aria-label="'Menú de usuario: ' + accountName"
            :title="accountName"
            :ui="{ label: 'min-w-0 flex-1 truncate text-left', trailingIcon: 'ml-auto shrink-0' }"
            color="neutral"
            variant="ghost"
            :block="!collapsed"
            :loading="signingOut"
            class="justify-start"
          />
        </UDropdownMenu>
      </template>
    </UDashboardSidebar>

    <UDashboardPanel
      id="rankup-private-panel"
      :ui="usesAlignedTabs ? { body: 'p-0 sm:p-0 [scrollbar-gutter:stable]' } : undefined"
    >
      <template #header>
        <UDashboardNavbar
          :title="title"
          :ui="usesAlignedTabs ? { root: 'overflow-hidden [scrollbar-gutter:stable]', toggle: '-ms-1.5' } : undefined"
        >
          <template #leading>
            <UDashboardSidebarCollapse
              :class="usesAlignedTabs ? '-ms-1.5' : undefined"
              aria-label="Expandir o contraer el menú lateral"
            />
          </template>
          <template #right>
            <div
              id="rankup-dashboard-page-actions"
              class="flex items-center gap-1"
            />
          </template>
        </UDashboardNavbar>
      </template>
      <template #body>
        <slot />
      </template>
    </UDashboardPanel>
  </UDashboardGroup>
</template>
