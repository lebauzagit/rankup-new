<script setup lang="ts">
import SubjectCatalogView from '~/features/academic-plans/views/SubjectCatalogView.vue'

definePageMeta({ layout: 'dashboard', middleware: 'auth' })
useSeoMeta({ title: 'Catálogo de asignaturas' })
</script>

<template>
  <SubjectCatalogView />
</template>
