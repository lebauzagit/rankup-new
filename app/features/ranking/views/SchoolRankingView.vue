<script setup lang="ts">
import RankingCycleManager from '../components/RankingCycleManager.vue'
import CheckpointManager from '../components/CheckpointManager.vue'
import type { TableColumn, TableRow } from '@nuxt/ui'
import type { SchoolRankingChange } from '../repositories/ranking'
import { saveSchoolRanking, useSchoolRankings } from '../repositories/ranking'

const { data, error, pending, refresh } = await useSchoolRankings()
type Board = NonNullable<typeof data.value>['boards'][number]
const tab = ref<string | number>('drafts')
const tabs = [
  { label: 'Cortes oficiales', value: 'cuts', slot: 'cuts', icon: 'i-lucide-calendar-range' },
  { label: 'Borradores', value: 'drafts', slot: 'boards', icon: 'i-lucide-file-text' },
  { label: 'Publicados', value: 'published', slot: 'boards', icon: 'i-lucide-megaphone' }
]
const columns: TableColumn<Board>[] = [
  { accessorKey: 'school_label', header: 'Escuela', enableHiding: false },
  { accessorKey: 'grade_label', header: 'Grado' },
  { accessorKey: 'period_key', header: 'Período' },
  { accessorKey: 'published', header: 'Estado' }
]
const boards = computed(() => (data.value?.boards ?? []).filter(board => board.published === (tab.value === 'published')))
const createOpen = ref(false)
const previewOpen = ref(false)
const cycleBoard = ref<Board>()

type Preview = {
  id: string
  published: boolean
  eligible: number
  minimum: number
  classrooms: { id: string, label: string }[]
}
const chosen = ref<string[]>([])
const current = ref<Preview | null>(null)
const confirmed = ref(false)
const previewBoard = computed(() => data.value?.boards.find(board => board.id === current.value?.id))
const toast = useToast()
const busy = ref(false)
const selected = computed(() => data.value?.classrooms.find(c => c.id === chosen.value[0]))
const choices = computed(() => {
  const first = selected.value
  if (!first) return data.value?.classrooms ?? []
  return (data.value?.classrooms ?? []).filter(c =>
    c.school_name.trim().toLowerCase() === first.school_name.trim().toLowerCase()
    && c.grade_label === first.grade_label && c.period_key === first.period_key
  )
})

function toggle(id: string) {
  if (busy.value) return
  chosen.value = chosen.value.includes(id)
    ? chosen.value.filter(value => value !== id)
    : [...chosen.value, id]
}

async function change(body: SchoolRankingChange) {
  if (busy.value) return
  busy.value = true
  confirmed.value = false
  if (body.action === 'publish') previewOpen.value = false
  current.value = null
  try {
    const result = await saveSchoolRanking(body)
    if (result.kind === 'preview') {
      current.value = result
      previewOpen.value = true
    }
    if (body.action !== 'preview') {
      if (body.action === 'create') {
        chosen.value = []
        createOpen.value = false
        tab.value = 'drafts'
      } else previewOpen.value = false
      toast.add({ title: body.action === 'create'
        ? 'Borrador guardado. Abre su vista previa para revisar si ya puede publicarse.'
        : 'Ranking publicado. Ya puede consultarse en Ranking oficial.', color: 'success' })
      await refresh()
      if (error.value) toast.add({ title: 'El cambio se guardó, pero no pude actualizar la lista. Recarga la página.', color: 'warning' })
    }
  } catch (cause) {
    const { statusCode } = cause as { statusCode?: number }
    if (statusCode === 403) toast.add({ title: 'Tu cuenta no tiene permiso para administrar rankings.', color: 'error' })
    else if (statusCode === 409) toast.add({ title: body.action === 'publish'
      ? 'Cambió la cantidad de participantes. Abre la vista previa antes de confirmar de nuevo.'
      : 'Ya existe un ranking para esta escuela, grado y período, o un aula ya está vinculada.', color: 'error' })
    else if (statusCode === 422) toast.add({ title: body.action === 'publish'
      ? 'Ya no se alcanza el mínimo de participantes. Abre la vista previa para comprobarlo.'
      : 'Selecciona aulas de la misma escuela, grado y período, con un plan activado.', color: 'error' })
    else toast.add({ title: 'No pude completar la operación. Recarga la lista e inténtalo de nuevo.', color: 'error' })
  } finally {
    busy.value = false
  }
}

function openPreview(_: Event, row: TableRow<Board>) {
  cycleBoard.value = row.original
  if (row.original.managed) void change({ action: 'preview', boardId: row.original.id })
  else {
    current.value = null
    previewOpen.value = true
  }
}

function publish() {
  const item = current.value
  if (!item || item.published || item.eligible < item.minimum || !confirmed.value) return
  return change({ action: 'publish', boardId: item.id, eligible: item.eligible, confirmed: true })
}
function cyclePublished(context: { boardId: string, eligible: number, minimum: number }) {
  if (data.value) data.value = { ...data.value, boards: data.value.boards.map(board => board.id === context.boardId ? { ...board, published: true } : board) }
  if (current.value?.id === context.boardId) current.value = { ...current.value, published: true, eligible: context.eligible, minimum: context.minimum }
}
</script>

<template>
  <div class="relative w-full min-w-0">
    <h1 class="sr-only">
      Publicar ranking escolar
    </h1>
    <UAlert
      v-if="pending && !data"
      class="m-4"
      title="Cargando rankings…"
    />
    <UAlert
      v-else-if="error?.statusCode === 403"
      class="m-4"
      color="warning"
      title="Área reservada a administradores del catálogo."
    />
    <UAlert
      v-else-if="error && !data"
      class="m-4"
      color="error"
      title="No pude cargar la administración de rankings."
    />
    <CustomTabs
      v-else-if="data"
      v-model="tab"
      dashboard-aligned
      :items="tabs"
      :ui="{ content: 'w-full min-w-0 px-4 pb-5 sm:px-6' }"
    >
      <template #cuts>
        <CheckpointManager />
      </template>
      <template
        v-if="tab !== 'cuts'"
        #actions
      >
        <UModal
          v-model:open="createOpen"
          title="Nuevo borrador"
          description="Vincula aulas de la misma escuela, grado y período."
          :dismissible="!busy"
          :close="!busy"
          :ui="{ content: 'max-w-2xl' }"
          @after:leave="chosen = []"
        >
          <UButton
            icon="i-lucide-plus"
            label="Nuevo borrador"
            size="sm"
          />
          <template #body>
            <p
              v-if="!choices.length"
              class="text-muted"
            >
              No hay aulas disponibles. Crea un aula en Aulas y supervisores con un plan activado.
            </p>
            <div
              v-else
              class="space-y-3"
            >
              <p class="text-sm text-muted">
                Elige aulas de la misma escuela, grado y período. La selección queda fija al crear el borrador.
              </p>
              <ul class="grid gap-2 sm:grid-cols-2">
                <li
                  v-for="room in choices"
                  :key="room.id"
                  class="rounded-md border border-default p-3"
                >
                  <UCheckbox
                    :model-value="chosen.includes(room.id)"
                    :disabled="busy || (chosen.length >= 100 && !chosen.includes(room.id))"
                    :label="room.school_name + ' · ' + room.classroom_label"
                    :description="'Grado ' + room.grade_label + ' · ' + room.period_key"
                    @update:model-value="toggle(room.id)"
                  />
                </li>
              </ul>
            </div>
          </template>
          <template #footer>
            <div class="flex w-full flex-wrap justify-end gap-2">
              <UButton
                label="Cancelar"
                color="neutral"
                variant="outline"
                :disabled="busy"
                @click="createOpen = false"
              />
              <UButton
                label="Guardar borrador"
                :loading="busy"
                :disabled="!chosen.length || busy"
                @click="change({ action: 'create', classroomIds: chosen })"
              />
            </div>
          </template>
        </UModal>
      </template>
      <template #boards>
        <UCard :ui="{ body: 'p-0 sm:p-0' }">
          <CustomTable
            :data="boards"
            :columns="columns"
            :row-key="board => board.id"
            :on-row-select="openPreview"
            :selection-scope="tab"
            :title="tab === 'published' ? 'Rankings publicados' : 'Borradores de ranking'"
            caption="Rankings escolares"
            :empty="tab === 'published' ? 'Todavía no hay rankings publicados.' : 'Todavía no hay borradores.'"
            :ui="{ tr: 'data-[selectable=true]:cursor-pointer focus-within:bg-elevated/60' }"
            readonly
          >
            <template #published-cell="{ row }">
              <UBadge
                :color="row.original.published ? 'success' : 'neutral'"
                variant="soft"
              >
                {{ row.original.published ? 'Publicado' : 'Borrador' }}
              </UBadge>
            </template>
            <template #school_label-cell="{ row }">
              <a
                href="#ranking-cycles"
                class="font-medium text-primary underline"
                @click.prevent="openPreview($event, row)"
              >{{ row.original.school_label }}</a>
            </template>
          </CustomTable>
        </UCard>
      </template>
    </CustomTabs>
    <UModal
      v-model:open="previewOpen"
      title="Vista previa del ranking"
      description="Revisa los requisitos antes de publicar."
      :ui="{ content: 'max-w-5xl' }"
    >
      <template #body>
        <RankingCycleManager
          v-if="cycleBoard"
          :board-id="cycleBoard.id"
          :board-label="[cycleBoard.school_label, cycleBoard.grade_label, cycleBoard.period_key].join(' · ')"
          @published="cyclePublished"
        />
        <div v-if="current">
          <div class="space-y-3">
            <p
              v-if="previewBoard"
              class="font-medium"
            >
              {{ previewBoard.school_label }} · Grado {{ previewBoard.grade_label }} · {{ previewBoard.period_key }}
            </p>
            <p>Aulas vinculadas: {{ current.classrooms.map(room => room.label).join(', ') }}.</p>
            <p><strong>{{ current.eligible }}</strong> estudiantes cumplen los requisitos. Mínimo: {{ current.minimum }}.</p>
            <p class="text-sm text-muted">
              Solo cuentan las matrículas aprobadas con las certificaciones del ciclo activo y participación aceptada; sin ciclos se exige el período completo.
              No se muestran nombres ni notas individuales en esta vista.
            </p>
            <template v-if="!current.published && current.eligible >= current.minimum">
              <UCheckbox
                v-model="confirmed"
                label="Confirmo que quiero mostrar este ranking a los usuarios con sesión iniciada."
              />
              <UButton
                label="Publicar ranking"
                :disabled="!confirmed || busy"
                @click="publish"
              />
            </template>
            <UAlert
              v-else-if="current.eligible < current.minimum"
              color="warning"
              title="Aún no se alcanza el mínimo de participantes."
            />
          </div>
        </div>
      </template>
    </UModal>
  </div>
</template>
