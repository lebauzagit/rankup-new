<script setup lang="ts">
import type { DropdownMenuItem, NavigationMenuItem } from '@nuxt/ui'
import type { RankUpAccount } from '../../shared/types/account'

const route = useRoute()
const open = ref(false)
const searchOpen = ref(false)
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

const { data: catalogAccess } = useLazyFetch('/api/catalog/access')
const sections = computed(() => [
  { label: 'Inicio', icon: 'i-lucide-house', to: '/dashboard' },
  { label: 'Matrícula', icon: 'i-lucide-school', to: '/enrollment' },
  { label: 'Notas', icon: 'i-lucide-clipboard-check', to: '/grades' },
  { label: 'Ranking oficial', icon: 'i-lucide-trophy', to: '/ranking' },
  ...(catalogAccess.value?.allowed
    ? [
        { label: 'Planes académicos', icon: 'i-lucide-calendar-range', to: '/catalog' },
        { label: 'Aulas y revisores', icon: 'i-lucide-users-round', to: '/classrooms' },
        { label: 'Publicar ranking escolar', icon: 'i-lucide-megaphone', to: '/school-rankings' },
        { label: 'Escuelas y municipios', icon: 'i-lucide-map-pin', to: '/territorial-catalog' },
        { label: 'Vista previa municipal', icon: 'i-lucide-map', to: '/municipal-ranking' }
      ]
    : [])
])
const title = computed(() => route.path === '/account'
  ? 'Mi cuenta'
  : sections.value.find(section => section.to === route.path)?.label ?? 'RankUp')
const links = computed<NavigationMenuItem[]>(() => sections.value.map(section => ({
  ...section,
  exact: true,
  onSelect: () => { open.value = false }
})))
const groups = computed(() => [{ id: 'rankup', label: 'Navegación', items: sections.value }])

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
        <UDashboardSearchButton
          :collapsed="collapsed"
          label="Buscar…"
          aria-label="Buscar en RankUp"
          variant="outline"
          class="mb-2"
          :block="!collapsed"
        />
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

    <ClientOnly>
      <LazyUDashboardSearch
        v-model:open="searchOpen"
        title="Buscar en RankUp"
        placeholder="Buscar una página…"
        :groups="groups"
        :color-mode="false"
      />
    </ClientOnly>

    <UDashboardPanel
      id="rankup-private-panel"
      :ui="route.path === '/account' ? { body: 'pt-0 sm:pt-0' } : undefined"
    >
      <template #header>
        <UDashboardNavbar :title="title">
          <template #leading>
            <UDashboardSidebarCollapse aria-label="Expandir o contraer el menú lateral" />
          </template>
        </UDashboardNavbar>
      </template>
      <template #body>
        <slot />
      </template>
    </UDashboardPanel>
  </UDashboardGroup>
</template>
