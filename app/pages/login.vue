<script setup lang="ts">
import * as z from 'zod'
import type { FormSubmitEvent } from '@nuxt/ui'

definePageMeta({ layout: 'auth' })
useSeoMeta({ title: 'Iniciar sesión', robots: 'noindex' })

const route = useRoute()
const pending = ref(false)
const error = ref('')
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
  autocomplete: 'current-password',
  required: true
}]
const schema = z.object({
  email: z.email('Introduce un correo válido'),
  password: z.string().min(1, 'Introduce tu contraseña').max(128)
})

async function onSubmit(event: FormSubmitEvent<z.output<typeof schema>>) {
  if (pending.value) return
  pending.value = true
  error.value = ''
  try {
    await $fetch('/api/auth/login', { method: 'POST', body: event.data })
    await navigateTo('/dashboard')
  } catch (cause) {
    const status = (cause as { statusCode?: number }).statusCode
    if (status === 429) {
      error.value = 'Demasiados intentos. Espera un momento y vuelve a probar.'
    } else {
      error.value = 'No pudimos iniciar sesión. Revisa tus datos y confirma tu correo si acabas de registrarte.'
    }
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <UAuthForm
    :fields="fields"
    :schema="schema"
    :loading="pending"
    :submit="{ label: 'Iniciar sesión' }"
    title="Entra a RankUp"
    icon="i-lucide-lock"
    @submit="onSubmit"
  >
    <template #description>
      ¿No tienes cuenta? <ULink
        to="/signup"
        class="text-primary font-medium"
      >Regístrate</ULink>.
    </template>
    <template #footer>
      <ULink
        to="/forgot-password"
        class="mb-3 block text-center text-primary"
      >
        Olvidé mi contraseña
      </ULink>
      <AuthGoogleButton />
    </template>
    <template #validation>
      <UAlert
        v-if="error"
        color="error"
        :title="error"
      />
      <UAlert
        v-else-if="route.query.recovery === 'updated'"
        color="success"
        title="Contraseña actualizada. Ya puedes iniciar sesión."
      />
      <UAlert
        v-else-if="route.query.confirmation === 'failed'"
        color="warning"
        title="No se pudo completar el acceso. Si usaste un enlace por correo, vuelve a abrirlo en el mismo navegador."
      />
    </template>
  </UAuthForm>
</template>
