<script setup lang="ts">
import { useClassroomCatalog } from '../../features/classrooms/repositories/classrooms'
import ClassroomsList from '../../features/classrooms/views/ClassroomsList.vue'

definePageMeta({ layout: 'dashboard', middleware: 'auth' })
useSeoMeta({ title: 'Aulas y supervisores' })

const catalog = await useClassroomCatalog('list')
</script>

<template>
  <ClassroomsList :catalog="catalog" />
</template>
