<script setup lang="ts">
import type { RankUpAccount } from '../../shared/types/account'
import { avatarMaxBytes, avatarTypes } from '../../shared/utils/account-settings'
import { accountHashForTab, accountTabFromHash, visibleAccountTabs } from '../../shared/utils/account-tabs'
import StudentAlias from '../features/student-profile/components/StudentAlias.vue'

definePageMeta({ layout: 'dashboard', middleware: 'auth' })
useSeoMeta({ title: 'Mi cuenta · RankUp', titleTemplate: '%s', robots: 'noindex' })

const account = useState<RankUpAccount | null>('rankup-account', () => null)
const { data: profileRoles, status: rolesStatus } = useFetch('/api/account/roles', { server: false })
const profileRoleText = computed(() => {
  if (rolesStatus.value === 'error') return 'No disponible'
  if (!profileRoles.value) return 'Cargando…'
  return profileRoles.value.roles.join(' · ') || 'Sin rol asignado'
})
const avatarVersion = useState('rankup-avatar-version', () => 0)
const toast = useToast()
const name = ref(account.value?.displayName ?? '')
const selectedAvatar = ref<File>()
const profileBusy = ref(false)
const avatarBusy = ref(false)
const passwordBusy = ref(false)
const currentPassword = ref('')
const newPassword = ref('')
const repeatedPassword = ref('')
const passwordsMatch = computed(() => newPassword.value === repeatedPassword.value)

const route = useRoute()
const router = useRouter()
const mounted = ref(false)
const avatarSection = useTemplateRef<HTMLElement>('avatarSection')
const tabs = computed(() => visibleAccountTabs(profileRoles.value?.hasAcademicRole === true))
const activeTab = computed(() => mounted.value ? accountTabFromHash(route.hash, tabs.value) : 'perfil')

onMounted(() => {
  mounted.value = true
})

watch([mounted, () => route.hash], async ([ready, hash]) => {
  if (!ready || hash !== '#avatar') return
  await nextTick()
  if (route.hash !== '#avatar') return
  avatarSection.value?.scrollIntoView({ block: 'start' })
  avatarSection.value?.focus({ preventScroll: true })
}, { flush: 'post' })

function selectTab(value: string | number) {
  const hash = accountHashForTab(value, tabs.value)
  if (hash && hash !== route.hash) {
    void router.replace({ path: route.path, query: route.query, hash })
  }
}

watch(activeTab, (_, previous) => {
  if (previous !== 'seguridad') return
  currentPassword.value = ''
  newPassword.value = ''
  repeatedPassword.value = ''
})

function report(title: string, color: 'success' | 'error') {
  toast.add({ title, color })
}

async function saveName() {
  if (profileBusy.value) return
  profileBusy.value = true
  try {
    const profile = await $fetch('/api/account/profile', { method: 'PATCH', body: { displayName: name.value } })
    if (account.value) account.value = { ...account.value, ...profile }
    name.value = profile.displayName ?? ''
    report('Nombre actualizado.', 'success')
  } catch {
    report('No se pudo guardar el nombre. Escribe entre 2 y 120 caracteres, sin usar el correo.', 'error')
  } finally {
    profileBusy.value = false
  }
}

function chooseAvatar(event: Event) {
  selectedAvatar.value = (event.target as HTMLInputElement).files?.[0]
}

async function saveAvatar() {
  const file = selectedAvatar.value
  if (!file || avatarBusy.value) return
  if (!avatarTypes.some(type => type === file.type) || file.size < 1 || file.size > avatarMaxBytes) {
    report('Elige una imagen PNG, JPG o WebP de hasta 1 MB.', 'error')
    return
  }
  avatarBusy.value = true
  try {
    await $fetch('/api/account/avatar', { method: 'POST', body: file, headers: { 'Content-Type': file.type } })
    avatarVersion.value++
    selectedAvatar.value = undefined
    report('Avatar actualizado.', 'success')
  } catch {
    report('No se pudo guardar el avatar. Revisa el archivo y vuelve a intentar.', 'error')
  } finally {
    avatarBusy.value = false
  }
}

async function changePassword() {
  if (passwordBusy.value || !passwordsMatch.value) return
  passwordBusy.value = true
  try {
    await $fetch('/api/account/password', {
      method: 'PATCH',
      body: { currentPassword: currentPassword.value, newPassword: newPassword.value }
    })
    currentPassword.value = ''
    newPassword.value = ''
    repeatedPassword.value = ''
    report('Contraseña actualizada.', 'success')
  } catch (cause) {
    const error = cause as { statusCode?: number }
    if (error.statusCode === 403) {
      currentPassword.value = ''
      report('No se pudo verificar la contraseña actual.', 'error')
    } else if (error.statusCode === 429) {
      report('Demasiados intentos. Espera antes de volver a probar.', 'error')
    } else {
      report('No se pudo cambiar la contraseña. Verifica que la nueva sea distinta y tenga al menos 12 caracteres.', 'error')
    }
  } finally {
    passwordBusy.value = false
  }
}
</script>

<template>
  <div class="relative w-full min-w-0">
    <span
      v-for="tab in tabs"
      :id="tab.value"
      :key="tab.value"
      class="pointer-events-none absolute inset-s-0 top-0 size-px"
      aria-hidden="true"
    />
    <CustomTabs
      :model-value="activeTab"
      :items="tabs"
      dashboard-aligned
      :ui="{ content: 'mx-auto w-full max-w-2xl px-4 pb-5 sm:px-6' }"
      @update:model-value="selectTab"
    >
      <template #perfil>
        <UCard>
          <template #header>
            <h2 class="text-xl font-semibold">
              Perfil
            </h2>
          </template>
          <p
            v-if="account"
            class="mb-4 break-all text-sm text-muted"
          >
            Correo de la cuenta: {{ account.email }}
          </p>
          <p
            class="mb-4 text-sm text-muted"
            aria-live="polite"
          >
            {{ (profileRoles?.roles.length ?? 0) > 1 ? 'Roles' : 'Rol' }}: <span class="font-medium text-highlighted">{{ profileRoleText }}</span>
          </p>
          <form
            class="space-y-3"
            @submit.prevent="saveName"
          >
            <UFormField
              label="Nombre visible"
              name="display-name"
              required
            >
              <UInput
                v-model="name"
                autocomplete="name"
                :maxlength="120"
                class="w-full"
              />
            </UFormField>
            <UButton
              type="submit"
              :disabled="name.trim().length < 2"
              :loading="profileBusy"
            >
              Guardar nombre
            </UButton>
          </form>
        </UCard>
        <StudentAlias
          v-if="profileRoles?.homeRole === 'student'"
          class="mt-4"
        />
        <section
          id="avatar"
          ref="avatarSection"
          aria-label="Avatar"
          tabindex="-1"
          class="mt-4 scroll-mt-16"
        >
          <UCard>
            <template #header>
              <h2 class="text-lg font-semibold">
                Avatar
              </h2>
            </template>
            <form
              class="space-y-3"
              @submit.prevent="saveAvatar"
            >
              <UAvatar
                :key="avatarVersion"
                :as="{ img: 'img' }"
                :src="'/api/account/avatar?v=' + avatarVersion"
                :alt="account?.displayName ?? 'Usuario'"
                size="2xl"
              />
              <UFormField
                label="Elegir imagen"
                name="avatar-file"
                help="PNG, JPG o WebP de hasta 1 MB. Solo tú puedes ver este avatar."
              >
                <UInput
                  :key="avatarVersion"
                  type="file"
                  :accept="avatarTypes.join(',')"
                  class="w-full"
                  @change="chooseAvatar"
                />
              </UFormField>
              <UButton
                type="submit"
                :disabled="!selectedAvatar"
                :loading="avatarBusy"
              >
                Guardar avatar
              </UButton>
            </form>
          </UCard>
        </section>
      </template>

      <template #academico>
        <AccountAcademicProfile v-if="profileRoles?.hasAcademicRole" />
      </template>

      <template #seguridad>
        <UCard>
          <template #header>
            <h2 class="text-lg font-semibold">
              Seguridad
            </h2>
          </template>
          <form
            v-if="account?.canChangePassword"
            class="space-y-3"
            @submit.prevent="changePassword"
          >
            <UFormField
              label="Contraseña actual"
              name="current-password"
              required
            >
              <UInput
                v-model="currentPassword"
                type="password"
                autocomplete="current-password"
                :maxlength="128"
                class="w-full"
              />
            </UFormField>
            <UFormField
              label="Nueva contraseña"
              name="new-password"
              help="Mínimo 12 caracteres."
              required
            >
              <UInput
                v-model="newPassword"
                type="password"
                autocomplete="new-password"
                :minlength="12"
                :maxlength="128"
                class="w-full"
              />
            </UFormField>
            <UFormField
              label="Confirma la nueva contraseña"
              name="repeat-password"
              :error="repeatedPassword && !passwordsMatch ? 'Las contraseñas no coinciden.' : undefined"
              required
            >
              <UInput
                v-model="repeatedPassword"
                type="password"
                autocomplete="new-password"
                :maxlength="128"
                class="w-full"
              />
            </UFormField>
            <UButton
              type="submit"
              :disabled="!currentPassword || newPassword.length < 12 || !passwordsMatch || currentPassword === newPassword"
              :loading="passwordBusy"
            >
              Cambiar contraseña
            </UButton>
          </form>
          <p
            v-else
            class="text-sm text-muted"
          >
            Esta cuenta no usa una contraseña de RankUp. Si entras con Google, gestiona la contraseña en Google.
          </p>
        </UCard>
      </template>
    </CustomTabs>
  </div>
</template>
