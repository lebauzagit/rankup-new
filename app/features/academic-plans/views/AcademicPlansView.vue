<script setup lang="ts">
import type { CatalogRecord } from '~~/shared/types/catalog'
import type { TableFilter, TableViewContext } from '~~/shared/utils/table-tools'
import { academicPeriodLabel } from '~~/shared/utils/academic-course'
import { academicGradeLabel } from '~~/shared/utils/academic-grade'
import { applyTableFilters } from '~~/shared/utils/table-tools'
import AcademicPlanEditor from '../components/AcademicPlanEditor.vue'
import AcademicPlansList from '../components/AcademicPlansList.vue'
import { useAcademicPlansCatalog } from '../repositories/academic-plans'
import { academicPlanLocation, academicPlanPath, planKey, planListPath, plansForTab } from '../utils/academic-plan-navigation'
import type { PlanTab } from '../utils/academic-plan-navigation'

const { data, error, pending, refresh } = await useAcademicPlansCatalog()
const route = useRoute()
const toast = useToast()
const plans = computed(() => data.value?.plans ?? [])
const location = computed(() => academicPlanLocation(route.query))
const record = computed(() => {
  const selected = location.value
  return selected.kind === 'record'
    ? plans.value.find(plan => plan.grade_label === selected.grade && plan.period_key === selected.period)
    : undefined
})
const tab = ref<PlanTab>(record.value && !record.value.activated_at ? 'draft' : 'active')
const contexts = ref<Record<PlanTab, TableViewContext>>({
  active: { page: 1, filters: {} },
  draft: { page: 1, filters: {} }
})
const tableContext = computed({
  get: () => contexts.value[tab.value],
  set: (value) => { contexts.value[tab.value] = value }
})
const filters: TableFilter<CatalogRecord>[] = [
  { id: 'grade', label: 'Grado', kind: 'choice', value: plan => academicGradeLabel(plan.grade_label) },
  { id: 'period', label: 'Curso o período', kind: 'choice', value: plan => academicPeriodLabel(plan.period_key) }
]
const visiblePlans = computed(() => plansForTab(plans.value, tab.value))
const orderedPlans = computed(() => applyTableFilters(visiblePlans.value, filters, tableContext.value.filters))
const position = computed(() => record.value ? orderedPlans.value.findIndex(plan => planKey(plan) === planKey(record.value!)) : -1)
const previous = computed(() => position.value > 0 ? orderedPlans.value[position.value - 1] : undefined)
const next = computed(() => position.value >= 0 ? orderedPlans.value[position.value + 1] : undefined)
const breadcrumb = computed(() => [
  { label: 'Planes académicos', to: planListPath },
  { label: record.value ? academicGradeLabel(record.value.grade_label) + ' · ' + academicPeriodLabel(record.value.period_key) : 'Plan no disponible' }
])
const editorOpen = ref(false)
const editRecord = shallowRef<CatalogRecord>()
let editorTrigger: HTMLElement | undefined
const dirty = ref(false)
const busy = ref(false)
const discardOpen = ref(false)
let resolveDiscard: ((allowed: boolean) => void) | undefined

function settleDiscard(allowed: boolean) {
  discardOpen.value = false
  resolveDiscard?.(allowed)
  resolveDiscard = undefined
}

function allowNavigation() {
  if (busy.value) return false
  if (!dirty.value) return true
  if (resolveDiscard) return false
  discardOpen.value = true
  return new Promise<boolean>((resolve) => {
    resolveDiscard = resolve
  })
}

function openEditor(event: MouseEvent, selected?: CatalogRecord) {
  if (selected?.activated_at) return
  editorTrigger = event.currentTarget instanceof HTMLElement ? event.currentTarget : undefined
  editRecord.value = selected
  editorOpen.value = true
}

function restoreEditorFocus() {
  const source = editorTrigger
  editorTrigger = undefined
  if (source?.isConnected && source.getClientRects().length) source.focus()
}

async function cancelEditor() {
  if (await allowNavigation()) {
    editorOpen.value = false
    dirty.value = false
  }
}

onBeforeRouteLeave(allowNavigation)
onBeforeRouteUpdate((to, from) => {
  if (JSON.stringify(academicPlanLocation(to.query)) !== JSON.stringify(academicPlanLocation(from.query))) return allowNavigation()
})

watch(() => JSON.stringify(location.value), () => {
  editorOpen.value = false
  dirty.value = false
  busy.value = false
})

function saved(updated: CatalogRecord) {
  if (data.value) {
    const rest = plans.value.filter(plan => planKey(plan) !== planKey(updated))
    data.value = { plans: [updated, ...rest].slice(0, 100) }
  }
  tab.value = updated.activated_at ? 'active' : 'draft'
  editorOpen.value = false
}

async function reload() {
  await refresh()
  if (error.value && data.value) toast.add({ title: 'No se pudo actualizar la lista de planes.', color: 'error' })
}
</script>

<template>
  <div class="relative w-full min-w-0">
    <h1 class="sr-only">
      Planes académicos
    </h1>
    <UAlert
      v-if="error?.statusCode === 403"
      class="m-4"
      color="warning"
      title="Área reservada a administradores del catálogo."
    />
    <UAlert
      v-else-if="error && !data"
      class="m-4"
      color="error"
      title="No se pudieron cargar los planes académicos."
    >
      <template #description>
        <UButton
          size="sm"
          color="neutral"
          variant="outline"
          label="Reintentar"
          @click="reload"
        />
      </template>
    </UAlert>
    <p
      v-else-if="pending && !data"
      class="m-4"
      role="status"
    >
      Cargando planes…
    </p>
    <template v-else-if="data">
      <AcademicPlansList
        v-show="location.kind === 'list'"
        v-model:tab="tab"
        v-model:table-context="tableContext"
        :plans="visiblePlans"
        :filters="filters"
        :loading="pending"
        @refresh="reload"
        @create="openEditor"
      />
      <template v-if="location.kind !== 'list'">
        <CustomBreadcrumb
          :items="breadcrumb"
          :previous-to="previous ? academicPlanPath(previous) : undefined"
          :next-to="next ? academicPlanPath(next) : undefined"
          previous-label="Plan anterior"
          next-label="Plan siguiente"
          :busy="busy"
        />
        <AcademicPlanEditor
          v-if="record"
          :key="planKey(record) + ':' + record.revision"
          :record="record"
          read-only
        >
          <template
            v-if="!record.activated_at"
            #actions
          >
            <UTooltip text="Editar plan">
              <UButton
                icon="i-lucide-pencil"
                aria-label="Editar plan"
                color="neutral"
                variant="ghost"
                @click="openEditor($event, record)"
              />
            </UTooltip>
          </template>
        </AcademicPlanEditor>
        <UAlert
          v-else
          class="m-4"
          color="warning"
          title="Ese plan no está disponible en el listado."
          description="Vuelve a Planes académicos para elegir uno de los registros visibles."
        />
      </template>
    </template>
    <UModal
      v-model:open="editorOpen"
      :title="editRecord ? 'Editar plan' : 'Nuevo plan'"
      :description="editRecord ? 'Actualiza el borrador o actívalo cuando esté listo.' : 'Configura el grado, el curso y las evaluaciones. Se guardará como borrador.'"
      :dismissible="false"
      :close="false"
      :ui="{ content: 'max-w-4xl', body: 'min-h-0 p-0 sm:p-0' }"
      @after:leave="restoreEditorFocus"
    >
      <template #body>
        <AcademicPlanEditor
          v-if="editorOpen"
          :record="editRecord"
          @dirty="dirty = $event"
          @busy="busy = $event"
          @saved="saved"
        />
      </template>
      <template #footer>
        <UButton
          color="neutral"
          variant="outline"
          label="Cancelar"
          :disabled="busy"
          @click="cancelEditor"
        />
      </template>
    </UModal>
    <UModal
      v-model:open="discardOpen"
      title="¿Descartar los cambios sin guardar?"
      description="Si sales ahora, el borrador guardado conservará su última versión."
      :dismissible="false"
      :close="false"
    >
      <template #footer>
        <UButton
          color="neutral"
          variant="outline"
          label="Seguir editando"
          @click="settleDiscard(false)"
        />
        <UButton
          color="error"
          label="Descartar cambios"
          @click="settleDiscard(true)"
        />
      </template>
    </UModal>
  </div>
</template>
