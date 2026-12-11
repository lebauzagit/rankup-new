<script setup lang="ts">
import SchoolRankingsView from '~/features/ranking/views/SchoolRankingsView.vue'

definePageMeta({ layout: 'dashboard', middleware: 'auth' })
useSeoMeta({ title: 'Publicar ranking escolar', titleTemplate: '%s', robots: 'noindex' })
</script>

<template>
  <SchoolRankingsView />
</template>
