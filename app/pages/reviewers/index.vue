<script setup lang="ts">
import ReviewerDirectoryView from '~/features/reviewer-management/views/ReviewerDirectoryView.vue'

definePageMeta({ layout: 'dashboard', middleware: 'auth' })
useSeoMeta({ title: 'Gestión de supervisores | RankUp', titleTemplate: '%s', robots: 'noindex' })
</script>

<template>
  <ReviewerDirectoryView />
</template>
