<script setup lang="ts">
const enabled = computed(() => String(useRuntimeConfig().public.rankupGoogleEnabled) === 'true')
const toast = useToast()
const pending = ref(false)

async function signIn() {
  if (pending.value) return
  pending.value = true
  try {
    const { url } = await $fetch('/api/auth/google', { method: 'POST' })
    await navigateTo(url, { external: true })
  } catch {
    toast.add({ title: 'No se pudo iniciar el acceso con Google. Inténtalo de nuevo.', color: 'error' })
    pending.value = false
  }
}
</script>

<template>
  <div
    v-if="enabled"
    class="space-y-2"
  >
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
  </div>
</template>
