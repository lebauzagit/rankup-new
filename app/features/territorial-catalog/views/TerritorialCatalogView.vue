<script setup lang="ts">
import { cubanMunicipalitiesForProvince, cubanProvinceOptions, suggestedCubanProvince } from '~~/shared/utils/cuba-territory'
import type { TableColumn, TableRow } from '@nuxt/ui'
import type { TableFilter, TableExportColumn } from '~~/shared/utils/table-tools'
import { applyTableFilters } from '~~/shared/utils/table-tools'
import type { ClassroomLink, SchoolRegistration, TerritorialCatalog } from '../repositories/territory'
import LinkClassroomModal from '../components/LinkClassroomModal.vue'
import RegisterSchoolModal from '../components/RegisterSchoolModal.vue'
import TerritorialTable from '../components/TerritorialTable.vue'
import { useTerritorialActions } from '../composables/useTerritorialActions'
import { useSchoolNavigation } from '../composables/useSchoolNavigation'
import { schoolPath } from '../utils/school-navigation'
import { buildTerritorialRows } from '../utils/territory-rows'

const props = defineProps<{ catalog: TerritorialCatalog }>()
const { data, error, pending, refresh } = props.catalog
const { busy, submit } = useTerritorialActions(props.catalog)
const schoolOpen = ref(false)
const linkOpen = ref(false)
const { snapshot, schoolContext, lastSchool, detailTab } = useSchoolNavigation()
const lastLink = ref<string>()

const tabs = [
  { label: 'Escuelas', icon: 'i-lucide-school', value: 'schools', slot: 'schools' },
  { label: 'Municipios', icon: 'i-lucide-map-pin', value: 'municipalities', slot: 'municipalities' },
  { label: 'Vínculos', icon: 'i-lucide-link', value: 'linked', slot: 'linked' }
]
const activeTab = ref<string | number>('schools')
const rows = computed(() => buildTerritorialRows(data.value?.municipalities ?? [], data.value?.schools ?? [], data.value?.classrooms ?? []))
const schoolRows = computed(() => newestFirst(rows.value.schools, lastSchool.value))
const linkRows = computed(() => newestFirst(rows.value.linked, lastLink.value))
const provinceOptions = computed(() => cubanProvinceOptions(rows.value.municipalities))
const chosenProvince = ref<string>()
const suggestedProvince = computed(() => suggestedCubanProvince(rows.value.municipalities, rows.value.schools.map(school => school.municipality_id)))
const municipalityProvince = computed({
  get: () => chosenProvince.value ?? suggestedProvince.value,
  set: (province) => { chosenProvince.value = province }
})
const provinceLabel = computed(() => provinceOptions.value.find(option => option.value === municipalityProvince.value)?.label)
const provinceMunicipalities = computed(() => cubanMunicipalitiesForProvince(rows.value.municipalities, municipalityProvince.value))

type School = (typeof rows.value.schools)[number]
type Municipality = (typeof rows.value.municipalities)[number]
type LinkedRoom = (typeof rows.value.linked)[number]

function newestFirst<T extends { id: string }>(items: T[], id?: string) {
  const recent = items.find(item => item.id === id)
  return recent ? [recent, ...items.filter(item => item.id !== id)] : items
}

const schoolColumns: TableColumn<School>[] = [
  { accessorKey: 'name', header: 'Escuela', enableHiding: false },
  { accessorKey: 'school_code', header: 'Código institucional' },
  { accessorKey: 'municipality', header: 'Municipio' },
  { accessorKey: 'province', header: 'Provincia' },
  { accessorKey: 'classroomCount', header: 'Aulas vinculadas' }
]
const schoolFilters: TableFilter<School>[] = [
  { id: 'school', label: 'Escuela', kind: 'text', values: row => [row.name, row.school_code] },
  { id: 'province', label: 'Provincia', kind: 'choice', value: row => row.province },
  { id: 'municipality', label: 'Municipio', kind: 'choice', value: row => row.municipality }
]
const orderedSchoolIds = computed(() => applyTableFilters(schoolRows.value, schoolFilters, schoolContext.value.filters).map(school => school.id))

function rememberSchools(event: Event) {
  if ((event instanceof MouseEvent || event instanceof KeyboardEvent)
    && (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey)) return
  if (event instanceof MouseEvent && event.button !== 0) return
  detailTab.value = 'resumen'
  snapshot.value = orderedSchoolIds.value
}

function openSchool(event: Event, row: TableRow<School>) {
  rememberSchools(event)
  void navigateTo(schoolPath(row.original.id))
}

const schoolExport: TableExportColumn<School>[] = [
  { header: 'Escuela', value: row => row.name },
  { header: 'Código institucional', value: row => row.school_code },
  { header: 'Municipio', value: row => row.municipality },
  { header: 'Provincia', value: row => row.province },
  { header: 'Aulas vinculadas', value: row => row.classroomCount }
]

const municipalityColumns: TableColumn<Municipality>[] = [
  { accessorKey: 'name', header: 'Municipio', enableHiding: false },
  { accessorKey: 'region_name', header: 'Provincia' },
  { accessorKey: 'municipality_code', header: 'Código territorial' },
  { accessorKey: 'schoolCount', header: 'Escuelas registradas' }
]
const municipalityFilters: TableFilter<Municipality>[] = [
  { id: 'municipality', label: 'Municipio', kind: 'text', values: row => [row.name, row.municipality_code] }
]
const municipalityExport: TableExportColumn<Municipality>[] = [
  { header: 'Municipio', value: row => row.name },
  { header: 'Provincia', value: row => row.region_name },
  { header: 'Código territorial', value: row => row.municipality_code },
  { header: 'Escuelas registradas', value: row => row.schoolCount }
]

const linkColumns: TableColumn<LinkedRoom>[] = [
  { accessorKey: 'classroom_label', header: 'Aula', enableHiding: false },
  { accessorKey: 'schoolName', header: 'Escuela' },
  { accessorKey: 'schoolCode', header: 'Código institucional' },
  { accessorKey: 'municipality', header: 'Municipio' },
  { accessorKey: 'province', header: 'Provincia' },
  { accessorKey: 'grade_label', header: 'Grado' },
  { accessorKey: 'period_key', header: 'Período' }
]
const linkFilters: TableFilter<LinkedRoom>[] = [
  { id: 'school', label: 'Escuela', kind: 'choice', value: row => row.schoolName },
  { id: 'grade', label: 'Grado', kind: 'choice', value: row => row.grade_label },
  { id: 'province', label: 'Provincia', kind: 'choice', value: row => row.province }
]
const linkExport: TableExportColumn<LinkedRoom>[] = [
  { header: 'Aula', value: row => row.classroom_label },
  { header: 'Escuela', value: row => row.schoolName },
  { header: 'Código institucional', value: row => row.schoolCode },
  { header: 'Municipio', value: row => row.municipality },
  { header: 'Provincia', value: row => row.province },
  { header: 'Grado', value: row => row.grade_label },
  { header: 'Período', value: row => row.period_key }
]

function registerSchool(body: SchoolRegistration) {
  return submit({ action: 'school', ...body }, (id) => {
    lastSchool.value = id
    schoolOpen.value = false
  })
}

function linkClassroom(body: ClassroomLink) {
  return submit({ action: 'link', ...body }, (id) => {
    lastLink.value = id
    linkOpen.value = false
  })
}
</script>

<template>
  <div class="relative w-full min-w-0">
    <h1 class="sr-only">
      Escuelas y municipios
    </h1>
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
      title="No pude cargar el catálogo."
    >
      <template #actions>
        <UButton
          label="Reintentar"
          color="neutral"
          variant="outline"
          @click="refresh()"
        />
      </template>
    </UAlert>
    <p
      v-else-if="pending && !data"
      class="m-4"
      role="status"
    >
      Cargando el catálogo…
    </p>
    <CustomTabs
      v-else-if="data"
      v-model="activeTab"
      :items="tabs"
      dashboard-aligned
      :ui="{ list: 'max-sm:gap-x-2', leadingIcon: 'max-[359px]:hidden', content: 'w-full min-w-0 px-4 pb-5 sm:px-6' }"
    >
      <template #actions>
        <RegisterSchoolModal
          v-if="activeTab === 'schools'"
          v-model:open="schoolOpen"
          :municipalities="data.municipalities"
          :busy="busy"
          @save="registerSchool"
        />
        <LinkClassroomModal
          v-else-if="activeTab === 'linked'"
          v-model:open="linkOpen"
          :classrooms="rows.unlinked"
          :schools="rows.schools"
          :busy="busy"
          @save="linkClassroom"
        />
      </template>
      <template #schools>
        <TerritorialTable
          v-model:view-context="schoolContext"
          :rows="schoolRows"
          :on-row-select="openSchool"
          :columns="schoolColumns"
          :filters="schoolFilters"
          :export-columns="schoolExport"
          :selection-scope="lastSchool"
          title="Escuelas registradas"
          file-name="rankup-escuelas"
          :empty="schoolRows.length ? 'No hay escuelas que coincidan con los filtros.' : 'Todavía no hay escuelas registradas.'"
        >
          <template #name-cell="{ row }">
            <UButton
              variant="link"
              class="p-0 text-left"
              :label="row.original.name"
              :aria-label="'Ver detalles de ' + row.original.name + ' · ' + row.original.school_code"
              :to="schoolPath(row.original.id)"
              @click="rememberSchools"
            />
          </template>
        </TerritorialTable>
      </template>
      <template #municipalities>
        <UFormField
          label="Cambiar provincia"
          help="Elige otra provincia para ver sus municipios. La tabla solo muestra una provincia a la vez."
          class="mb-4 max-w-md"
        >
          <USelectMenu
            v-model="municipalityProvince"
            :items="provinceOptions"
            value-key="value"
            placeholder="Selecciona una provincia"
            :search-input="{ placeholder: 'Buscar provincia…' }"
            class="w-full"
          />
        </UFormField>
        <TerritorialTable
          v-if="municipalityProvince"
          :rows="provinceMunicipalities"
          :selection-scope="municipalityProvince"
          :columns="municipalityColumns"
          :filters="municipalityFilters"
          :export-columns="municipalityExport"
          :title="'Municipios de ' + provinceLabel"
          file-name="rankup-municipios"
          :empty="provinceMunicipalities.length ? 'No hay municipios que coincidan con los filtros.' : 'No hay municipios oficiales para esta provincia.'"
        />
        <p
          v-else
          class="text-sm text-muted"
        >
          Elige una provincia para ver sus municipios y cuántas escuelas hay en cada uno.
        </p>
      </template>
      <template #linked>
        <TerritorialTable
          :rows="linkRows"
          :columns="linkColumns"
          :filters="linkFilters"
          :export-columns="linkExport"
          :selection-scope="lastLink"
          title="Aulas vinculadas a escuelas"
          file-name="rankup-aulas-vinculadas"
          :empty="linkRows.length ? 'No hay aulas que coincidan con los filtros.' : 'Todavía no hay aulas vinculadas.'"
        />
      </template>
    </CustomTabs>
  </div>
</template>
