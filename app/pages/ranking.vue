<script setup lang="ts">
import OfficialRankingView from '~/features/ranking/views/OfficialRankingView.vue'

definePageMeta({ layout: 'dashboard', middleware: 'auth' })
useSeoMeta({ title: 'Ranking oficial | RankUp', titleTemplate: '%s', robots: 'noindex' })
</script>

<template>
  <OfficialRankingView />
</template>
