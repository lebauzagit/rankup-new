<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import type { TableExportColumn, TableFilter } from '~~/shared/utils/table-tools'

import { fetchMunicipalRanking, useMunicipalRankingCatalog } from '../repositories/ranking'

const { data: catalog, status, error, refresh } = useMunicipalRankingCatalog()
const municipalityOptions = computed(() => (catalog.value?.municipalities ?? []).map(item => ({
  label: item.name + ' · ' + item.region_name + ' (' + item.country_code + ')',
  value: item.id
})))
const tabs = [{ label: 'Consulta municipal', value: 'consulta', slot: 'consulta', icon: 'i-lucide-map-pin' }]
const municipality = ref('')
const planIndex = ref('')
const result = shallowRef<{ eligible: number, schools: number, standings: Array<{ position: number, alias: string, score: number }> } | null>(null)
const toast = useToast()
const loading = ref(false)
let request = 0
const scoreFormat = new Intl.NumberFormat('es', { maximumFractionDigits: 2 })

type StandingRow = NonNullable<typeof result.value>['standings'][number]
const filters: TableFilter<StandingRow>[] = [
  { id: 'alias', label: 'Alias', kind: 'text', values: row => [row.alias] },
  { id: 'position', label: 'Posición', kind: 'choice', value: row => String(row.position) },
  { id: 'score', label: 'Puntaje', kind: 'text', values: row => [row.score, scoreFormat.format(row.score)] }
]
const exportColumns: TableExportColumn<StandingRow>[] = [
  { header: 'Posición', value: row => row.position },
  { header: 'Alias', value: row => row.alias },
  { header: 'Puntaje / 100', value: row => row.score }
]

const columns: TableColumn<StandingRow>[] = [
  { accessorKey: 'position', header: 'Puesto' },
  { accessorKey: 'alias', header: 'Alias' },
  { accessorKey: 'score', header: 'Puntuación', meta: { class: { th: 'text-end', td: 'text-end tabular-nums' } } }
]

const plans = computed(() => {
  const schoolIds = new Set(catalog.value?.schools.filter(school => school.municipality_id === municipality.value).map(school => school.id))
  const pairs = new Map<string, { grade: string, period: string }>()
  for (const room of catalog.value?.classrooms ?? []) {
    if (room.school_id && schoolIds.has(room.school_id)) {
      const pair = { grade: room.grade_label, period: room.period_key }
      pairs.set(JSON.stringify(pair), pair)
    }
  }
  return [...pairs.values()].sort((a, b) => a.grade.localeCompare(b.grade, 'es', { numeric: true }) || b.period.localeCompare(a.period))
})
const planOptions = computed(() => plans.value.map((item, index) => ({
  value: String(index),
  label: item.grade + ' · ' + item.period
})))
const plan = computed(() => planIndex.value === '' ? undefined : plans.value[Number(planIndex.value)])
watch(municipality, () => {
  planIndex.value = ''
}, { flush: 'sync' })
watch([municipality, plan], () => {
  request++
  result.value = null
  loading.value = false
}, { flush: 'sync' })

async function preview() {
  if (!plan.value || !municipality.value || loading.value) return
  const current = ++request
  result.value = null
  loading.value = true
  try {
    const response = await fetchMunicipalRanking({ municipality: municipality.value, ...plan.value })
    if (current === request) result.value = response
  } catch {
    if (current === request) toast.add({ title: 'No se pudo consultar la vista previa.', color: 'error' })
  } finally {
    if (current === request) loading.value = false
  }
}
</script>

<template>
  <div class="relative w-full min-w-0">
    <CustomTabs
      default-value="consulta"
      dashboard-aligned
      :items="tabs"
      :ui="{ content: 'w-full min-w-0 space-y-6 px-4 pb-5 sm:px-6' }"
    >
      <template #consulta>
        <p class="text-muted">
          Solo para administradores. Consultar esta vista no publica ni modifica rankings.
        </p>

        <UAlert
          v-if="status === 'pending' || status === 'idle'"
          title="Cargando municipios…"
        />
        <div
          v-else-if="error"
          class="space-y-3"
        >
          <UAlert
            color="error"
            :title="error.statusCode === 403 ? 'No tienes acceso a esta vista.' : 'No se pudo cargar el catálogo.'"
          />
          <UButton
            v-if="error.statusCode !== 403"
            variant="outline"
            @click="refresh()"
          >
            Reintentar
          </UButton>
        </div>
        <UAlert
          v-else-if="!catalog?.municipalities.length"
          title="Aún no hay municipios registrados."
        />
        <UCard v-else>
          <form
            class="space-y-4"
            @submit.prevent="preview"
          >
            <div class="grid gap-4 sm:grid-cols-2">
              <UFormField
                label="Municipio"
                name="municipality"
                class="min-w-0"
              >
                <USelectMenu
                  v-model="municipality"
                  :items="municipalityOptions"
                  value-key="value"
                  placeholder="Selecciona un municipio"
                  class="w-full min-w-0"
                />
              </UFormField>
              <UFormField
                label="Grado y período"
                name="planIndex"
                class="min-w-0"
              >
                <USelect
                  v-model="planIndex"
                  :items="planOptions"
                  :disabled="!plans.length"
                  placeholder="Selecciona un plan"
                  class="w-full min-w-0"
                />
              </UFormField>
            </div>
            <p
              v-if="municipality && !plans.length"
              class="text-sm text-muted"
            >
              No hay aulas vinculadas en este municipio.
            </p>
            <UButton
              type="submit"
              :disabled="!municipality || !plan"
              :loading="loading"
            >
              Ver resultados privados
            </UButton>
          </form>
        </UCard>

        <UCard v-if="result">
          <template #header>
            <h2 class="font-semibold">
              Resultados de la consulta
            </h2>
            <p class="text-sm text-muted">
              Alumnos elegibles: {{ result.eligible }} · Escuelas con alumnos elegibles: {{ result.schools }}
            </p>
          </template>
          <p
            v-if="!result.standings.length"
            class="text-muted"
          >
            Se necesitan al menos dos escuelas con alumnos elegibles y tres alumnos en total para mostrar posiciones.
          </p>
          <div
            v-else
            class="space-y-3"
          >
            <CustomTable
              :data="result.standings"
              :columns="columns"
              :row-label="row => row.alias"
              :filters="filters"
              :export-columns="exportColumns"
              caption="Posiciones de la vista previa municipal"
              title="Posiciones de la vista previa municipal"
              file-name="rankup-vista-previa-municipal"
              :ui="{ th: 'p-2', td: 'p-2 text-default' }"
            >
              <template #score-cell="{ row }">
                {{ scoreFormat.format(row.original.score) }}
              </template>
            </CustomTable>
            <p
              v-if="result.eligible > result.standings.length"
              class="mt-3 text-sm text-muted"
            >
              Se muestran los primeros {{ result.standings.length }} resultados.
            </p>
          </div>
        </UCard>
      </template>
    </CustomTabs>
  </div>
</template>
