<script setup lang="ts">
import { useTerritorialCatalog } from '~/features/territorial-catalog/repositories/territory'
import TerritorialCatalogView from '~/features/territorial-catalog/views/TerritorialCatalogView.vue'

definePageMeta({ layout: 'dashboard', middleware: 'auth' })
useSeoMeta({ title: 'Escuelas y municipios' })

const catalog = await useTerritorialCatalog()
</script>

<template>
  <TerritorialCatalogView :catalog="catalog" />
</template>
