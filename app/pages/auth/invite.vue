<script setup lang="ts">
import * as z from 'zod'
import type { FormSubmitEvent } from '@nuxt/ui'
import { invitationToken } from '../../../shared/utils/invitation'

definePageMeta({ layout: 'auth' })
useSeoMeta({ title: 'Activa tu cuenta', robots: 'noindex', referrer: 'no-referrer' })

const ready = ref(false)
const token = ref<string | null>(null)
const pending = ref(false)
const error = ref('')
const fields = [
  { name: 'password', type: 'password' as const, label: 'Contraseña nueva', autocomplete: 'new-password', required: true },
  { name: 'confirmation', type: 'password' as const, label: 'Repite la contraseña', autocomplete: 'new-password', required: true }
]
const schema = z.object({
  password: z.string().min(12, 'Usa al menos 12 caracteres').max(128),
  confirmation: z.string()
}).refine(data => data.password === data.confirmation, { path: ['confirmation'], message: 'Las contraseñas no coinciden' })

onMounted(() => {
  token.value = invitationToken(location.hash)
  if (location.hash) history.replaceState(history.state, '', location.pathname)
  ready.value = true
})

async function activate(event: FormSubmitEvent<z.output<typeof schema>>) {
  if (!token.value || pending.value) return
  pending.value = true
  error.value = ''
  try {
    const result = await $fetch('/api/auth/invite', {
      method: 'POST',
      body: { tokenHash: token.value, password: event.data.password }
    })
    token.value = null
    // Reload to clear any cached session from another signed-in account.
    await navigateTo(result.signedIn ? '/dashboard' : '/login', { external: true })
  } catch (cause) {
    const status = (cause as { statusCode?: number }).statusCode
    if (status === 422 || status === 409) token.value = null
    error.value = status === 409
      ? 'Se verificó tu invitación, pero no se pudo guardar la contraseña. Pide ayuda al administrador para establecerla.'
      : status === 422
        ? 'Esta invitación venció, no es válida o ya fue usada. Solicita un enlace nuevo.'
        : 'No se pudo completar la activación. Espera un momento y vuelve a intentarlo.'
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <UAuthForm
    v-if="ready && token"
    :fields="fields"
    :schema="schema"
    :loading="pending"
    :submit="{ label: 'Activar cuenta' }"
    title="Activa tu cuenta"
    description="Crea una contraseña para entrar a RankUp."
    icon="i-lucide-user-check"
    @submit="activate"
  >
    <template #validation>
      <UAlert
        v-if="error"
        color="error"
        :title="error"
      />
    </template>
  </UAuthForm>
  <div
    v-else-if="ready"
    class="space-y-4"
  >
    <h1 class="text-xl font-semibold">
      Activa tu cuenta
    </h1>
    <UAlert
      color="warning"
      :title="error || 'Abre una invitación nueva desde tu correo. Si ya activaste tu cuenta, inicia sesión.'"
    />
    <UButton
      to="/login"
      variant="ghost"
    >
      Ir al inicio de sesión
    </UButton>
  </div>
</template>
