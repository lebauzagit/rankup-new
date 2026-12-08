<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import type { TableExportColumn, TableFilter } from '~~/shared/utils/table-tools'
import { assessmentFormatLabel, subjectModelLabels } from '~~/shared/types/subject-catalog'
import type { SubjectCatalogRecord } from '~~/shared/types/subject-catalog'
import SubjectCatalogForm from '../components/SubjectCatalogForm.vue'
import { useSubjectCatalog } from '../repositories/subject-catalog'

const { data, error, pending, refresh } = await useSubjectCatalog()
const open = ref(false)
const busy = ref(false)
const entry = shallowRef<SubjectCatalogRecord>()
const subjects = computed(() => data.value?.subjects ?? [])
const stateLabel = (subject: SubjectCatalogRecord) => subject.active ? 'Disponible' : 'Oculta'
const columns: TableColumn<SubjectCatalogRecord>[] = [
  { accessorKey: 'label', header: 'Asignatura', enableHiding: false },
  { id: 'model', header: 'Modelo', accessorFn: subject => subjectModelLabels[subject.model] },
  { id: 'partial', header: 'Parcial', accessorFn: subject => assessmentFormatLabel(subject.partialFormat, false) },
  { id: 'final', header: 'Cierre', accessorFn: subject => assessmentFormatLabel(subject.finalFormat, true) },
  { id: 'state', header: 'Estado', accessorFn: stateLabel },
  { id: 'actions', header: 'Editar', enableHiding: false }
]
const exportColumns: TableExportColumn<SubjectCatalogRecord>[] = [
  { header: 'Asignatura', value: subject => subject.label },
  { header: 'Modelo', value: subject => subjectModelLabels[subject.model] },
  { header: 'Parcial', value: subject => assessmentFormatLabel(subject.partialFormat, false) },
  { header: 'Cierre', value: subject => assessmentFormatLabel(subject.finalFormat, true) },
  { header: 'Estado', value: stateLabel }
]
const filters: TableFilter<SubjectCatalogRecord>[] = [
  { id: 'model', label: 'Modelo de evaluación', kind: 'choice', value: subject => subjectModelLabels[subject.model] },
  { id: 'state', label: 'Disponibilidad', kind: 'choice', value: stateLabel }
]

function edit(subject?: SubjectCatalogRecord) {
  entry.value = subject
  open.value = true
}

function saved(subject: SubjectCatalogRecord) {
  const updated = [...subjects.value.filter(item => item.id !== subject.id), subject]
    .sort((a, b) => Number(b.active) - Number(a.active) || a.label.localeCompare(b.label, 'es'))
  data.value = { subjects: updated }
  open.value = false
}
</script>

<template>
  <div class="w-full min-w-0 space-y-4 p-4 sm:px-6">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <UButton
        to="/catalog"
        icon="i-lucide-arrow-left"
        color="neutral"
        variant="ghost"
        label="Planes académicos"
      />
      <UButton
        v-if="data && !error"
        icon="i-lucide-plus"
        label="Nueva asignatura"
        @click="edit()"
      />
    </div>
    <UAlert
      v-if="error?.statusCode === 403"
      color="warning"
      title="Área reservada a administradores del catálogo."
    />
    <UAlert
      v-else-if="error"
      color="error"
      title="No se pudo cargar el catálogo de asignaturas."
    >
      <template #description>
        <UButton
          color="neutral"
          variant="outline"
          label="Reintentar"
          @click="refresh()"
        />
      </template>
    </UAlert>
    <p
      v-else-if="pending && !data"
      role="status"
      class="text-muted"
    >
      Cargando asignaturas…
    </p>
    <template v-else>
      <p class="text-sm text-muted">
        Define las asignaturas disponibles y su modelo sugerido. Los cambios no afectan a los planes ya guardados.
      </p>
      <UCard :ui="{ root: 'ring-inset', body: 'p-0 sm:p-0' }">
        <CustomTable
          :data="subjects"
          :columns="columns"
          :filters="filters"
          :export-columns="exportColumns"
          :row-key="subject => subject.id"
          :row-label="subject => subject.label"
          title="Asignaturas del catálogo"
          caption="Asignaturas y formatos sugeridos para los planes académicos."
          empty="No hay asignaturas que coincidan."
          file-name="rankup-catalogo-asignaturas"
          column-chooser
          :ui="{ base: 'w-full', th: 'p-3', td: 'p-3 text-default' }"
        >
          <template #state-cell="{ row }">
            <UBadge
              :color="row.original.active ? 'success' : 'neutral'"
              variant="soft"
            >
              {{ stateLabel(row.original) }}
            </UBadge>
          </template>
          <template #actions-cell="{ row }">
            <UTooltip text="Editar asignatura">
              <UButton
                icon="i-lucide-pencil"
                :aria-label="'Editar ' + row.original.label"
                color="neutral"
                variant="ghost"
                @click="edit(row.original)"
              />
            </UTooltip>
          </template>
        </CustomTable>
      </UCard>
    </template>
    <UModal
      v-model:open="open"
      :title="entry ? 'Editar asignatura' : 'Nueva asignatura'"
      description="Este modelo servirá de punto de partida cuando se añada la asignatura a un plan."
      :dismissible="false"
      :close="false"
    >
      <template #body>
        <SubjectCatalogForm
          v-if="open"
          :entry="entry"
          @saved="saved"
          @busy="busy = $event"
        />
      </template>
      <template #footer>
        <UButton
          label="Cancelar"
          color="neutral"
          variant="outline"
          :disabled="busy"
          @click="open = false"
        />
        <UButton
          label="Guardar asignatura"
          type="submit"
          form="subject-catalog-form"
          :loading="busy"
        />
      </template>
    </UModal>
  </div>
</template>
