<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import type { TableExportColumn, TableFilter } from '~~/shared/utils/table-tools'

import { saveRankingParticipation, useOfficialRanking } from '../repositories/ranking'

const tab = ref<string | number>('results')
const selected = ref<string>()
const toast = useToast()
const busy = ref(false)
const number = new Intl.NumberFormat('es', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const { data, status, error, refresh } = useOfficialRanking(selected)
const tabs = computed(() => [
  { label: 'Resultados', value: 'results', icon: 'i-lucide-trophy', slot: 'results' },
  ...(data.value?.enrollments.length
    ? [{ label: 'Mi participación', value: 'participation', icon: 'i-lucide-user-round', slot: 'participation' }]
    : [])
])
watch(tabs, (items) => {
  if (!items.some(item => item.value === tab.value)) tab.value = 'results'
})

type RankingRow = NonNullable<typeof data.value>['rows'][number]
const filters: TableFilter<RankingRow>[] = [
  { id: 'alias', label: 'Alias', kind: 'text', values: row => [row.alias] },
  { id: 'position', label: 'Posición', kind: 'choice', value: row => String(row.position) },
  { id: 'score', label: 'Puntaje', kind: 'text', values: row => [row.score, number.format(row.score)] }
]
const exportColumns: TableExportColumn<RankingRow>[] = [
  { header: 'Posición', value: row => row.position },
  { header: 'Alias', value: row => row.alias },
  { header: 'Puntaje / 100', value: row => row.score }
]

const columns: TableColumn<RankingRow>[] = [
  { accessorKey: 'position', header: 'Posición' },
  { accessorKey: 'alias', header: 'Alias' },
  { accessorKey: 'score', header: 'Puntaje / 100', meta: { class: { th: 'text-end', td: 'text-end tabular-nums' } } }
]

const choice = computed({
  get: () => selected.value ?? data.value?.board?.id,
  set: (id: string | undefined) => { selected.value = id }
})
const options = computed(() => (data.value?.boards ?? []).map(board => ({
  value: board.id,
  label: [board.school_label, board.grade_label, board.period_key].join(' · ')
})))

async function setParticipation(enrollmentId: string, optedIn: boolean) {
  if (busy.value) return
  busy.value = true
  try {
    await saveRankingParticipation(enrollmentId, optedIn)
    toast.add({ title: optedIn
      ? 'Participación activada. Tu alias aparecerá cuando cumplas los requisitos.'
      : 'Participación desactivada. Tu alias no se mostrará.', color: 'success' })
    await refresh()
  } catch {
    toast.add({ title: 'No se pudo cambiar tu participación. Intenta nuevamente.', color: 'error' })
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="relative w-full min-w-0">
    <div
      v-if="error"
      class="m-4 space-y-2"
    >
      <UAlert
        color="warning"
        title="No se pudo cargar el ranking."
      />
      <UButton
        variant="outline"
        @click="selected = undefined; refresh()"
      >
        Volver a cargar
      </UButton>
    </div>
    <p
      v-else-if="status === 'pending' || status === 'idle'"
      role="status"
      class="m-4 text-muted"
    >
      Cargando ranking…
    </p>
    <CustomTabs
      v-else-if="data"
      v-model="tab"
      dashboard-aligned
      :items="tabs"
      :ui="{ content: 'w-full min-w-0 px-4 pb-5 sm:px-6' }"
    >
      <template #results>
        <p class="mb-4 text-muted">
          Compara resultados de la misma escuela, grado y período. Para aparecer, debes participar voluntariamente y tener certificadas todas las evaluaciones previstas.
        </p>
        <UCard>
          <template #header>
            <h2 class="font-semibold">
              Tabla por escuela
            </h2>
          </template>
          <div
            v-if="options.length"
            class="space-y-4"
          >
            <UFormField
              label="Escuela, grado y período"
              name="board"
            >
              <USelectMenu
                v-model="choice"
                :items="options"
                value-key="value"
                class="w-full"
              />
            </UFormField>
            <p
              v-if="data.moreBoards"
              class="text-sm text-muted"
            >
              Se muestran las primeras 100 tablas.
            </p>
            <UBadge
              v-if="data.board?.is_demo"
              color="neutral"
              variant="subtle"
            >
              Datos ficticios
            </UBadge>
            <p
              v-if="!data.rows.length"
              class="text-muted"
            >
              Todavía no hay resultados que se puedan mostrar.
            </p>
            <CustomTable
              v-else
              :data="data.rows"
              :columns="columns"
              :row-key="row => row.alias"
              :row-label="row => row.alias"
              :filters="filters"
              :export-columns="exportColumns"
              :selection-scope="data.board?.id"
              caption="Posiciones por alias"
              title="Posiciones por alias"
              file-name="rankup-ranking-escolar"
              :ui="{ th: 'p-2', td: 'p-2 text-default' }"
            >
              <template #score-cell="{ row }">
                {{ number.format(row.original.score) }}
              </template>
            </CustomTable>
            <p
              v-if="data.rows.length === 100"
              class="text-sm text-muted"
            >
              Se muestran hasta 100 resultados.
            </p>
          </div>
          <p
            v-else
            class="text-muted"
          >
            No hay tablas habilitadas para consultar.
          </p>
        </UCard>
      </template>
      <template #participation>
        <UCard v-if="data.enrollments.length">
          <template #header>
            <h2 class="font-semibold">
              Mi participación
            </h2>
          </template>
          <p class="mb-3 text-sm text-muted">
            La participación se activa por matrícula. RankUp genera tu alias, sin usar tu nombre ni tu correo. Puedes retirarlo cuando quieras.
          </p>
          <ul class="divide-y divide-default">
            <li
              v-for="item in data.enrollments"
              :key="item.id"
              class="flex flex-wrap items-center justify-between gap-3 py-3"
            >
              <div>
                <p class="font-medium">
                  {{ item.classroom.school_name }} · {{ item.classroom.grade_label }} · {{ item.classroom.classroom_label }}
                </p>
                <p class="text-sm text-muted">
                  {{ item.period_key }} · {{ item.preference?.alias ?? 'Sin alias asignado' }}
                </p>
              </div>
              <UButton
                :color="item.preference?.opted_in ? 'neutral' : 'primary'"
                :variant="item.preference?.opted_in ? 'outline' : 'solid'"
                :disabled="busy"
                @click="setParticipation(item.id, !item.preference?.opted_in)"
              >
                {{ item.preference?.opted_in ? 'Retirar mi alias' : 'Participar con alias' }}
              </UButton>
            </li>
          </ul>
        </UCard>
      </template>
    </CustomTabs>
  </div>
</template>
