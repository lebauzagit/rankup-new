<script setup lang="ts">
const enabled = computed(() => String(useRuntimeConfig().public.rankupGoogleEnabled) === 'true')
const pending = ref(false)
const failed = ref(false)

async function signIn() {
  if (pending.value) return
  pending.value = true
  failed.value = false
  try {
    const { url } = await $fetch('/api/auth/google', { method: 'POST' })
    await navigateTo(url, { external: true })
  } catch {
    failed.value = true
    pending.value = false
  }
}
</script>

<template>
  <div v-if="enabled" class="space-y-2">
    <UButton
      type="button"
      variant="outline"
      color="neutral"
      block
      :loading="pending"
      @click="signIn"
    >
      Continuar con Google
    </UButton>
    <UAlert v-if="failed" color="error" title="No se pudo iniciar el acceso con Google. Inténtalo de nuevo." />
  </div>
</template>
