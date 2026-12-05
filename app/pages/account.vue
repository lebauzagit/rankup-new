<script setup lang="ts">
definePageMeta({ layout: 'dashboard', middleware: 'auth' })
useSeoMeta({ title: 'Mi cuenta · RankUp', titleTemplate: '%s', robots: 'noindex' })

const account = useState<{ email: string } | null>('rankup-account', () => null)
const pending = ref(false)
const error = ref(false)

async function signOut() {
  if (pending.value) return
  pending.value = true
  error.value = false
  try {
    await $fetch('/api/auth/logout', { method: 'POST' })
    account.value = null
    await navigateTo('/login')
  } catch {
    error.value = true
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <UCard class="w-full max-w-md">
    <template #header>
      <h1 class="text-xl font-semibold">
        Mi cuenta
      </h1>
    </template>
    <p v-if="account" class="mb-4">
      Sesión activa: {{ account.email }}
    </p>
    <UAlert v-if="error" class="mb-4" color="error" title="No se pudo cerrar la sesión. Inténtalo de nuevo." />
    <UButton :loading="pending" @click="signOut">
      Cerrar sesión
    </UButton>
  </UCard>
</template>
