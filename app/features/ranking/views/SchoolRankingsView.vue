<script setup lang="ts">
import RankingCycleManager from '../components/RankingCycleManager.vue'

const { data, error, pending, refresh } = await useFetch('/api/catalog/school-rankings')
type Preview = {
  id: string
  published: boolean
  eligible: number
  minimum: number
  classrooms: { id: string, label: string }[]
}
type Change
  = | { action: 'create', classroomIds: string[] }
    | { action: 'preview', boardId: string }
    | { action: 'publish', boardId: string, eligible: number, confirmed: true }

const chosen = ref<string[]>([])
const current = ref<Preview | null>(null)
const cycleBoardId = ref<string>()
const cycleBoard = computed(() => data.value?.boards.find(board => board.id === cycleBoardId.value))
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

function openBoard(board: NonNullable<typeof data.value>['boards'][number]) {
  cycleBoardId.value = board.id
  if (board.managed) void change({ action: 'preview', boardId: board.id })
  else current.value = null
}

async function change(body: Change) {
  if (busy.value) return
  busy.value = true
  confirmed.value = false
  current.value = null
  try {
    const result = await $fetch('/api/catalog/school-rankings', { method: 'POST', body })
    if (result.kind === 'preview') current.value = result
    if (body.action !== 'preview') {
      if (body.action === 'create') chosen.value = []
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

function publish() {
  const item = current.value
  if (!item || item.published || item.eligible < item.minimum || !confirmed.value) return
  return change({ action: 'publish', boardId: item.id, eligible: item.eligible, confirmed: true })
}

function cyclePublished(context: { boardId: string, eligible: number, minimum: number }) {
  if (data.value) data.value = { ...data.value, boards: data.value.boards.map(board => board.id === context.boardId ? { ...board, published: true } : board) }
  if (current.value?.id === context.boardId) current.value = { ...current.value, published: true, eligible: context.eligible, minimum: context.minimum }
  confirmed.value = false
}
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
    <header>
      <h1 class="text-2xl font-semibold">
        Publicar ranking escolar
      </h1>
      <p class="mt-2 text-muted">
        Vincula aulas, revisa cuántos estudiantes cumplen y confirma la publicación cuando el ranking esté listo.
      </p>
    </header>

    <UAlert
      v-if="pending && !data"
      title="Cargando rankings…"
    />
    <UAlert
      v-else-if="error?.statusCode === 403"
      color="warning"
      title="Área reservada a administradores del catálogo."
    />
    <UAlert
      v-else-if="error && !data"
      color="error"
      title="No pude cargar la administración de rankings."
    />
    <template v-if="data">
      <UCard>
        <template #header>
          <h2 class="font-semibold">
            Crear borrador
          </h2>
        </template>
        <p
          v-if="!choices.length"
          class="text-muted"
        >
          No hay aulas disponibles. Crea un aula en Aulas y revisores con un plan activado.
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
          <UButton
            label="Guardar borrador"
            :disabled="!chosen.length || busy"
            @click="change({ action: 'create', classroomIds: chosen })"
          />
        </div>
      </UCard>
      <UCard>
        <template #header>
          <h2 class="font-semibold">
            Borradores y rankings publicados
          </h2>
        </template>
        <p
          v-if="!data.boards.length"
          class="text-muted"
        >
          Todavía no has preparado ningún ranking desde aquí.
        </p>
        <ul
          v-else
          class="divide-y divide-default"
        >
          <li
            v-for="board in data.boards"
            :key="board.id"
            class="flex flex-wrap items-center justify-between gap-3 py-3"
          >
            <div>
              <p class="font-medium">
                {{ board.school_label }}
              </p>
              <p class="text-sm text-muted">
                Grado {{ board.grade_label }} · {{ board.period_key }}
              </p>
            </div>
            <div class="flex items-center gap-2">
              <UBadge
                :color="board.published ? 'success' : 'neutral'"
                variant="soft"
              >
                {{ board.published ? 'Publicado' : 'Borrador' }}
              </UBadge>
              <UButton
                color="neutral"
                variant="outline"
                :label="board.managed ? 'Vista previa y ciclos' : 'Gestionar ciclos'"
                :disabled="busy"
                @click="openBoard(board)"
              />
            </div>
          </li>
        </ul>
      </UCard>
      <RankingCycleManager
        v-if="cycleBoard"
        :board-id="cycleBoard.id"
        :board-label="[cycleBoard.school_label, cycleBoard.grade_label, cycleBoard.period_key].join(' · ')"
        @published="cyclePublished"
      />
      <UCard v-if="current">
        <template #header>
          <h2 class="font-semibold">
            Vista previa
          </h2>
        </template>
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
            Solo cuentan las matrículas aprobadas con participación aceptada y todas las certificaciones del corte activo; sin ciclos, se exige el período completo.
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
      </UCard>
    </template>
  </div>
</template>
