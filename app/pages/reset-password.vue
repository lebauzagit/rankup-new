<script setup lang="ts">
import * as z from 'zod'
import type { FormSubmitEvent } from '@nuxt/ui'
import { recoveryPassword } from '../../shared/utils/password-recovery'

definePageMeta({ layout: 'auth' })
useSeoMeta({ title: 'Crea una contraseña nueva', robots: 'noindex', referrer: 'no-referrer' })

const route = useRoute()
const { data, status } = useFetch('/api/auth/recovery/session', { server: false })
const ready = computed(() => route.query.recovery !== 'failed' && data.value?.ready === true)
const invalid = ref(false)
const toast = useToast()
const busy = ref(false)
const fields = [
  { name: 'password', type: 'password' as const, label: 'Contraseña nueva', autocomplete: 'new-password', required: true },
  { name: 'confirmation', type: 'password' as const, label: 'Repite la contraseña', autocomplete: 'new-password', required: true }
]
const schema = recoveryPassword.extend({ confirmation: z.string() })
  .refine(value => value.password === value.confirmation, { path: ['confirmation'], message: 'Las contraseñas no coinciden' })

async function resetPassword(event: FormSubmitEvent<z.output<typeof schema>>) {
  if (!ready.value || invalid.value || busy.value) return
  busy.value = true
  try {
    await $fetch('/api/auth/recovery/password', { method: 'POST', body: { password: event.data.password } })
    toast.add({ title: 'Contraseña actualizada. Ya puedes iniciar sesión.', color: 'success' })
    await navigateTo('/login')
  } catch (cause) {
    const statusCode = (cause as { statusCode?: number }).statusCode
    invalid.value = statusCode === 401
    toast.add({ title: statusCode === 422
      ? 'No se aceptó esa contraseña. Elige otra que no hayas usado antes.'
      : 'No se pudo guardar la contraseña. Inténtalo de nuevo.', color: 'error' })
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <UAuthForm
    v-if="ready && !invalid"
    :fields="fields"
    :schema="schema"
    :loading="busy"
    :submit="{ label: 'Guardar contraseña' }"
    title="Crea una contraseña nueva"
    icon="i-lucide-key-round"
    @submit="resetPassword"
  />
  <div
    v-else
    class="space-y-4"
  >
    <h1 class="text-xl font-semibold">
      Recuperación de contraseña
    </h1>
    <p v-if="route.query.recovery !== 'failed' && (status === 'idle' || status === 'pending')">
      Verificando el enlace…
    </p>
    <template v-else>
      <p>El enlace no es válido aquí. Abre el último correo en el navegador donde lo solicitaste o pide un enlace nuevo.</p>
      <UButton to="/forgot-password">
        Solicitar otro enlace
      </UButton>
    </template>
  </div>
</template>
