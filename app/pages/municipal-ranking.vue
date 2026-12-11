<script setup lang="ts">
import MunicipalRankingView from '~/features/ranking/views/MunicipalRankingView.vue'

definePageMeta({ layout: 'dashboard', middleware: 'auth' })
useSeoMeta({ title: 'Vista previa municipal' })
</script>

<template>
  <MunicipalRankingView />
</template>
