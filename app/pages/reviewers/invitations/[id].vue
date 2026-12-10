<script setup lang="ts">
import PendingReviewerInvitations from '~/features/reviewer-management/views/PendingReviewerInvitations.vue'

definePageMeta({ layout: 'dashboard', middleware: 'auth' })
useSeoMeta({ title: 'Ficha de invitación | RankUp', titleTemplate: '%s', robots: 'noindex' })

const route = useRoute()
const schoolId = computed(() => typeof route.query.escuela === 'string' ? route.query.escuela : '')
const invitationId = computed(() => String(route.params.id))
</script>

<template>
  <PendingReviewerInvitations
    v-if="schoolId"
    :key="schoolId + ':' + invitationId"
    :school-id="schoolId"
    :invitation-id="invitationId"
  />
  <div
    v-else
    class="space-y-4 p-4 sm:p-6"
  >
    <UAlert
      color="neutral"
      title="Falta la escuela de esta invitación."
    />
    <UButton
      to="/reviewers"
      label="Ir a Gestión de supervisores"
      variant="outline"
    />
  </div>
</template>
