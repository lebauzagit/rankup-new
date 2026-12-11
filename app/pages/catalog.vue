<script setup lang="ts">
import AcademicPlansView from '~/features/academic-plans/views/AcademicPlansView.vue'

definePageMeta({ layout: 'dashboard', middleware: 'auth' })
useSeoMeta({ title: 'Planes académicos' })
</script>

<template>
  <AcademicPlansView />
</template>
