<script setup lang="ts">
import type { GradeReviewItem } from '../../../../shared/types/certification'
import type { RankingCycle } from '../../../../shared/features/ranking/types'

interface Queue { canReview: boolean, items: GradeReviewItem[], nextCursor: { afterDate: string, afterId: string } | null, cycles: RankingCycle[] }
const { data, status, error, refresh } = useFetch<Queue>('/api/grades/review', { server: false })
const extra = ref<GradeReviewItem[]>([])
const cursor = ref<Queue['nextCursor']>()
const removed = ref(new Set<string>())
const selected = ref<string[]>([])
const busy = ref(false)
const loadingMore = ref(false)
const confirm = ref(false)
const confirmationIds = ref<string[]>([])
const reason = ref('')
const query = ref('')
const cycleId = ref('all')
const subject = ref('all')
const stale = ref(false)
const toast = useToast()
const number = new Intl.NumberFormat('es', { maximumFractionDigits: 2 })
const nextCursor = computed(() => cursor.value === undefined ? data.value?.nextCursor : cursor.value)
const items = computed(() => [...new Map([...(data.value?.items ?? []), ...extra.value].filter(item => !removed.value.has(item.id)).map(item => [item.id, item])).values()])
const subjects = computed(() => [...new Set(items.value.map(item => item.exam.subject_label))])
const visible = computed(() => {
  const cycle = data.value?.cycles.find(item => item.id === cycleId.value)
  const needle = query.value.trim().toLocaleLowerCase('es')
  return items.value.filter(item => (!cycle || (cycle.exam_ids.includes(item.exam_id) && (!cycle.classroom_ids || cycle.classroom_ids.includes(item.enrollment.classroom_id ?? ''))))
    && (subject.value === 'all' || item.exam.subject_label === subject.value)
    && (!needle || [item.enrollment.student_name, item.enrollment.classroom.classroom_label, item.enrollment.classroom.school_name, item.exam.exam_label].join(' ').toLocaleLowerCase('es').includes(needle)))
})
const selectedItems = computed(() => items.value.filter(item => selected.value.includes(item.id)))
const confirmationItems = computed(() => items.value.filter(item => confirmationIds.value.includes(item.id)))

function toggle(id: string, checked: boolean) {
  if (checked && !selected.value.includes(id) && selected.value.length < 100) selected.value.push(id)
  if (!checked) selected.value = selected.value.filter(value => value !== id)
}
async function reload() {
  if (busy.value || loadingMore.value) return
  await refresh()
  if (error.value) return
  extra.value = []
  cursor.value = undefined
  removed.value = new Set()
  selected.value = []
  stale.value = false
}
async function loadMore() {
  if (!nextCursor.value || loadingMore.value || busy.value) return
  loadingMore.value = true
  try {
    const page = await $fetch<Queue>('/api/grades/review', { query: nextCursor.value })
    extra.value.push(...page.items)
    cursor.value = page.nextCursor
  } catch {
    toast.add({ title: 'No se pudieron cargar más notas.', color: 'error' })
  } finally {
    loadingMore.value = false
  }
}
function prepareCertification() {
  confirmationIds.value = [...selected.value]
  confirm.value = true
}
async function decide(choice: 'certified' | 'returned') {
  const ids = choice === 'certified' ? [...confirmationIds.value] : [...selected.value]
  if (busy.value || stale.value || !ids.length || (choice === 'returned' && !reason.value.trim())) return
  busy.value = true
  try {
    const body = choice === 'certified' ? { ids, status: choice } : { ids, status: choice, reason: reason.value.trim() }
    const response = await $fetch('/api/grades/review-batch', { method: 'POST', body })
    response.ids.forEach(id => removed.value.add(id))
    selected.value = selected.value.filter(id => !response.ids.includes(id))
    confirm.value = false
    reason.value = ''
    toast.add({ title: response.ids.length + (choice === 'certified' ? ' notas certificadas.' : ' notas devueltas para corregir.'), color: 'success' })
  } catch (cause) {
    stale.value = (cause as { statusCode?: number }).statusCode === 409
    toast.add({ title: stale.value ? 'La selección cambió. No se aplicó ninguna decisión; actualiza la bandeja.' : 'No se confirmó la decisión. Conservamos la selección para reintentar.', color: 'error' })
  } finally { busy.value = false }
}
</script>

<template>
  <div class="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
    <header class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 class="text-2xl font-semibold">
          Certificación de notas
        </h1><p class="mt-2 text-muted">
          Contrasta las notas con el registro del aula y resuelve la selección en una sola operación.
        </p>
      </div>
      <UButton
        color="neutral"
        variant="outline"
        icon="i-lucide-refresh-cw"
        :loading="status === 'pending'"
        :disabled="busy || loadingMore"
        @click="reload"
      >
        Actualizar bandeja
      </UButton>
    </header>
    <UAlert
      v-if="error"
      color="error"
      title="No se pudo actualizar la bandeja."
    />
    <p
      v-if="!data && status === 'pending'"
      role="status"
    >
      Cargando solicitudes…
    </p>
    <UAlert
      v-if="data && !data.canReview"
      color="warning"
      title="No tienes aulas asignadas para certificar."
    />
    <template v-if="data?.canReview">
      <UCard>
        <div class="grid gap-3 sm:grid-cols-3">
          <UFormField label="Alumno, aula o evaluación">
            <UInput
              v-model="query"
              icon="i-lucide-search"
              class="w-full"
            />
          </UFormField>
          <UFormField label="Ciclo">
            <USelect
              v-model="cycleId"
              :items="[{ label: 'Todos los ciclos', value: 'all' }, ...data.cycles.map(item => ({ label: [item.school_label, item.label].filter(Boolean).join(' · '), value: item.id }))]"
              class="w-full"
            />
          </UFormField>
          <UFormField label="Asignatura">
            <USelect
              v-model="subject"
              :items="[{ label: 'Todas', value: 'all' }, ...subjects.map(label => ({ label, value: label }))]"
              class="w-full"
            />
          </UFormField>
        </div>
      </UCard>
      <UCard :ui="{ body: 'p-0 sm:p-0', header: 'sticky top-0 z-10 bg-default' }">
        <template #header>
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 class="font-semibold">
                Pendientes de tus aulas
              </h2><p class="text-sm text-muted">
                {{ items.length }} cargadas · {{ selected.length }} seleccionadas. Carga más para ampliar la búsqueda.
              </p>
            </div>
            <div class="flex flex-wrap gap-2">
              <UButton
                variant="outline"
                color="neutral"
                :disabled="busy"
                @click="selected = [...new Set([...selected, ...visible.map(item => item.id)])].slice(0, 100)"
              >
                Seleccionar visibles
              </UButton>
              <UButton
                :disabled="busy || stale || !selected.length"
                @click="prepareCertification"
              >
                Certificar selección ({{ selected.length }})
              </UButton>
              <UButton
                variant="ghost"
                color="neutral"
                :disabled="busy || !selected.length"
                @click="selected = []"
              >
                Limpiar selección
              </UButton>
            </div>
          </div>
        </template>
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <caption class="sr-only">
              Notas pendientes. Selecciona las notas y usa el panel de revisión fuera de la tabla.
            </caption>
            <thead class="border-b border-default text-left text-muted">
              <tr>
                <th
                  scope="col"
                  class="p-3"
                >
                  <span class="sr-only">Seleccionar</span>
                </th><th
                  scope="col"
                  class="p-3"
                >
                  Alumno y aula
                </th><th
                  scope="col"
                  class="p-3"
                >
                  Evaluación
                </th><th
                  scope="col"
                  class="p-3"
                >
                  Nota
                </th>
              </tr>
            </thead>
            <tbody class="divide-y divide-default">
              <tr
                v-for="item in visible"
                :key="item.id"
              >
                <td class="p-3 align-top">
                  <UCheckbox
                    :model-value="selected.includes(item.id)"
                    :disabled="busy || (selected.length >= 100 && !selected.includes(item.id))"
                    :aria-label="'Seleccionar ' + (item.enrollment.student_name ?? item.enrollment_id) + ' · ' + item.exam.exam_label"
                    @update:model-value="toggle(item.id, $event === true)"
                  />
                </td>
                <td class="p-3 align-top">
                  <p class="font-medium">
                    {{ item.enrollment.student_name ?? 'Nombre no registrado' }}
                  </p><p class="text-xs text-muted">
                    {{ item.enrollment.classroom.school_name }} · {{ item.enrollment.classroom.classroom_label }} · {{ item.enrollment.period_key }}
                  </p><p class="text-xs text-muted">
                    Referencia: {{ item.enrollment_id }}
                  </p>
                </td>
                <td class="p-3 align-top">
                  <p>{{ item.exam.subject_label }} · {{ item.exam.exam_label }}</p><p
                    v-if="item.submitted_at"
                    class="text-xs text-muted"
                  >
                    Enviada: {{ new Date(item.submitted_at).toLocaleDateString('es') }}
                  </p>
                </td>
                <td class="p-3 align-top font-medium whitespace-nowrap tabular-nums">
                  {{ number.format(item.score) }} / {{ number.format(item.max_score) }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p
          v-if="!visible.length"
          role="status"
          class="p-6 text-muted"
        >
          No hay pendientes cargados con estos filtros.
        </p>
        <template #footer>
          <UButton
            v-if="nextCursor"
            variant="outline"
            color="neutral"
            :loading="loadingMore"
            :disabled="busy"
            @click="loadMore"
          >
            Cargar más notas
          </UButton><p
            v-else
            class="text-sm text-muted"
          >
            Se han cargado todos los pendientes disponibles.
          </p>
        </template>
      </UCard>
      <UCard v-if="selectedItems.length">
        <template #header>
          <h2 class="font-semibold">
            Revisar selección · {{ selectedItems.length }} notas
          </h2>
        </template>
        <p class="mb-4 text-sm text-muted">
          La selección puede incluir notas fuera de los filtros actuales. Cada certificación conserva autor y fecha; las notas certificadas no se editan desde este flujo.
        </p>
        <ul class="mb-4 max-h-48 space-y-1 overflow-y-auto text-sm">
          <li
            v-for="item in selectedItems"
            :key="item.id"
          >
            {{ item.enrollment.student_name ?? 'Nombre no registrado' }} · {{ item.exam.subject_label }} · {{ item.exam.exam_label }}: {{ number.format(item.score) }}/{{ number.format(item.max_score) }}
            <p class="text-xs text-muted">
              {{ item.enrollment.classroom.school_name }} · {{ item.enrollment.classroom.grade_label }} · {{ item.enrollment.classroom.classroom_label }} · {{ item.enrollment.period_key }} · Referencia: {{ item.enrollment_id }}
            </p>
          </li>
        </ul>
        <UButton
          icon="i-lucide-badge-check"
          :disabled="busy || stale"
          @click="prepareCertification"
        >
          Certificar selección
        </UButton>
        <div class="mt-5 space-y-3 border-t border-default pt-4">
          <UFormField
            label="Motivo para devolver la selección"
            hint="Se aplica a todas las notas seleccionadas."
          >
            <UTextarea
              v-model="reason"
              :maxlength="240"
              :disabled="busy"
              class="w-full"
            />
          </UFormField>
          <UButton
            color="neutral"
            variant="outline"
            :loading="busy && !confirm"
            :disabled="busy || stale || !reason.trim()"
            @click="decide('returned')"
          >
            Devolver para corregir
          </UButton>
        </div>
      </UCard>
    </template>
    <UModal
      v-model:open="confirm"
      title="Confirmar certificación"
      :description="'Se certificarán ' + confirmationItems.length + ' notas. Comprueba la selección contra el registro del aula.'"
      :dismissible="!busy"
      :close="!busy"
    >
      <template #body>
        <ul class="space-y-2 text-sm">
          <li
            v-for="item in confirmationItems"
            :key="item.id"
          >
            {{ item.enrollment.student_name ?? 'Nombre no registrado' }} · {{ item.exam.subject_label }} · {{ item.exam.exam_label }}: {{ number.format(item.score) }}/{{ number.format(item.max_score) }}
            <p class="text-xs text-muted">
              {{ item.enrollment.classroom.school_name }} · {{ item.enrollment.classroom.grade_label }} · {{ item.enrollment.classroom.classroom_label }} · {{ item.enrollment.period_key }} · Referencia: {{ item.enrollment_id }}
            </p>
          </li>
        </ul>
      </template>
      <template #footer>
        <div class="flex w-full justify-end gap-2">
          <UButton
            color="neutral"
            variant="outline"
            :disabled="busy"
            @click="confirm = false"
          >
            Cancelar
          </UButton><UButton
            :loading="busy"
            :disabled="busy || stale"
            @click="decide('certified')"
          >
            Certificar {{ confirmationItems.length }} notas
          </UButton>
        </div>
      </template>
    </UModal>
  </div>
</template>
