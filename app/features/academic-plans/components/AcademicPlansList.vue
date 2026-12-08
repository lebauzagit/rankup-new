<script setup lang="ts">
import type { TableColumn, TableRow } from '@nuxt/ui'
import type { CatalogRecord } from '~~/shared/types/catalog'
import type { TableExportColumn, TableFilter, TableViewContext } from '~~/shared/utils/table-tools'
import { academicPeriodLabel } from '~~/shared/utils/academic-course'
import { academicGradeLabel } from '~~/shared/utils/academic-grade'
import type { PlanTab } from '../utils/academic-plan-navigation'
import { academicPlanPath, planKey } from '../utils/academic-plan-navigation'

defineProps<{ plans: CatalogRecord[], filters: TableFilter<CatalogRecord>[], loading: boolean }>()
const emit = defineEmits<{ refresh: [], create: [event: MouseEvent] }>()
const tab = defineModel<PlanTab>('tab', { required: true })
const tableContext = defineModel<TableViewContext>('tableContext', { required: true })
const tabs = [
  { label: 'Activados', icon: 'i-lucide-check-circle-2', value: 'active', slot: 'plans' },
  { label: 'Borradores', icon: 'i-lucide-file-pen-line', value: 'draft', slot: 'plans' }
]
const columns: TableColumn<CatalogRecord>[] = [
  { id: 'grade_label', accessorFn: plan => academicGradeLabel(plan.grade_label), header: 'Grado', enableHiding: false },
  { id: 'period_key', header: 'Curso o período', accessorFn: plan => academicPeriodLabel(plan.period_key) },
  { id: 'subjects', header: 'Asignaturas', accessorFn: plan => plan.plan.subjects.length },
  { id: 'months', header: 'Meses académicos', accessorFn: plan => plan.plan.months.length },
  { id: 'state', header: 'Estado', accessorFn: plan => plan.activated_at ? 'Activado' : 'Borrador' }
]

const exportColumns: TableExportColumn<CatalogRecord>[] = [
  { header: 'Grado', value: plan => academicGradeLabel(plan.grade_label) },
  { header: 'Curso o período', value: plan => academicPeriodLabel(plan.period_key) },
  { header: 'Asignaturas', value: plan => plan.plan.subjects.length },
  { header: 'Meses académicos', value: plan => plan.plan.months.length },
  { header: 'Estado', value: plan => plan.activated_at ? 'Activado' : 'Borrador' }
]

function openPlan(event: Event, row: TableRow<CatalogRecord>) {
  if ((event instanceof MouseEvent || event instanceof KeyboardEvent)
    && (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey)) return
  void navigateTo(academicPlanPath(row.original))
}

function changeTab(value: string | number) {
  if (value === 'active' || value === 'draft') tab.value = value
}
</script>

<template>
  <CustomTabs
    :items="tabs"
    :model-value="tab"
    :ui="{ content: 'w-full min-w-0 space-y-3 px-4 pb-5 sm:px-6' }"
    dashboard-aligned
    unmount-on-hide
    @update:model-value="changeTab"
  >
    <template #actions>
      <div class="flex items-center gap-2">
        <UTooltip text="Catálogo de asignaturas">
          <UButton
            to="/academic-subjects"
            icon="i-lucide-library-big"
            aria-label="Catálogo de asignaturas"
            color="neutral"
            variant="ghost"
          />
        </UTooltip>
        <UTooltip text="Actualizar planes">
          <UButton
            icon="i-lucide-refresh-cw"
            aria-label="Actualizar planes"
            color="neutral"
            variant="ghost"
            :loading="loading"
            @click="emit('refresh')"
          />
        </UTooltip>
        <UButton
          icon="i-lucide-plus"
          label="Nuevo plan"
          size="sm"
          @click="emit('create', $event)"
        />
      </div>
    </template>
    <template #plans>
      <p class="text-sm text-muted">
        {{ tab === 'active' ? 'Consulta los planes del editor que ya están disponibles para crear aulas. Son de solo lectura.' : 'Abre un borrador para completar y revisar sus evaluaciones antes de activarlo.' }}
      </p>
      <UCard :ui="{ root: 'ring-inset', body: 'p-0 sm:p-0' }">
        <CustomTable
          v-model:view-context="tableContext"
          title="Planes del editor"
          caption="Planes académicos del editor. Abre un plan para ver sus detalles."
          column-chooser
          :data="plans"
          :columns="columns"
          :filters="filters"
          :export-columns="exportColumns"
          :file-name="tab === 'active' ? 'rankup-planes-activados' : 'rankup-borradores'"
          :row-key="planKey"
          :row-label="plan => academicGradeLabel(plan.grade_label) + ', ' + plan.period_key"
          :on-row-select="openPlan"
          :empty="plans.length ? 'No hay planes que coincidan con los filtros.' : tab === 'active' ? 'Aún no hay planes activados en el editor.' : 'Aún no hay borradores.'"
          :ui="{ base: 'w-full', th: 'p-3', td: 'p-3 text-default', tr: 'data-[selectable=true]:cursor-pointer focus-within:bg-elevated/60' }"
        >
          <template #grade_label-cell="{ row }">
            <NuxtLink
              :to="academicPlanPath(row.original)"
              :aria-label="'Abrir plan ' + academicGradeLabel(row.original.grade_label) + ', ' + row.original.period_key"
              class="font-medium text-primary underline-offset-4 hover:underline"
            >{{ academicGradeLabel(row.original.grade_label) }}</NuxtLink>
          </template>
          <template #state-cell="{ row }">
            <UBadge
              :color="row.original.activated_at ? 'success' : 'neutral'"
              variant="soft"
            >
              {{ row.original.activated_at ? 'Activado' : 'Borrador' }}
            </UBadge>
          </template>
        </CustomTable>
      </UCard>
    </template>
  </CustomTabs>
</template>
