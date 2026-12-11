<script setup lang="ts">
import GradeReviewQueue from '~/features/grade-review/views/GradeReviewQueue.vue'
import GradeReviewWorkspace from '~/features/grade-review/views/GradeReviewWorkspace.vue'
import StudentGradesView from '~/features/student-grades/views/StudentGradesView.vue'

definePageMeta({ layout: 'dashboard', middleware: 'auth' })
useSeoMeta({ title: 'Notas | RankUp', titleTemplate: '%s', robots: 'noindex' })
const route = useRoute()
const batchQueue = useTemplateRef('batchQueue')
const studentQueue = useTemplateRef('studentQueue')
const batchBusy = ref(false)
const studentBusy = ref(false)
const panel = ref<string | number>(route.query.alumno ? 'students' : 'batches')
const visitedStudents = ref(!!route.query.alumno)
const reviewerPanel = computed({
  get: () => panel.value,
  set: (value: string | number) => {
    if (batchBusy.value || studentBusy.value) return
    panel.value = value
    if (value === 'students') visitedStudents.value = true
  }
})
watch(() => route.query.alumno, (value) => {
  if (value) reviewerPanel.value = 'students'
})
</script>

<template>
  <StudentGradesView>
    <template #reviewer>
      <CustomTabs
        v-model="reviewerPanel"
        dashboard-aligned
        :unmount-on-hide="false"
        :items="[{ label: 'Certificar selección', value: 'batches', slot: 'batches' }, { label: 'Por alumno', value: 'students', slot: 'students' }]"
      >
        <template #batches>
          <GradeReviewWorkspace
            ref="batchQueue"
            @busy="batchBusy = $event"
            @resolved="studentQueue?.resolve($event)"
          />
        </template><template #students>
          <GradeReviewQueue
            v-if="visitedStudents"
            ref="studentQueue"
            @busy="studentBusy = $event"
            @resolved="batchQueue?.resolve($event)"
          />
        </template>
      </CustomTabs>
    </template>
  </StudentGradesView>
</template>
