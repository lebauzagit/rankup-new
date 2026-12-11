<script setup lang="ts">
import type { TableColumn, TableRow } from '@nuxt/ui'
import type { TableViewContext } from '~~/shared/utils/table-tools'
import { adjacentListItems } from '~~/shared/utils/list-navigation'
import type { GradeReviewItem } from '~~/shared/types/certification'
import { resolveGradeReview } from '~~/shared/utils/grade-review-feedback'
import { groupGradeReviews } from '~~/shared/utils/grade-review-groups'

const { data, status, error, refresh } = useFetch('/api/grades/review', { server: false })
const selected = ref<GradeReviewItem>()
const detail = ref<GradeReviewItem>()
const decision = ref<'certified' | 'returned'>('certified')
const reason = ref('')
const emit = defineEmits<{ busy: [value: boolean], resolved: [ids: string[]] }>()
const busy = ref(false)
watch(busy, value => emit('busy', value), { flush: 'sync' })
const open = ref(false)
const toast = useToast()

watch(error, (cause) => {
  if (cause) toast.add({ title: 'No se pudo comprobar la bandeja de revisión.', color: 'error' })
})
const number = new Intl.NumberFormat('es', { maximumFractionDigits: 2 })

const pages = ref<GradeReviewItem[]>([])
const nextPage = ref<{ afterDate: string, afterId: string } | null>()
const removed = ref(new Set<string>())
const loadingMore = ref(false)
const nextCursor = computed(() => nextPage.value === undefined ? data.value?.nextCursor : nextPage.value)
const groups = computed(() => groupGradeReviews(
  [...(data.value?.items ?? []), ...pages.value].filter(item => !removed.value.has(item.id))
))

const route = useRoute()
type StudentGroup = ReturnType<typeof groupGradeReviews>[number]
const listContext = ref<TableViewContext>({ filters: {}, page: 1 })
const selectedKey = computed(() => typeof route.query.alumno === 'string' ? route.query.alumno : undefined)
watch(selectedKey, () => {
  detail.value = undefined
  selected.value = undefined
  open.value = false
})
const currentStudent = computed(() => groups.value.find(group => group.key === selectedKey.value))
const neighbors = computed(() => {
  const keys = groups.value.map(group => group.key)
  return adjacentListItems(keys, selectedKey.value ?? '', new Set(keys))
})
const crumbs = computed(() => [
  { label: 'Notas por revisar', to: '/grades' },
  { label: currentStudent.value?.name ?? 'Detalle del alumno', active: true }
])
const studentColumns: TableColumn<StudentGroup>[] = [
  { id: 'student', header: 'Alumno' },
  { id: 'classrooms', header: 'Aulas', accessorFn: group => [...new Set(group.enrollments.map(item => item.enrollment.classroom.classroom_label))].join(', ') },
  { accessorKey: 'count', header: 'Notas pendientes' }
]
const gradeColumns: TableColumn<GradeReviewItem>[] = [
  { id: 'subject', header: 'Asignatura', accessorFn: item => item.exam?.subject_label ?? 'Sin asignatura' },
  { id: 'exam', header: 'Evaluación', accessorFn: item => item.exam?.exam_label ?? 'Evaluación no disponible' },
  { id: 'score', header: 'Nota' }
]
function gradeDetail(key: string) {
  return '/grades?alumno=' + encodeURIComponent(key)
}
function openStudent(_: Event, row: TableRow<StudentGroup>) {
  if (!busy.value) void navigateTo(gradeDetail(row.original.key))
}
onBeforeRouteLeave(() => !busy.value)
onBeforeRouteUpdate(() => !busy.value)

async function refreshQueue() {
  if (loadingMore.value || busy.value) return
  await refresh()
  if (error.value) return
  detail.value = undefined
  selected.value = undefined
  open.value = false
  pages.value = []
  nextPage.value = undefined
  removed.value = new Set()
}

async function loadMore() {
  const cursor = nextCursor.value
  if (!cursor || loadingMore.value || busy.value || status.value === 'pending') return
  loadingMore.value = true
  try {
    const page = await $fetch('/api/grades/review', { query: cursor })
    if (!page.canReview) {
      pages.value = []
      nextPage.value = null
      await refresh()
      return
    }
    pages.value.push(...page.items)
    nextPage.value = page.nextCursor
  } catch {
    toast.add({ title: 'No se pudieron cargar más notas. Intenta nuevamente.', color: 'error' })
  } finally {
    loadingMore.value = false
  }
}

function select(item: GradeReviewItem, next: 'certified' | 'returned') {
  selected.value = item
  decision.value = next
  reason.value = ''
  open.value = true
}

async function decide() {
  const item = selected.value
  const choice = decision.value
  const returnReason = reason.value.trim()
  if (!item || loadingMore.value || busy.value || status.value === 'pending' || (choice === 'returned' && !returnReason)) return
  busy.value = true
  try {
    const result = await resolveGradeReview(choice, () => $fetch('/api/grades/review', {
      method: 'POST',
      body: choice === 'returned'
        ? { id: item.id, status: choice, reason: returnReason }
        : { id: item.id, status: choice }
    }))
    if (result.remove) {
      removed.value.add(item.id)
      emit('resolved', [item.id])
      open.value = false
    }
    toast.add(result.toast)
  } finally {
    busy.value = false
  }
}
function resolve(ids: string[]) {
  ids.forEach(id => removed.value.add(id))
  if (selected.value && ids.includes(selected.value.id)) open.value = false
}
defineExpose({ resolve })
</script>

<template>
  <div class="w-full min-w-0">
    <CustomBreadcrumb
      v-if="data?.canReview && selectedKey"
      :items="crumbs"
      :previous-to="neighbors.previous ? gradeDetail(neighbors.previous) : undefined"
      :next-to="neighbors.next ? gradeDetail(neighbors.next) : undefined"
      previous-label="Alumno anterior"
      next-label="Alumno siguiente"
      :busy="busy"
    />
    <CustomTabs
      default-value="notas"
      dashboard-aligned
      :items="[{ label: 'Notas por revisar', value: 'notas', slot: 'notas', icon: 'i-lucide-clipboard-check' }]"
      :ui="{ content: 'w-full min-w-0 space-y-3 px-4 pb-5 sm:px-6' }"
    >
      <template #actions>
        <UTooltip text="Actualizar bandeja">
          <UButton
            icon="i-lucide-refresh-cw"
            aria-label="Actualizar bandeja"
            color="neutral"
            variant="ghost"
            :loading="status === 'pending'"
            :disabled="loadingMore || busy"
            @click="refreshQueue"
          />
        </UTooltip>
      </template>
      <template #notas>
        <p
          v-if="!data && (status === 'idle' || status === 'pending')"
          role="status"
          class="text-muted"
        >
          Cargando notas por revisar…
        </p>
        <UAlert
          v-else-if="error && !data"
          color="error"
          title="No se pudo cargar la bandeja"
          description="Usa Actualizar bandeja para reintentar."
        />
        <UAlert
          v-else-if="!data?.canReview"
          color="warning"
          title="No tienes acceso a la bandeja de revisión."
        />
        <UCard
          v-else-if="!selectedKey"
          :ui="{ body: 'p-0 sm:p-0' }"
        >
          <CustomTable
            v-model:view-context="listContext"
            :data="groups"
            :columns="studentColumns"
            :row-key="group => group.key"
            :on-row-select="openStudent"
            title="Notas por revisar"
            caption="Alumnos con notas pendientes"
            :empty="nextCursor ? 'Carga más notas para continuar.' : 'No hay notas pendientes de tus aulas.'"
            :ui="{ tr: 'data-[selectable=true]:cursor-pointer' }"
            readonly
          >
            <template #student-cell="{ row }">
              <NuxtLink
                :to="gradeDetail(row.original.key)"
                class="font-medium text-primary underline-offset-4 hover:underline"
                @click.stop
              >
                {{ row.original.name ?? 'Nombre no registrado' }}
              </NuxtLink>
            </template>
            <template #count-cell="{ row }">
              <UBadge
                :label="String(row.original.count)"
                color="warning"
                variant="soft"
              />
            </template>
          </CustomTable>
        </UCard>
        <UAlert
          v-else-if="!currentStudent"
          color="neutral"
          title="No quedan notas cargadas de este alumno."
          description="Vuelve al listado o carga más notas."
        />
        <template v-else>
          <h2 class="text-lg font-semibold">
            {{ currentStudent.name ?? 'Nombre no registrado' }}
          </h2>
          <UCard
            v-for="group in currentStudent.enrollments"
            :key="group.id"
            :ui="{ body: 'p-0 sm:p-0' }"
          >
            <CustomTable
              :data="group.items"
              :columns="gradeColumns"
              :row-key="item => item.id"
              :title="[group.enrollment.classroom.school_name, group.enrollment.classroom.grade_label, group.enrollment.classroom.classroom_label, group.enrollment.period_key].join(' · ')"
              caption="Evaluaciones pendientes del aula"
              readonly
            >
              <template #score-cell="{ row }">
                <span class="tabular-nums">{{ number.format(row.original.score) }} / {{ number.format(row.original.max_score) }}</span>
              </template>
              <template #exam-cell="{ row }">
                <a
                  href="#grade-review-detail"
                  class="text-primary underline"
                  @click.prevent="detail = row.original"
                >{{ row.original.exam.exam_label }}</a>
              </template>
            </CustomTable>
          </UCard>
        </template>
        <UCard
          v-if="detail && !removed.has(detail.id)"
          id="grade-review-detail"
        >
          <p>{{ detail.exam.subject_label }} · {{ detail.exam.exam_label }}: {{ number.format(detail.score) }} / {{ number.format(detail.max_score) }}</p><div class="mt-3 flex gap-2">
            <UButton
              icon="i-lucide-check"
              :disabled="busy || loadingMore"
              @click="select(detail, 'certified')"
            >
              Certificar
            </UButton><UButton
              icon="i-lucide-undo-2"
              color="neutral"
              variant="outline"
              :disabled="busy || loadingMore"
              @click="select(detail, 'returned')"
            >
              Devolver
            </UButton>
          </div>
        </UCard>
        <UButton
          v-if="data?.canReview && nextCursor"
          color="neutral"
          variant="outline"
          :loading="loadingMore"
          :disabled="busy || status === 'pending'"
          @click="loadMore"
        >
          Cargar más notas
        </UButton>
      </template>
    </CustomTabs>

    <UModal
      v-model:open="open"
      :dismissible="!busy"
      :close="!busy"
      :title="decision === 'returned' ? 'Devolver nota' : 'Confirmar certificación'"
      :description="selected?.enrollment.student_name ? 'Contrasta el nombre y la nota con el registro del aula.' : 'No hay nombre registrado; verifica la referencia antes de decidir.'"
    >
      <template #body>
        <div class="space-y-3">
          <div
            v-if="selected"
            class="space-y-1"
          >
            <p class="font-semibold">
              {{ selected.enrollment.student_name ?? 'Nombre no registrado' }}
            </p>
            <p class="text-sm text-muted">
              {{ selected.enrollment.classroom.school_name }} · {{ selected.enrollment.classroom.grade_label }} · {{ selected.enrollment.classroom.classroom_label }}
            </p>
            <p>{{ selected.exam?.subject_label }} · {{ selected.exam?.exam_label }}: {{ number.format(selected.score) }} / {{ number.format(selected.max_score) }}</p>
            <p class="break-all text-xs text-muted">
              Referencia: {{ selected.enrollment_id }}
            </p>
          </div>
          <UFormField
            v-if="decision === 'returned'"
            label="Motivo de devolución"
            name="return-reason"
            required
          >
            <UTextarea
              v-model="reason"
              :maxlength="240"
              class="w-full"
            />
          </UFormField>
        </div>
      </template>
      <template #footer>
        <UButton
          color="neutral"
          variant="outline"
          :disabled="busy"
          @click="open = false"
        >
          Cancelar
        </UButton>
        <UButton
          :loading="busy"
          :disabled="decision === 'returned' && !reason.trim()"
          @click="decide"
        >
          {{ decision === 'returned' ? 'Confirmar devolución' : 'Confirmar certificación' }}
        </UButton>
      </template>
    </UModal>
  </div>
</template>
