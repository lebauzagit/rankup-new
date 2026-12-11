<script setup lang="ts">
definePageMeta({ layout: 'dashboard', middleware: 'auth' })
useSeoMeta({ title: 'Invitaciones generales | RankUp', titleTemplate: '%s', robots: 'noindex' })

const { data: roles, status } = useFetch('/api/account/roles', { server: false })
const open = ref(false)
</script>

<template>
  <div class="mx-auto w-full max-w-2xl space-y-4 px-4 pb-6 sm:px-6">
    <p
      v-if="status === 'idle' || status === 'pending'"
      role="status"
    >
      Comprobando permisos…
    </p>
    <UAlert
      v-else-if="!roles?.canInvite"
      color="error"
      title="Solo los administradores pueden enviar invitaciones."
    />
    <UCard v-else>
      <template #header>
        <h2 class="text-lg font-semibold">
          Invitaciones generales
        </h2>
      </template>
      <p class="mb-4 text-sm text-muted">
        Invita a alguien a crear una cuenta sin asignarle un rol. Para invitar a un supervisor, ve a
        <NuxtLink
          to="/reviewers"
          class="text-primary underline"
        >Gestión de supervisores</NuxtLink>.
      </p>
      <UModal
        v-model:open="open"
        title="Invitar a RankUp"
        description="Envía por correo un enlace para activar una cuenta general."
      >
        <UButton
          icon="i-lucide-user-plus"
          label="Invitar cuenta general"
        />
        <template #body>
          <AccountAdminInvitation
            general-only
            @sent="open = false"
          />
        </template>
      </UModal>
    </UCard>
  </div>
</template>
