<script setup lang="ts">
import EnrollmentView from '~/features/enrollment/views/EnrollmentView.vue'

definePageMeta({ layout: 'dashboard', middleware: 'auth' })
useSeoMeta({ title: 'Vinculación a aulas | RankUp', titleTemplate: '%s', robots: 'noindex' })
</script>

<template>
  <EnrollmentView />
</template>
