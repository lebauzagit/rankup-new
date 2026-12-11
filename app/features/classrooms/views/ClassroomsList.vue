<script setup lang="ts">
import type { TableColumn, TableRow } from '@nuxt/ui'
import type { TableExportColumn, TableFilter } from '../../../../shared/utils/table-tools'

import type { ClassroomCatalog } from '../repositories/classrooms'
import { applyTableFilters } from '../../../../shared/utils/table-tools'
import ClassroomReviewerAvatars from '../components/ClassroomReviewerAvatars.vue'
import { useClassroomNavigation } from '../composables/useClassroomNavigation'
import { classroomsForAdmissionsTab } from '../utils/classroom-list'
import { classroomPath } from '../utils/classroom-navigation'
import { useCreateClassroom } from '../composables/useCreateClassroom'

const tabs = [
  { label: 'Abiertas', icon: 'i-lucide-lock-open', value: 'open', slot: 'classrooms' },
  { label: 'Cerradas', icon: 'i-lucide-lock', value: 'closed', slot: 'classrooms' }
]

const props = defineProps<{ catalog: ClassroomCatalog }>()
const { data, error, pending: loading } = props.catalog

type ClassroomRow = NonNullable<typeof data.value>['classrooms'][number]
const filters: TableFilter<ClassroomRow>[] = [
  { id: 'school', label: 'Escuela', kind: 'choice', value: room => room.school_name },
  { id: 'grade', label: 'Grado', kind: 'choice', value: room => room.grade_label },
  { id: 'reviewers', label: 'Supervisores', kind: 'choice', value: room => String(room.reviewer_count) },
  { id: 'admissions', label: 'Matrícula', kind: 'choice', value: room => room.disabled ? 'disabled' : room.accepting_requests ? 'open' : 'closed',
    options: [{ label: 'Abierta', value: 'open' }, { label: 'Cerrada', value: 'closed' }, { label: 'Deshabilitada', value: 'disabled' }] }
]
const exportColumns: TableExportColumn<ClassroomRow>[] = [
  { header: 'Aula', value: room => room.classroom_label },
  { header: 'Escuela', value: room => room.school_name },
  { header: 'Grado', value: room => room.grade_label },
  { header: 'Período', value: room => room.period_key },
  { header: 'Supervisores', value: room => room.reviewer_count },
  { header: 'Matrícula', value: room => room.disabled ? 'Deshabilitada' : room.accepting_requests ? 'Abierta' : 'Cerrada' }
]

const columns: TableColumn<ClassroomRow>[] = [
  { accessorKey: 'classroom_label', header: 'Aula', enableHiding: false },
  { accessorKey: 'school_name', header: 'Escuela' },
  { id: 'plan', accessorFn: room => room.grade_label + ' · ' + room.period_key, header: 'Grado y período' },
  { accessorKey: 'reviewer_count', header: 'Supervisores' },
  { accessorKey: 'accepting_requests', header: 'Matrícula' }
]

const { busy, create, createOpen, label, lastCreatedId, options, planKey, schoolId, schoolOptions, schoolStatus, selectedSchool, loadSchools, selected } = useCreateClassroom(data)

const { snapshot, tableContext, activeTab, listTab } = useClassroomNavigation()
const visibleRooms = computed(() => classroomsForAdmissionsTab(data.value?.classrooms ?? [], listTab.value))
const orderedRoomIds = computed(() => applyTableFilters(visibleRooms.value, filters, tableContext.value.filters).map(room => room.id))

function selectListTab(value: string | number) {
  if (value === 'open' || value === 'closed') listTab.value = value
}

watch(lastCreatedId, (id) => {
  if (!id) return
  listTab.value = 'closed'
  tableContext.value = { filters: {}, page: 1 }
})

function rememberRoom(event: Event) {
  if ((event instanceof MouseEvent || event instanceof KeyboardEvent)
    && (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey)) return
  if (event instanceof MouseEvent && event.button !== 0) return
  activeTab.value = 'resumen'
  snapshot.value = orderedRoomIds.value
}

function openRoom(event: Event, row: TableRow<ClassroomRow>) {
  if ((event instanceof MouseEvent || event instanceof KeyboardEvent)
    && (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey)) return
  rememberRoom(event)
  void navigateTo(classroomPath(row.original.id))
}
</script>

<template>
  <div class="relative w-full min-w-0">
    <h1 class="sr-only">
      Aulas y supervisores
    </h1>
    <UAlert
      v-if="error?.statusCode === 403"
      color="warning"
      title="Área reservada a administradores del catálogo."
    />
    <UAlert
      v-else-if="error && !data"
      color="error"
      title="No se pudieron cargar las aulas."
      class="m-4"
    />
    <p
      v-else-if="loading && !data"
      class="m-4"
      role="status"
    >
      Cargando aulas…
    </p>
    <CustomTabs
      v-else-if="data"
      :model-value="listTab"
      unmount-on-hide
      :items="tabs"
      dashboard-aligned
      :ui="{ content: 'w-full min-w-0 px-4 pb-5 sm:px-6' }"
      @update:model-value="selectListTab"
    >
      <template #actions>
        <UModal
          v-model:open="createOpen"
          title="Crear aula"
          description="Elige un plan activado, selecciona una escuela registrada y nombra el aula."
          :dismissible="!busy"
          :close="!busy"
          :ui="{ content: 'max-w-2xl', body: 'min-w-0' }"
        >
          <UButton
            icon="i-lucide-plus"
            label="Crear aula"
            size="sm"
          />
          <template #body>
            <p
              v-if="!options.length"
              class="text-muted"
            >
              Primero activa un plan en <NuxtLink
                to="/catalog"
                class="text-primary underline"
              >Planes académicos</NuxtLink>.
            </p>
            <form
              v-else
              id="rankup-create-classroom-form"
              class="grid min-w-0 grid-cols-1 gap-4"
              @submit.prevent="create"
            >
              <UFormField
                label="Plan activado"
                required
              >
                <USelect
                  v-model="planKey"
                  :items="options"
                  placeholder="Selecciona grado y período"
                  :disabled="busy"
                  class="w-full"
                />
              </UFormField>
              <UFormField
                label="Escuela"
                required
              >
                <USelectMenu
                  v-model="schoolId"
                  :items="schoolOptions"
                  value-key="value"
                  :search-input="{ placeholder: 'Buscar por nombre, código o ubicación…' }"
                  :placeholder="schoolStatus === 'loading' ? 'Cargando escuelas…' : 'Selecciona una escuela'"
                  :disabled="busy || schoolStatus !== 'ready' || !schoolOptions.length"
                  :ui="{ value: 'min-w-0 whitespace-normal wrap-anywhere text-start', itemLabel: 'whitespace-normal wrap-anywhere' }"
                  class="w-full min-w-0"
                />
                <p
                  v-if="schoolStatus === 'error'"
                  class="mt-2 text-sm text-error"
                >
                  No se pudieron cargar las escuelas.
                  <UButton
                    type="button"
                    variant="link"
                    label="Reintentar"
                    class="p-0"
                    @click="loadSchools"
                  />
                </p>
                <p
                  v-else-if="schoolStatus === 'ready' && !schoolOptions.length"
                  class="mt-2 text-sm text-muted"
                >
                  Primero registra una escuela en <NuxtLink
                    to="/territorial-catalog"
                    class="text-primary underline"
                  >Escuelas y municipios</NuxtLink>.
                </p>
              </UFormField>
              <UFormField
                label="Nombre del aula"
                required
              >
                <UInput
                  v-model="label"
                  placeholder="Por ejemplo, A"
                  maxlength="60"
                  :disabled="busy"
                  required
                  class="w-full"
                />
              </UFormField>
            </form>
          </template>
          <template #footer>
            <div class="flex w-full flex-wrap justify-end gap-2">
              <UButton
                color="neutral"
                variant="outline"
                type="button"
                :disabled="busy"
                @click="createOpen = false"
              >
                Cancelar
              </UButton>
              <UButton
                v-if="options.length"
                type="submit"
                form="rankup-create-classroom-form"
                :loading="busy"
                :disabled="busy || !selected || schoolStatus !== 'ready' || !selectedSchool || !label.trim()"
              >
                Crear aula
              </UButton>
            </div>
          </template>
        </UModal>
      </template>
      <template #classrooms>
        <UCard :ui="{ root: 'ring-inset', body: 'p-0 sm:p-0' }">
          <CustomTable
            v-model:view-context="tableContext"
            title="Aulas gestionadas"
            column-chooser
            :data="visibleRooms"
            :columns="columns"
            :row-key="room => room.id"
            :row-label="room => room.classroom_label + ', ' + room.school_name"
            :on-row-select="openRoom"
            :selection-scope="lastCreatedId"
            :filters="filters"
            :export-columns="exportColumns"
            :empty="visibleRooms.length ? 'No hay aulas que coincidan con los filtros.' : listTab === 'open' ? 'No hay aulas con matrícula abierta.' : 'No hay aulas con matrícula cerrada.'"
            caption="Aulas gestionadas. Abre un aula para ver sus detalles."
            :file-name="listTab === 'open' ? 'rankup-aulas-abiertas' : 'rankup-aulas-cerradas'"
            :ui="{ base: 'w-full', th: 'p-3', td: 'p-3 text-default', tr: 'data-[selectable=true]:cursor-pointer focus-within:bg-elevated/60' }"
          >
            <template #classroom_label-cell="{ row }">
              <NuxtLink
                :to="classroomPath(row.original.id)"
                :aria-label="'Abrir aula ' + row.original.classroom_label + ', ' + row.original.school_name + ', ' + row.original.grade_label + ', ' + row.original.period_key"
                class="font-medium text-primary underline-offset-4 hover:underline"
                @click="rememberRoom"
              >{{ row.original.classroom_label }}</NuxtLink>
            </template>
            <template #reviewer_count-cell="{ row }">
              <ClassroomReviewerAvatars
                :reviewers="row.original.reviewers"
                :reviewer-count="row.original.reviewer_count"
              />
            </template>
            <template #accepting_requests-cell="{ row }">
              <UBadge
                v-if="row.original.disabled"
                color="neutral"
                variant="soft"
              >
                Deshabilitada
              </UBadge>
              <UBadge
                v-else
                :color="row.original.accepting_requests ? 'success' : 'error'"
                :class="row.original.accepting_requests ? 'text-success' : 'text-error'"
                variant="soft"
              >
                {{ row.original.accepting_requests ? 'Abierta' : 'Cerrada' }}
              </UBadge>
            </template>
          </CustomTable>
        </UCard>
      </template>
    </CustomTabs>
  </div>
</template>
