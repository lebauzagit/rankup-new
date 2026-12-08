<script setup lang="ts">
import type { ClassroomCatalog } from '../repositories/classrooms'

type Classroom = NonNullable<ClassroomCatalog['data']['value']>['classrooms'][number]

defineProps<{
  reviewers?: Classroom['reviewers']
  reviewerCount: number
}>()
</script>

<template>
  <UAvatarGroup
    v-if="reviewers?.length"
    as="span"
    role="group"
    :aria-label="reviewers.map(reviewer => reviewer.name || 'Revisor').join(', ')"
    :max="4"
    size="sm"
  >
    <UAvatar
      v-for="reviewer in reviewers"
      :key="reviewer.id"
      :as="{ img: 'img' }"
      :src="reviewer.has_avatar ? '/api/catalog/reviewer-avatar/' + reviewer.id : undefined"
      :alt="reviewer.name || 'Revisor'"
      :title="reviewer.name || 'Revisor'"
      :icon="reviewer.name ? undefined : 'i-lucide-user'"
    />
  </UAvatarGroup>
  <span
    v-else-if="reviewerCount"
    class="text-muted"
  >Avatares no disponibles</span>
  <span
    v-else
    class="text-muted"
  >Sin revisores</span>
</template>
