<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import { adjacentListItems } from '~~/shared/utils/list-navigation'
import type { SchoolEdit, TerritorialCatalog } from '../repositories/territory'
import EditSchoolModal from '../components/EditSchoolModal.vue'
import { useSchoolNavigation } from '../composables/useSchoolNavigation'
import { useTerritorialActions } from '../composables/useTerritorialActions'
import { schoolPath, territorialCatalogPath } from '../utils/school-navigation'
import { buildTerritorialRows } from '../utils/territory-rows'

const props = defineProps<{ catalog: TerritorialCatalog }>()
const { data, error, pending } = props.catalog
const { busy, submit } = useTerritorialActions(props.catalog)
const route = useRoute()
const { snapshot, detailTab } = useSchoolNavigation()
const rows = computed(() => buildTerritorialRows(data.value?.municipalities ?? [], data.value?.schools ?? [], data.value?.classrooms ?? []))
const school = computed(() => rows.value.schools.find(entry => entry.id === route.params.id))
const classrooms = computed(() => rows.value.linked.filter(room => room.school_id === school.value?.id))
const neighbors = computed(() => adjacentListItems(snapshot.value, school.value?.id ?? '', new Set(rows.value.schools.map(entry => entry.id))))
const breadcrumbs = computed(() => [
  { label: 'Escuelas y municipios', to: territorialCatalogPath, disabled: busy.value },
  { label: school.value?.name ?? 'Detalle de la escuela', active: true }
])
const tabs = [
  { label: 'Resumen', value: 'resumen', slot: 'resumen', icon: 'i-lucide-layout-list' },
  { label: 'Aulas vinculadas', value: 'aulas', slot: 'aulas', icon: 'i-lucide-school' }
]
const columns: TableColumn<(typeof classrooms.value)[number]>[] = [
  { accessorKey: 'classroom_label', header: 'Aula' },
  { accessorKey: 'grade_label', header: 'Grado' },
  { accessorKey: 'period_key', header: 'Período' }
]
const fields = computed(() => [
  { label: 'Municipio', value: school.value?.municipality },
  { label: 'Provincia', value: school.value?.province },
  { label: 'Aulas vinculadas', value: school.value?.classroomCount }
])
const editOpen = ref(false)
const deleteOpen = ref(false)
const canDelete = computed(() => school.value?.in_use === false)

function editSchool(body: SchoolEdit) {
  return submit({ action: 'edit_school', ...body }, () => {
    editOpen.value = false
  })
}

async function deleteSchool() {
  if (!school.value || !canDelete.value || !deleteOpen.value || busy.value) return
  let removed = false
  await submit({ action: 'delete_school', schoolId: school.value.id, confirmed: true }, () => {
    removed = true
    deleteOpen.value = false
  })
  if (removed) await navigateTo(territorialCatalogPath, { replace: true })
}
</script>

<template>
  <div class="relative w-full min-w-0">
    <CustomBreadcrumb
      :items="breadcrumbs"
      :previous-to="neighbors.previous ? schoolPath(neighbors.previous) : undefined"
      :next-to="neighbors.next ? schoolPath(neighbors.next) : undefined"
      previous-label="Escuela anterior"
      next-label="Escuela siguiente"
      :busy="busy"
    />
    <UAlert
      v-if="error?.statusCode === 403"
      class="m-4"
      color="warning"
      title="Solo para administradores del catálogo."
    />
    <UAlert
      v-else-if="error && !data"
      class="m-4"
      color="error"
      title="No se pudo cargar la escuela."
    />
    <p
      v-else-if="pending && !school"
      class="m-4"
      role="status"
    >
      Cargando escuela…
    </p>
    <UAlert
      v-else-if="!school"
      class="m-4"
      color="warning"
      title="No encontramos esa escuela."
    />
    <template v-else>
      <ClientOnly>
        <Teleport
          defer
          to="#rankup-dashboard-page-actions"
        >
          <EditSchoolModal
            v-model:open="editOpen"
            :school="school"
            :busy="busy"
            @save="editSchool"
          />
          <UModal
            v-if="canDelete"
            v-model:open="deleteOpen"
            title="Eliminar escuela"
            :description="school.name + ' · ' + school.school_code + ' · ' + school.municipality + ', ' + school.province"
            :dismissible="!busy"
            :close="!busy"
          >
            <UTooltip text="Eliminar escuela">
              <UButton
                icon="i-lucide-trash-2"
                aria-label="Eliminar escuela"
                color="error"
                variant="ghost"
                :disabled="busy"
              />
            </UTooltip>
            <template #body>
              <UAlert
                color="error"
                variant="soft"
                title="Esta acción no se puede deshacer."
                description="Comprueba el código y la ubicación. No se eliminarán otras escuelas del mismo nombre."
              />
            </template>
            <template #footer>
              <UButton
                label="Cancelar"
                color="neutral"
                variant="outline"
                :disabled="busy"
                @click="deleteOpen = false"
              />
              <UButton
                label="Confirmar eliminación"
                color="error"
                :loading="busy"
                :disabled="busy"
                @click="deleteSchool"
              />
            </template>
          </UModal>
        </Teleport>
      </ClientOnly>
      <CustomTabs
        v-model="detailTab"
        dashboard-aligned
        :items="tabs"
        :ui="{ content: 'mx-auto w-full max-w-4xl px-4 pb-5 sm:px-6' }"
      >
        <template #panel-heading>
          <header class="mb-4">
            <p class="text-sm text-muted">
              Código institucional: {{ school.school_code }}
            </p>
            <h2 class="text-2xl font-semibold">
              {{ school.name }}
            </h2>
          </header>
        </template>
        <template #resumen>
          <UCard>
            <template #header>
              <h2 class="font-semibold">
                Datos de la escuela
              </h2>
            </template>
            <dl class="grid grid-cols-2 gap-4 sm:grid-cols-3">
              <div
                v-for="field in fields"
                :key="field.label"
              >
                <dt class="text-sm text-muted">
                  {{ field.label }}
                </dt>
                <dd>{{ field.value }}</dd>
              </div>
              <div class="col-span-full min-w-0">
                <dt class="text-sm text-muted">
                  Fuente institucional
                </dt>
                <dd class="wrap-break-word">
                  {{ school.source_reference }}
                </dd>
              </div>
            </dl>
            <p
              v-if="!canDelete"
              class="mt-4 text-sm text-muted"
            >
              {{ school.in_use ? 'La escuela tiene registros vinculados y no se puede eliminar.' : 'No se pudo verificar si la escuela se puede eliminar.' }}
            </p>
          </UCard>
        </template>
        <template #aulas>
          <UCard :ui="{ body: 'p-0 sm:p-0' }">
            <CustomTable
              :data="classrooms"
              :columns="columns"
              :row-key="room => room.id"
              caption="Aulas vinculadas"
              title="Aulas vinculadas"
              :empty="school.classroomCount ? 'No hay aulas disponibles en la consulta actual.' : 'Esta escuela no tiene aulas vinculadas.'"
              readonly
            />
          </UCard>
          <p
            v-if="school.classroomCount > classrooms.length"
            class="mt-2 text-sm text-muted"
          >
            Se muestran las aulas disponibles en la consulta actual.
          </p>
        </template>
      </CustomTabs>
    </template>
  </div>
</template>
