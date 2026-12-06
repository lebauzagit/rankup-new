<script setup lang="ts">
import * as z from 'zod'
import type { FormSubmitEvent } from '@nuxt/ui'

definePageMeta({ layout: 'auth' })
useSeoMeta({ title: 'Registrarse', robots: 'noindex' })

const sent = ref(false)
const toast = useToast()
const pending = ref(false)
const fields = [{
  name: 'email',
  type: 'email' as const,
  label: 'Correo electrónico',
  autocomplete: 'email',
  required: true
}, {
  name: 'password',
  type: 'password' as const,
  label: 'Contraseña',
  autocomplete: 'new-password',
  required: true
}]
const schema = z.object({
  email: z.email('Introduce un correo válido'),
  password: z.string().min(12, 'Usa al menos 12 caracteres').max(128)
})

async function onSubmit(event: FormSubmitEvent<z.output<typeof schema>>) {
  if (pending.value || sent.value) return
  pending.value = true
  try {
    const result = await $fetch('/api/auth/signup', { method: 'POST', body: event.data })
    if (result.confirmationRequired) {
      toast.add({ title: 'Revisa tu correo para confirmar la cuenta.', color: 'success' })
      sent.value = true
      return
    }
    toast.add({ title: 'Cuenta creada.', color: 'success' })
    await navigateTo('/dashboard')
  } catch (cause) {
    const status = (cause as { statusCode?: number }).statusCode
    if (status === 429) {
      toast.add({ title: 'Demasiados intentos. Espera un momento y vuelve a probar.', color: 'error' })
    } else {
      toast.add({ title: 'No se pudo completar el registro. Revisa tus datos o vuelve a intentarlo.', color: 'error' })
    }
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <UCard
    v-if="sent"
    class="w-full max-w-md"
  >
    <template #header>
      <h1 class="text-xl font-semibold">
        Revisa tu correo
      </h1>
    </template>
    <p class="mb-4">
      Si el registro puede continuar, recibirás un enlace. Ábrelo en este mismo navegador para confirmar tu cuenta.
    </p>
    <UButton
      to="/login"
      variant="ghost"
    >
      Volver al inicio de sesión
    </UButton>
  </UCard>
  <UAuthForm
    v-else
    :fields="fields"
    :schema="schema"
    :loading="pending"
    :submit="{ label: 'Crear cuenta' }"
    title="Crea tu cuenta de RankUp"
    icon="i-lucide-lock"
    @submit="onSubmit"
  >
    <template #description>
      ¿Ya tienes cuenta? <ULink
        to="/login"
        class="text-primary font-medium"
      >Inicia sesión</ULink>.
    </template>
    <template #footer>
      <AuthGoogleButton />
    </template>
  </UAuthForm>
</template>
