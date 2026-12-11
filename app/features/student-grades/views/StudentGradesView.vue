<script setup lang="ts">
import GradeReviewWorkspace from '../../grade-review/views/GradeReviewWorkspace.vue'
import { useGradeWorkspace } from '../composables/useGradeWorkspace'

const {
  data, status, error, enrollmentChoice, cycleChoice, cycle, subjects, subject, stateFilter, page,
  visible, matching, summary, selected, dirty, busy, sending, stale, errors, key, state, editable,
  submissions, value, edit, toggle, selectVisible, mutate, reload
} = useGradeWorkspace()
const number = new Intl.NumberFormat('es', { maximumFractionDigits: 2 })
const labels: Record<string, string> = { missing: 'Sin registrar', draft: 'Borrador privado', pending: 'En revisión', certified: 'Certificada', returned: 'Devuelta' }
</script>

<template>
  <GradeReviewWorkspace v-if="data?.isReviewer" />
  <div
    v-else
    class="mx-auto max-w-6xl space-y-6 p-4 sm:p-6"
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
          <div class="flex flex-wrap items-end gap-3">
            <UFormField
              label="Asignatura"
              class="min-w-48 flex-1"
            >
              <USelect
                v-model="subject"
                :items="[{ value: 'all', label: 'Todas las asignaturas' }, ...subjects.map(label => ({ value: label, label }))]"
                class="w-full"
              />
            </UFormField>
            <UFormField
              label="Estado"
              class="min-w-40"
            >
              <USelect
                v-model="stateFilter"
                :items="[{ value: 'all', label: 'Todos' }, { value: 'todo', label: 'Por completar' }, { value: 'pending', label: 'En revisión' }, { value: 'certified', label: 'Certificadas' }, { value: 'returned', label: 'Devueltas' }]"
                class="w-full"
              />
            </UFormField>
          </div>
          <div
            v-if="!data.historical"
            class="mt-4 flex flex-wrap items-center gap-2"
          >
            <UButton
              variant="outline"
              color="neutral"
              :disabled="busy || stale"
              @click="selectVisible"
            >
              Seleccionar visibles
            </UButton>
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
            El envío incluye solo las notas seleccionadas de este ciclo, aunque cambies de página o filtro. Máximo 100 por lote. Guardar conserva los borradores en privado.
          </p>
        </template>
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <caption class="sr-only">
              Evaluaciones del ciclo seleccionado. Las acciones están en la barra superior.
            </caption>
            <thead class="border-b border-default text-left text-muted">
              <tr>
                <th
                  v-if="!data.historical"
                  scope="col"
                  class="p-3"
                >
                  <span class="sr-only">Seleccionar</span>
                </th>
                <th
                  scope="col"
                  class="p-3"
                >
                  Evaluación
                </th><th
                  scope="col"
                  class="p-3"
                >
                  Nota
                </th><th
                  scope="col"
                  class="p-3"
                >
                  Estado
                </th>
              </tr>
            </thead>
            <tbody class="divide-y divide-default">
              <tr
                v-for="exam in visible"
                :key="data.activeId + ':' + exam.id"
              >
                <td
                  v-if="!data.historical"
                  class="p-3 align-top"
                >
                  <UCheckbox
                    :model-value="selected.includes(exam.id)"
                    :aria-label="'Seleccionar ' + exam.subject_label + ' · ' + exam.exam_label"
                    :disabled="busy || !editable(exam.id) || (selected.length >= 100 && !selected.includes(exam.id))"
                    @update:model-value="toggle(exam.id, $event === true)"
                  />
                </td>
                <td class="p-3 align-top">
                  <p class="font-medium">
                    {{ exam.exam_label }}
                  </p><p class="text-xs text-muted">
                    {{ exam.subject_label }}
                  </p><p
                    v-if="state(exam.id) === 'returned'"
                    class="mt-1 text-warning"
                  >
                    {{ submissions.get(exam.id)?.return_reason }}
                  </p>
                </td>
                <td class="p-3 align-top">
                  <UFormField
                    v-if="editable(exam.id)"
                    :name="'score-' + exam.id"
                    :error="errors[key(exam.id)]"
                    :hint="'/ ' + number.format(exam.max_score)"
                  >
                    <UInput
                      :model-value="value(exam.id)"
                      :aria-label="'Nota de ' + exam.subject_label + ' · ' + exam.exam_label"
                      :disabled="sending && selected.includes(exam.id)"
                      inputmode="decimal"
                      autocomplete="off"
                      class="w-28"
                      @update:model-value="edit(exam.id, String($event))"
                    />
                  </UFormField>
                  <span
                    v-else
                    class="whitespace-nowrap font-medium tabular-nums"
                  >{{ number.format(submissions.get(exam.id)?.score ?? 0) }} / {{ number.format(exam.max_score) }}</span>
                </td>
                <td class="p-3 align-top">
                  <UBadge
                    :color="state(exam.id) === 'certified' ? 'success' : state(exam.id) === 'returned' ? 'error' : state(exam.id) === 'pending' ? 'warning' : 'neutral'"
                    variant="soft"
                  >
                    {{ submissions.get(exam.id)?.recognized_from_transfer ? 'Reconocida por traslado' : labels[state(exam.id)] }}
                  </UBadge>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p
          v-if="!matching.length"
          role="status"
          class="p-6 text-muted"
        >
          No hay evaluaciones con estos filtros.
        </p>
        <template #footer>
          <div class="flex flex-wrap items-center justify-between gap-3">
            <p class="text-sm text-muted">
              {{ matching.length }} evaluaciones · 50 por página
            </p><UPagination
              v-model:page="page"
              :total="matching.length"
              :items-per-page="50"
            />
          </div>
        </template>
      </UCard>
    </template>
  </div>
</template>
