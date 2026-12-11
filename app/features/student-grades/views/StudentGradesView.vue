<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import type { TableFilter } from '~~/shared/utils/table-tools'
import type { GradeExam } from '../../../../shared/types/grades'

import { useGradeWorkspace } from '../composables/useGradeWorkspace'

const {
  data, status, error, enrollmentChoice, cycleChoice, cycle,
  cycleExams, summary, selected, dirty, busy, sending, stale, errors, key, state, editable,
  submissions, value, edit, mutate, reload
} = useGradeWorkspace()
const number = new Intl.NumberFormat('es', { maximumFractionDigits: 2 })
const labels: Record<string, string> = { missing: 'Sin registrar', draft: 'Borrador privado', pending: 'En revisión', certified: 'Certificada', returned: 'Devuelta' }
const columns: TableColumn<GradeExam>[] = [{ id: 'exam', header: 'Evaluación' }, { id: 'score', header: 'Nota', meta: { class: { th: 'text-right', td: 'text-right tabular-nums' } } }, { id: 'state', header: 'Estado' }]
const filters: TableFilter<GradeExam>[] = [{ id: 'subject', label: 'Asignatura', kind: 'choice', value: exam => exam.shared_subjects?.join(' · ') ?? exam.subject_label }, { id: 'state', label: 'Estado', kind: 'choice', value: exam => labels[state(exam.id)] ?? state(exam.id) }]
const tableSelection = computed({ get: () => new Set(selected.value), set: (ids: Set<string>) => {
  selected.value = [...ids].slice(0, 100)
} })
</script>

<template>
  <slot
    v-if="data?.isReviewer"
    name="reviewer"
  />
  <div
    v-else
    class="w-full min-w-0 space-y-6 p-4 sm:p-6"
  >
    <header class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 class="text-2xl font-semibold">
          Mis notas
        </h1>
        <p class="mt-2 text-muted">
          Completa un ciclo y certifica sus evaluaciones para empezar a competir.
        </p>
      </div>
      <UButton
        variant="outline"
        color="neutral"
        icon="i-lucide-refresh-cw"
        :loading="status === 'pending'"
        :disabled="busy"
        @click="reload"
      >
        Actualizar estados
      </UButton>
    </header>
    <UAlert
      v-if="error"
      color="error"
      title="No se pudieron actualizar las notas. Tus entradas se conservan."
      description="Si acabas de actualizar la aplicación, comprueba que se aplicaron las migraciones de lotes y ciclos."
    />
    <p
      v-if="!data && (status === 'pending' || status === 'idle')"
      role="status"
    >
      Cargando notas…
    </p>
    <UCard v-if="data && !data.activeId">
      <p class="mb-3">
        Necesitas una matrícula aprobada para registrar notas.
      </p>
      <UButton
        to="/enrollment"
        variant="outline"
      >
        Ir a Matrícula
      </UButton>
    </UCard>
    <template v-if="data?.activeId">
      <UCard>
        <div class="grid min-w-0 gap-4 sm:grid-cols-2">
          <UFormField
            label="Matrícula"
            class="min-w-0"
          >
            <USelectMenu
              v-model="enrollmentChoice"
              :disabled="busy || status === 'pending'"
              :items="data.enrollments.map(item => ({ value: item.id, label: [item.classroom.school_name, item.classroom.grade_label, item.classroom.classroom_label, item.period_key, item.status === 'transferred' ? 'Historial' : ''].filter(Boolean).join(' · ') }))"
              value-key="value"
              :ui="{ value: 'min-w-0 whitespace-normal wrap-anywhere text-start', itemLabel: 'whitespace-normal wrap-anywhere' }"
              class="w-full min-w-0"
            />
          </UFormField>
          <UFormField
            label="Ciclo de evaluación"
            class="min-w-0"
          >
            <USelect
              v-model="cycleChoice"
              :items="[...data.cycles.map(item => ({ value: item.id, label: item.label + (item.closed_at ? ' · Cerrado' : ' · Abierto') })), { value: 'all', label: 'Todo el período' }]"
              class="w-full"
            />
          </UFormField>
        </div>
      </UCard>
      <UAlert
        v-if="data.historical"
        color="info"
        title="Historial del aula anterior"
        description="Solo consulta. Las certificaciones compatibles conservan su reconocimiento por traslado."
      />
      <UCard v-else>
        <template #header>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="font-semibold">
              {{ cycle?.label ?? 'Progreso del período' }}
            </h2>
            <UBadge
              v-if="cycle"
              :color="cycle.closed_at ? 'success' : 'neutral'"
              variant="soft"
            >
              {{ cycle.closed_at ? 'Ciclo cerrado' : 'Ciclo abierto' }}
            </UBadge>
          </div>
        </template>
        <div class="grid grid-cols-3 gap-3">
          <p><strong class="text-xl tabular-nums">{{ summary.certified }}/{{ summary.total }}</strong><span class="block text-sm text-muted">Certificadas</span></p>
          <p><strong class="text-xl tabular-nums">{{ summary.pending }}</strong><span class="block text-sm text-muted">En revisión</span></p>
          <p><strong class="text-xl tabular-nums">{{ summary.total - summary.certified - summary.pending }}</strong><span class="block text-sm text-muted">Por completar</span></p>
        </div>
        <p class="mt-4 text-sm text-muted">
          {{ !cycle ? 'El administrador todavía no ha definido un ciclo para este ranking. La tabla tradicional exige el período completo.' : !cycle.closed_at ? 'Puedes adelantar la captura. Este ciclo participará cuando el administrador lo cierre y publique.' : summary.certified < summary.total ? 'Solo necesitas certificar las evaluaciones de este ciclo. Las de ciclos futuros no te excluyen.' : 'Tienes las evaluaciones del ciclo certificadas. Activa tu participación con alias y consulta su publicación.' }}
        </p>
        <UButton
          v-if="cycle?.closed_at && summary.certified === summary.total"
          to="/ranking"
          variant="link"
          class="mt-2 px-0"
        >
          Ver mi participación en el ranking
        </UButton>
      </UCard>
      <UCard :ui="{ body: 'p-0 sm:p-0', header: 'sticky top-0 z-10 bg-default' }">
        <template #header>
          <div
            v-if="!data.historical"
            class="mt-4 flex flex-wrap items-center gap-2"
          >
            <UButton
              variant="ghost"
              color="neutral"
              :disabled="busy || !selected.length"
              @click="selected = []"
            >
              Limpiar selección
            </UButton>
            <UButton
              icon="i-lucide-save"
              variant="outline"
              :loading="busy && !sending"
              :disabled="busy || stale || !dirty.length"
              @click="mutate(false)"
            >
              Guardar cambios ({{ Math.min(dirty.length, 100) }})
            </UButton>
            <UButton
              icon="i-lucide-send"
              :loading="sending"
              :disabled="busy || stale || !selected.length"
              @click="mutate(true)"
            >
              Enviar seleccionadas ({{ selected.length }})
            </UButton>
          </div>
          <p
            v-if="!data.historical"
            class="mt-2 text-xs text-muted"
          >
            El envío incluye solo las notas seleccionadas del filtro de este ciclo, aunque cambies de página. Máximo 100 por lote. Guardar conserva los borradores en privado.
          </p>
        </template>
        <div class="overflow-x-auto">
          <CustomTable
            v-model:selection="tableSelection"
            :data="cycleExams"
            :filters="filters"
            :columns="columns"
            :row-key="row => row.id"
            :readonly="data.historical"
            :selection-disabled="busy || stale"
            :selectable="exam => editable(exam.id) && (selected.includes(exam.id) || selected.length < 100)"
            :selection-scope="data.activeId + cycleChoice"
            caption="Evaluaciones del ciclo seleccionado"
            empty="No hay evaluaciones con estos filtros."
          >
            <template #exam-cell="{ row }">
              <p class="font-medium">
                {{ row.original.exam_label }}
              </p><p class="text-xs text-muted">
                {{ row.original.shared_subjects?.join(' · ') ?? row.original.subject_label }}
              </p><p
                v-if="state(row.original.id) === 'returned'"
                class="mt-1 text-warning"
              >
                {{ submissions.get(row.original.id)?.return_reason }}
              </p>
            </template>
            <template #score-cell="{ row }">
              <UFormField
                v-if="editable(row.original.id)"
                :name="'score-' + row.original.id"
                :error="errors[key(row.original.id)]"
                :hint="'/ ' + number.format(row.original.max_score)"
              >
                <UInput
                  :model-value="value(row.original.id)"
                  :aria-label="'Nota de ' + row.original.subject_label + ' · ' + row.original.exam_label"
                  :disabled="sending && selected.includes(row.original.id)"
                  inputmode="decimal"
                  autocomplete="off"
                  class="w-28"
                  @update:model-value="edit(row.original.id, String($event))"
                />
              </UFormField>
              <span
                v-else
                class="whitespace-nowrap font-medium tabular-nums"
              >{{ number.format(submissions.get(row.original.id)?.score ?? 0) }} / {{ number.format(row.original.max_score) }}</span>
            </template>
            <template #state-cell="{ row }">
              <UBadge
                :color="state(row.original.id) === 'certified' ? 'success' : state(row.original.id) === 'returned' ? 'error' : state(row.original.id) === 'pending' ? 'warning' : 'neutral'"
                variant="soft"
              >
                {{ submissions.get(row.original.id)?.recognized_from_transfer ? 'Reconocida por traslado' : labels[state(row.original.id)] }}
              </UBadge>
            </template>
          </CustomTable>
        </div>
      </UCard>
    </template>
  </div>
</template>
