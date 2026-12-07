<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'

definePageMeta({ layout: 'dashboard', middleware: 'auth' })

const { data: catalog, status, error, refresh } = useLazyFetch('/api/catalog/territory', { server: false })
const municipality = ref('')
const planIndex = ref('')
const result = shallowRef<{ eligible: number, schools: number, standings: Array<{ position: number, alias: string, score: number }> } | null>(null)
const toast = useToast()
const loading = ref(false)
let request = 0
const scoreFormat = new Intl.NumberFormat('es', { maximumFractionDigits: 2 })

type StandingRow = NonNullable<typeof result.value>['standings'][number] & { key: string }
const standingRows = computed<StandingRow[]>(() => (result.value?.standings ?? []).map((row, index) => ({ ...row, key: String(index) })))
const { query, visibleRows, selectedCount, selectionColumn, clearSelection, downloadCsv } = useRankUpTable<StandingRow>({
  rows: () => standingRows.value,
  rowKey: row => row.key,
  rowLabel: row => row.alias + ', posición ' + row.position,
  searchCells: row => [row.position, row.alias, row.score, scoreFormat.format(row.score)],
  exportColumns: [
    { header: 'Posición', value: row => row.position },
    { header: 'Alias', value: row => row.alias },
    { header: 'Puntaje / 100', value: row => row.score }
  ],
  fileName: 'rankup-vista-previa-municipal'
})

const columns: TableColumn<StandingRow>[] = [
  selectionColumn,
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
    const response = await $fetch('/api/catalog/municipal-preview', {
      query: { municipality: municipality.value, ...plan.value }
    })
    if (current === request) result.value = response
  } catch {
    if (current === request) toast.add({ title: 'No se pudo consultar la vista previa.', color: 'error' })
  } finally {
    if (current === request) loading.value = false
  }
}
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-semibold">
        Vista previa municipal
      </h1>
      <p class="text-muted">
        Solo para administradores. Consultar esta vista no publica ni modifica rankings.
      </p>
    </div>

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
          <label class="grid gap-1.5">
            Municipio
            <select
              v-model="municipality"
              class="min-w-0 rounded-md border border-default bg-default p-2 text-default"
            >
              <option value="">Selecciona un municipio</option>
              <option
                v-for="item in catalog.municipalities"
                :key="item.id"
                :value="item.id"
              >
                {{ item.name }} · {{ item.region_name }} ({{ item.country_code }})
              </option>
            </select>
          </label>
          <label class="grid gap-1.5">
            Grado y período
            <select
              v-model="planIndex"
              :disabled="!plans.length"
              class="min-w-0 rounded-md border border-default bg-default p-2 text-default disabled:opacity-60"
            >
              <option value="">Selecciona un plan</option>
              <option
                v-for="(item, index) in plans"
                :key="JSON.stringify(item)"
                :value="String(index)"
              >
                {{ item.grade }} · {{ item.period }}
              </option>
            </select>
          </label>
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
        <RankUpTableToolbar
          v-model="query"
          search-label="Buscar por alias, posición o puntaje"
          :selected-count="selectedCount"
          :visible-count="visibleRows.length"
          @clear-selection="clearSelection"
          @export-csv="downloadCsv"
        />
        <UTable
          :data="visibleRows"
          :get-row-id="row => row.key"
          empty="No hay resultados que coincidan con la búsqueda."
          :columns="columns"
          caption="Posiciones de la vista previa municipal"
          :ui="{ th: 'p-2', td: 'p-2 text-default' }"
        >
          <template #score-cell="{ row }">
            {{ scoreFormat.format(row.original.score) }}
          </template>
        </UTable>
        <p
          v-if="result.eligible > result.standings.length"
          class="mt-3 text-sm text-muted"
        >
          Se muestran los primeros {{ result.standings.length }} resultados.
        </p>
      </div>
    </UCard>
  </div>
</template>
