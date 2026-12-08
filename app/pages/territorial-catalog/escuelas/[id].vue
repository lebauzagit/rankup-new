<script setup lang="ts">
import { useTerritorialCatalog } from '~/features/territorial-catalog/repositories/territory'
import SchoolDetail from '~/features/territorial-catalog/views/SchoolDetail.vue'

definePageMeta({ layout: 'dashboard', middleware: 'auth', key: route => route.path })
useSeoMeta({ title: 'Detalle de la escuela' })

const catalog = await useTerritorialCatalog()
</script>

<template>
  <SchoolDetail :catalog="catalog" />
</template>
