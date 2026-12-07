<script setup lang="ts">
import { useClassroomCatalog } from '../../features/classrooms/repositories/classrooms'
import ClassroomDetail from '../../features/classrooms/views/ClassroomDetail.vue'

definePageMeta({ layout: 'dashboard', middleware: 'auth', key: route => route.path })
useSeoMeta({ title: 'Detalle del aula' })

const catalog = await useClassroomCatalog('detail')
</script>

<template>
  <ClassroomDetail :catalog="catalog" />
</template>
