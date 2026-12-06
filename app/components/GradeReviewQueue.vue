<script setup lang="ts">
import type { GradeReviewItem } from '../../shared/types/certification'
import { groupGradeReviews } from '../../shared/utils/grade-review-groups'

const { data, status, error, refresh } = useFetch('/api/grades/review', { server: false })
const selected = ref<GradeReviewItem>()
const decision = ref<'certified' | 'returned'>('certified')
const reason = ref('')
const busy = ref(false)
const open = ref(false)
const notice = ref('')
const failure = ref('')
const number = new Intl.NumberFormat('es', { maximumFractionDigits: 2 })

const pages = ref<GradeReviewItem[]>([])
const nextPage = ref<{ afterDate: string, afterId: string } | null>()
const removed = ref(new Set<string>())
const loadingMore = ref(false)
const pageFailure = ref('')
const nextCursor = computed(() => nextPage.value === undefined ? data.value?.nextCursor : nextPage.value)
const groups = computed(() => groupGradeReviews(
  [...(data.value?.items ?? []), ...pages.value].filter(item => !removed.value.has(item.id))
))

async function refreshQueue() {
  if (loadingMore.value || busy.value) return
  await refresh()
  pages.value = []
  nextPage.value = undefined
  removed.value = new Set()
  pageFailure.value = ''
}

async function loadMore() {
  const cursor = nextCursor.value
  if (!cursor || loadingMore.value || busy.value || status.value === 'pending') return
  loadingMore.value = true
  pageFailure.value = ''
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
    pageFailure.value = 'No se pudieron cargar más notas. Intenta nuevamente.'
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
  if (!item || loadingMore.value || busy.value || (decision.value === 'returned' && !reason.value.trim())) return
  busy.value = true
  notice.value = ''
  failure.value = ''
  try {
    await $fetch('/api/grades/review', {
      method: 'POST',
      body: decision.value === 'returned'
        ? { id: item.id, status: 'returned', reason: reason.value.trim() }
        : { id: item.id, status: 'certified' }
    })
    open.value = false
    notice.value = decision.value === 'returned' ? 'Nota devuelta para corregir.' : 'Nota certificada.'
    removed.value.add(item.id)
  } catch (cause) {
    if ((cause as { statusCode?: number }).statusCode === 404) {
      open.value = false
      failure.value = 'La solicitud ya no está disponible para revisión.'
      removed.value.add(item.id)
    } else {
      failure.value = 'No se pudo guardar la decisión. Intenta nuevamente.'
    }
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <UAlert
    v-if="error"
    color="warning"
    title="No se pudo comprobar la bandeja de revisión."
  />
  <UCard v-if="data?.canReview">
    <template #header>
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h2 class="font-semibold">
          Notas por revisar
        </h2>
        <UButton
          color="neutral"
          variant="outline"
          :loading="status === 'pending'"
          :disabled="loadingMore || busy"
          @click="refreshQueue"
        >
          Actualizar bandeja
        </UButton>
      </div>
    </template>
    <UAlert
      v-if="notice"
      class="mb-3"
      color="success"
      :title="notice"
      role="status"
    />
    <UAlert
      v-if="failure && !open"
      class="mb-3"
      color="error"
      :title="failure"
      role="alert"
    />
    <p v-if="!groups.length">
      {{ nextCursor ? 'Carga más notas para continuar la revisión.' : 'No hay notas pendientes de tus aulas.' }}
    </p>
    <ul
      v-else
      class="space-y-4"
    >
      <li
        v-for="student in groups"
        :key="student.key"
        class="rounded-lg border border-default"
      >
        <div class="flex flex-wrap items-center justify-between gap-2 bg-elevated/50 px-4 py-3">
          <h3 class="font-semibold text-highlighted">
            {{ student.name ?? 'Nombre no registrado' }}
          </h3>
          <UBadge
            color="neutral"
            variant="subtle"
          >
            {{ student.count }} {{ student.count === 1 ? 'nota pendiente' : 'notas pendientes' }}
          </UBadge>
        </div>
        <div
          v-for="group in student.enrollments"
          :key="group.id"
          class="space-y-2 border-t border-default px-4 py-3"
        >
          <div>
            <p class="text-sm font-medium">
              {{ group.enrollment.classroom.school_name }} · {{ group.enrollment.classroom.grade_label }} · {{ group.enrollment.classroom.classroom_label }} · {{ group.enrollment.period_key }}
            </p>
            <p class="break-all text-xs text-muted">
              Referencia de matrícula: {{ group.id }}
            </p>
          </div>
          <ul class="divide-y divide-default">
            <li
              v-for="item in group.items"
              :key="item.id"
              class="flex flex-wrap items-center justify-between gap-2 py-2"
            >
              <p class="text-sm font-medium">
                {{ item.exam?.subject_label }} · {{ item.exam?.exam_label }}: {{ number.format(item.score) }} / {{ number.format(item.max_score) }}
              </p>
              <div class="flex flex-wrap gap-2">
                <UButton
                  size="sm"
                  @click="select(item, 'certified')"
                >
                  Certificar
                </UButton>
                <UButton
                  color="neutral"
                  variant="outline"
                  size="sm"
                  @click="select(item, 'returned')"
                >
                  Devolver
                </UButton>
              </div>
            </li>
          </ul>
        </div>
      </li>
    </ul>
    <UAlert
      v-if="pageFailure"
      class="mt-3"
      color="error"
      :title="pageFailure"
      role="alert"
    />
    <UButton
      v-if="nextCursor"
      class="mt-3"
      color="neutral"
      variant="outline"
      :loading="loadingMore"
      :disabled="busy || status === 'pending'"
      @click="loadMore"
    >
      Cargar más notas
    </UButton>

    <UModal
      v-model:open="open"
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
          <UAlert
            v-if="failure && open"
            color="error"
            :title="failure"
            role="alert"
          />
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
  </UCard>
</template>
