<script setup lang="ts">
import StudentGradesView from '~/features/student-grades/views/StudentGradesView.vue'

definePageMeta({ layout: 'dashboard', middleware: 'auth' })
useSeoMeta({ title: 'Notas | RankUp', titleTemplate: '%s', robots: 'noindex' })
</script>

<template>
  <StudentGradesView />
</template>
