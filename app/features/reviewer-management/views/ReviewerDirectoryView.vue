<script setup lang="ts">
import type { TableColumn, TableRow } from '@nuxt/ui'
import { adjacentListItems } from '~~/shared/utils/list-navigation'
import type { TableViewContext } from '~~/shared/utils/table-tools'
import AdminInvitation from '~/components/account/AdminInvitation.vue'
import { useReviewerDirectory } from '../repositories/directory'

const route = useRoute()
const schoolId = computed(() => typeof route.query.escuela === 'string' ? route.query.escuela : undefined)
const reviewerId = computed(() => typeof route.params.id === 'string' ? route.params.id : undefined)
const inviteOpen = ref(false)
const tabs = [{ label: 'Revisores', value: 'reviewers', slot: 'reviewers', icon: 'i-lucide-users-round' }]
const tableContexts = useState<Record<string, TableViewContext>>('rankup-reviewer-directory-contexts', () => ({}))
const tableContext = computed({
  get: () => tableContexts.value[schoolId.value ?? ''] ?? { filters: {}, page: 1 },
  set: (context) => { if (schoolId.value) tableContexts.value[schoolId.value] = context }
})
const { data: territory, status: territoryStatus, error: territoryError, refresh: refreshTerritory } = useFetch('/api/catalog/territory', { server: false })
const options = computed(() => (territory.value?.schools ?? []).map((school) => {
  const municipality = territory.value?.municipalities.find(item => item.id === school.municipality_id)
  return { value: school.id, label: [school.name, municipality?.name, municipality?.region_name, school.school_code].filter(Boolean).join(' · ') }
}))
const selectedSchool = computed(() => options.value.find(option => option.value === schoolId.value))
const { data, status, error, refresh } = useReviewerDirectory(schoolId)
const rows = computed(() => data.value?.schoolId === schoolId.value ? data.value?.reviewers ?? [] : [])
type Reviewer = (typeof rows.value)[number]
type Classroom = Reviewer['classrooms'][number]
const current = computed(() => rows.value.find(row => row.id === reviewerId.value))
const columns: TableColumn<Reviewer>[] = [
  { id: 'name', header: 'Revisor' },
  { id: 'assigned', header: 'Aulas asignadas', accessorFn: row => row.classrooms.length }
]
const classroomColumns: TableColumn<Classroom>[] = [
  { accessorKey: 'label', header: 'Aula' },
  { accessorKey: 'grade', header: 'Grado' },
  { accessorKey: 'period', header: 'Curso o período' }
]
const listPath = computed(() => schoolId.value ? '/reviewers?escuela=' + encodeURIComponent(schoolId.value) : '/reviewers')
function detailPath(id: string) {
  return '/reviewers/' + encodeURIComponent(id) + '?escuela=' + encodeURIComponent(schoolId.value ?? '')
}
const neighbors = computed(() => {
  const ids = rows.value.map(row => row.id)
  return adjacentListItems(ids, current.value?.id ?? '', new Set(ids))
})
const crumbs = computed(() => [
  { label: 'Gestión de revisores', to: listPath.value },
  { label: current.value?.name ?? 'Ficha del revisor', active: true }
])
function selectSchool(school: string | undefined) {
  void navigateTo({ path: '/reviewers', query: school ? { escuela: school } : {} })
}
function openReviewer(_: Event, row: TableRow<Reviewer>) {
  void navigateTo(detailPath(row.original.id))
}
</script>

<template>
  <div class="w-full min-w-0">
    <CustomBreadcrumb
      v-if="reviewerId"
      :items="crumbs"
      :previous-to="neighbors.previous ? detailPath(neighbors.previous) : undefined"
      :next-to="neighbors.next ? detailPath(neighbors.next) : undefined"
      previous-label="Revisor anterior"
      next-label="Revisor siguiente"
    />
    <CustomTabs
      default-value="reviewers"
      dashboard-aligned
      :items="tabs"
      :ui="{ content: 'w-full min-w-0 space-y-4 px-4 pb-5 sm:px-6' }"
    >
      <template
        v-if="!reviewerId && territory"
        #actions
      >
        <UModal
          v-model:open="inviteOpen"
          title="Invitar revisor"
          description="Envía una invitación de RankUp vinculada a una escuela."
        >
          <UButton
            label="Invitar revisor"
            icon="i-lucide-user-plus"
            size="sm"
          />
          <template #body>
            <AdminInvitation
              :key="schoolId ?? 'no-school'"
              reviewer-only
              :initial-school-id="selectedSchool?.value"
              @sent="inviteOpen = false"
            />
          </template>
        </UModal>
      </template>
      <template #reviewers>
        <UAlert
          v-if="territoryError"
          color="error"
          title="No se pudo abrir la gestión de revisores."
          :description="territoryError.statusCode === 403 ? 'Solo los administradores del catálogo pueden acceder.' : 'Reintenta la carga de escuelas.'"
        >
          <template
            v-if="territoryError.statusCode !== 403"
            #actions
          >
            <UButton
              label="Reintentar"
              variant="outline"
              @click="refreshTerritory()"
            />
          </template>
        </UAlert>
        <p
          v-else-if="!territory"
          role="status"
          class="text-muted"
        >
          Cargando escuelas…
        </p>
        <template v-else>
          <UFormField
            v-if="!reviewerId"
            label="Escuela"
            help="Elige una escuela para ver sus revisores."
            class="max-w-xl"
            name="school"
          >
            <USelectMenu
              :model-value="schoolId"
              :items="options"
              value-key="value"
              placeholder="Selecciona una escuela"
              :search-input="{ placeholder: 'Buscar escuela…' }"
              :loading="territoryStatus === 'pending'"
              class="w-full"
              @update:model-value="selectSchool"
            />
          </UFormField>
          <UAlert
            v-if="!selectedSchool"
            color="neutral"
            :title="options.length ? 'Selecciona una escuela del catálogo.' : 'No hay escuelas registradas.'"
          />
          <UAlert
            v-else-if="error"
            color="error"
            title="No se pudieron cargar los revisores."
          >
            <template #actions>
              <UButton
                label="Reintentar"
                variant="outline"
                @click="refresh()"
              />
            </template>
          </UAlert>
          <p
            v-else-if="status === 'pending' || data?.schoolId !== schoolId"
            role="status"
            class="text-muted"
          >
            Cargando revisores…
          </p>
          <template v-else-if="!reviewerId">
            <UCard :ui="{ body: 'p-0 sm:p-0' }">
              <CustomTable
                v-model:view-context="tableContext"
                :data="rows"
                :columns="columns"
                :row-key="row => row.id"
                :on-row-select="openReviewer"
                :ui="{ tr: 'data-[selectable=true]:cursor-pointer' }"
                title="Revisores de la escuela"
                caption="Directorio de revisores de la escuela"
                empty="Esta escuela aún no tiene revisores activos."
                readonly
              >
                <template #name-cell="{ row }">
                  <NuxtLink
                    :to="detailPath(row.original.id)"
                    class="font-medium text-primary underline-offset-4 hover:underline"
                    @click.stop
                  >
                    {{ row.original.name ?? 'Nombre no registrado' }}
                  </NuxtLink>
                </template>
              </CustomTable>
            </UCard>
            <p
              v-if="data?.more"
              class="text-sm text-muted"
            >
              Se muestran los primeros 100 revisores de esta escuela.
            </p>
          </template>
          <UAlert
            v-else-if="!current"
            color="neutral"
            title="El revisor no está disponible para esta escuela."
          />
          <template v-else>
            <h2 class="text-lg font-semibold">
              {{ current.name ?? 'Nombre no registrado' }}
            </h2>
            <p class="text-sm text-muted">
              {{ selectedSchool.label }}. Para asignar un aula, abre su ficha y usa Editar.
            </p>
            <UCard :ui="{ body: 'p-0 sm:p-0' }">
              <CustomTable
                :data="current.classrooms"
                :columns="classroomColumns"
                :row-key="row => row.id"
                title="Aulas asignadas"
                caption="Aulas asignadas al revisor en esta escuela"
                empty="El revisor todavía no tiene aulas asignadas en esta escuela."
                readonly
              >
                <template #label-cell="{ row }">
                  <NuxtLink
                    :to="'/classrooms/' + row.original.id"
                    class="font-medium text-primary underline-offset-4 hover:underline"
                  >
                    {{ row.original.label }}
                  </NuxtLink>
                </template>
              </CustomTable>
            </UCard>
          </template>
        </template>
      </template>
    </CustomTabs>
  </div>
</template>
