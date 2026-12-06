<script setup lang="ts">
import type { FormSubmitEvent } from '@nuxt/ui'
import { recoveryRequest } from '../../shared/utils/password-recovery'

definePageMeta({ layout: 'auth' })
useSeoMeta({ title: 'Recupera tu contraseña', robots: 'noindex' })

const sent = ref(false)
const busy = ref(false)
const error = ref(false)
const fields = [{ name: 'email', type: 'email' as const, label: 'Correo electrónico', autocomplete: 'email', required: true }]

async function requestReset(event: FormSubmitEvent<{ email: string }>) {
  if (busy.value) return
  busy.value = true
  error.value = false
  try {
    await $fetch('/api/auth/recovery/request', { method: 'POST', body: event.data })
    sent.value = true
  } catch {
    error.value = true
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div
    v-if="sent"
    class="space-y-4"
  >
    <h1 class="text-xl font-semibold">
      Revisa tu correo
    </h1>
    <p>Si esa cuenta puede recuperar su contraseña, recibirás un enlace. Ábrelo en el mismo navegador donde lo solicitaste.</p>
    <ULink to="/login">
      Volver a iniciar sesión
    </ULink>
  </div>
  <UAuthForm
    v-else
    :fields="fields"
    :schema="recoveryRequest"
    :loading="busy"
    :submit="{ label: 'Enviar enlace' }"
    title="Recupera tu contraseña"
    icon="i-lucide-key-round"
    @submit="requestReset"
  >
    <template #validation>
      <UAlert
        v-if="error"
        color="error"
        title="No se pudo solicitar el enlace. Inténtalo de nuevo."
      />
    </template>
    <template #footer>
      <ULink to="/login">
        Volver a iniciar sesión
      </ULink>
    </template>
  </UAuthForm>
</template>
