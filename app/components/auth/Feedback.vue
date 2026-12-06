<script setup lang="ts">
const route = useRoute()
const router = useRouter()
const toast = useToast()

onMounted(() => {
  watch(() => route.fullPath, () => {
    const query = { ...route.query }
    if ((route.path === '/login' || route.path === '/dashboard') && query.invitation === 'activated') {
      toast.add({ title: 'Cuenta activada.', color: 'success' })
      delete query.invitation
    } else if (route.path === '/login' && query.confirmation === 'failed') {
      toast.add({
        title: 'No se pudo completar el acceso.',
        description: 'Si usaste un enlace por correo, vuelve a abrirlo en el mismo navegador.',
        color: 'error'
      })
      delete query.confirmation
    } else if (route.path === '/reset-password' && query.recovery === 'failed') {
      // Keep the invalid-link state explicit in the reset page if another session exists.
      toast.add({ title: 'El enlace de recuperación no es válido o ya se usó.', color: 'error' })
      return
    } else {
      return
    }
    void router.replace({ path: route.path, query, hash: route.hash })
  }, { immediate: true })
})
</script>

<template>
  <span hidden />
</template>
