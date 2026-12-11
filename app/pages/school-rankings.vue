<script setup lang="ts">
import SchoolRankingView from '~/features/ranking/views/SchoolRankingView.vue'

definePageMeta({ layout: 'dashboard', middleware: 'auth' })
useSeoMeta({ title: 'Publicar ranking escolar', titleTemplate: '%s', robots: 'noindex' })
</script>

<template>
  <SchoolRankingView />
</template>
