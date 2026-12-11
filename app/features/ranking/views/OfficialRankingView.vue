<script setup lang="ts">
import { rankingInteractionLocked } from '../utils/interaction-state'

const selected = ref<string>()
const selectedCycle = ref<string>()
const toast = useToast()
const busy = ref(false)
const number = new Intl.NumberFormat('es', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const { data, status, error, refresh } = useFetch('/api/ranking', {
  server: false,
  query: computed(() => ({ ...(selected.value ? { board: selected.value } : {}), ...(selectedCycle.value ? { cycle: selectedCycle.value } : {}) }))
})
const interactionLocked = computed(() => rankingInteractionLocked(busy.value, status.value))
const choice = computed({
  get: () => selected.value ?? data.value?.board?.id,
  set: (id: string | undefined) => {
    if (interactionLocked.value) return
    selectedCycle.value = undefined
    selected.value = id
  }
})
const cycleChoice = computed({
  get: () => selectedCycle.value ?? data.value?.cycle?.id,
  set: (id: string | undefined) => {
    if (!interactionLocked.value) selectedCycle.value = id
  }
})
const options = computed(() => (data.value?.boards ?? []).map(board => ({
  value: board.id,
  label: [board.school_label, board.grade_label, board.period_key].join(' · ')
})))

async function setParticipation(enrollmentId: string, optedIn: boolean) {
  if (interactionLocked.value) return
  busy.value = true
  try {
    const boardId = data.value?.board?.id
    const cycleId = data.value?.cycle?.id
    const result = await $fetch('/api/ranking/preferences', { method: 'POST', body: { enrollmentId, optedIn, boardId, cycleId } })
    if (data.value) data.value = {
      ...data.value,
      rows: data.value.board?.id === result.boardId && (data.value.cycle?.id ?? null) === result.cycleId ? result.rows ?? [] : data.value.rows,
      enrollments: data.value.enrollments.map(item => item.id === enrollmentId ? { ...item, preference: result.preference } : item)
    }
    if (boardId && result.rows === null) toast.add({ title: 'Participación guardada. Actualiza para comprobar la clasificación.', color: 'warning' })
    toast.add({ title: optedIn
      ? 'Participación activada. Tu alias aparecerá cuando cumplas los requisitos.'
      : 'Participación desactivada. Tu alias no se mostrará.', color: 'success' })
  } catch {
    toast.add({ title: 'No se pudo cambiar tu participación. Intenta nuevamente.', color: 'error' })
  } finally {
    busy.value = false
  }
}

async function reload() {
  if (interactionLocked.value) return
  if (selected.value || selectedCycle.value) {
    selected.value = undefined
    selectedCycle.value = undefined
  } else await refresh()
}
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
    <header>
      <h1 class="text-2xl font-semibold">
        Ranking escolar
      </h1><p class="mt-2 text-muted">
        Compite desde el primer ciclo cerrado con sus evaluaciones certificadas.
      </p>
    </header>
    <p class="text-muted">
      Compara resultados de la misma escuela, grado, período y ciclo. La participación es voluntaria. En rankings con ciclos solo cuentan las evaluaciones del corte seleccionado; las futuras no te excluyen.
    </p>

    <div
      v-if="error"
      class="space-y-2"
    >
      <UAlert
        color="warning"
        title="No se pudo cargar el ranking."
      />
      <UButton
        variant="outline"
        :disabled="interactionLocked"
        @click="reload"
      >
        Volver a cargar
      </UButton>
    </div>
    <p
      v-if="!data && (status === 'pending' || status === 'idle')"
      role="status"
      class="text-muted"
    >
      Cargando ranking…
    </p>
    <template v-if="data">
      <UCard>
        <template #header>
          <h2 class="font-semibold">
            Tabla por escuela
          </h2>
        </template>
        <div
          v-if="options.length"
          class="space-y-4"
        >
          <UFormField
            label="Escuela, grado y período"
            name="board"
          >
            <USelectMenu
              v-model="choice"
              :items="options"
              value-key="value"
              :disabled="interactionLocked"
              :loading="status === 'pending'"
              class="w-full"
            />
          </UFormField>
          <UFormField
            v-if="data.cycles.length"
            label="Ciclo publicado"
            name="cycle"
          >
            <USelect
              v-model="cycleChoice"
              :items="data.cycles.map(item => ({ label: item.label, value: item.id }))"
              :disabled="interactionLocked"
              class="w-full"
            />
          </UFormField>
          <p class="text-sm text-muted">
            {{ data.cycle ? 'Puntuación del ciclo «' + data.cycle.label + '», normalizada sobre 100. No es una nota final del período.' : 'Cierre tradicional del período: requiere todas las evaluaciones certificadas, con pesos 20/30/50.' }}
          </p>
          <p
            v-if="data.moreBoards"
            class="text-sm text-muted"
          >
            Se muestran las primeras 100 tablas.
          </p>
          <UBadge
            v-if="data.board?.is_demo"
            color="neutral"
            variant="subtle"
          >
            Datos ficticios
          </UBadge>
          <p
            v-if="!data.rows.length"
            class="text-muted"
          >
            No hay suficientes participantes elegibles para mostrar este corte, o todavía faltan certificaciones y participación voluntaria. No se publican grupos por debajo del umbral de privacidad.
          </p>
          <div
            v-else
            class="overflow-x-auto"
          >
            <table class="w-full text-sm">
              <caption class="sr-only">
                Posiciones por alias
              </caption>
              <thead>
                <tr class="border-b border-default text-left">
                  <th
                    scope="col"
                    class="p-2"
                  >
                    Posición
                  </th>
                  <th
                    scope="col"
                    class="p-2"
                  >
                    Alias
                  </th>
                  <th
                    scope="col"
                    class="p-2 text-right"
                  >
                    Puntaje / 100
                  </th>
                </tr>
              </thead>
              <tbody class="divide-y divide-default">
                <tr
                  v-for="row in data.rows"
                  :key="row.alias"
                >
                  <td class="p-2">
                    {{ row.position }}
                  </td>
                  <td class="p-2">
                    {{ row.alias }}
                  </td>
                  <td class="p-2 text-right tabular-nums">
                    {{ number.format(row.score) }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p
            v-if="data.rows.length === 100"
            class="text-sm text-muted"
          >
            Se muestran hasta 100 resultados.
          </p>
        </div>
        <p
          v-else
          class="text-muted"
        >
          No hay tablas habilitadas para consultar.
        </p>
      </UCard>

      <UCard v-if="data.enrollments.length">
        <template #header>
          <h2 class="font-semibold">
            Mi participación
          </h2>
        </template>
        <p class="mb-3 text-sm text-muted">
          La participación se activa por matrícula. RankUp genera tu alias, sin usar tu nombre ni tu correo. Puedes retirarlo cuando quieras. Certifica el conjunto del ciclo en Mis notas; estar inscrito no garantiza aparecer mientras falten requisitos o la publicación del corte.
        </p>
        <ul class="divide-y divide-default">
          <li
            v-for="item in data.enrollments"
            :key="item.id"
            class="flex flex-wrap items-center justify-between gap-3 py-3"
          >
            <div>
              <p class="font-medium">
                {{ item.classroom.school_name }} · {{ item.classroom.grade_label }} · {{ item.classroom.classroom_label }}
              </p>
              <p class="text-sm text-muted">
                {{ item.period_key }} · {{ item.preference?.alias ?? 'Sin alias asignado' }}
              </p>
            </div>
            <UButton
              :color="item.preference?.opted_in ? 'neutral' : 'primary'"
              :variant="item.preference?.opted_in ? 'outline' : 'solid'"
              :disabled="interactionLocked"
              @click="setParticipation(item.id, !item.preference?.opted_in)"
            >
              {{ item.preference?.opted_in ? 'Retirar mi alias' : 'Participar con alias' }}
            </UButton>
          </li>
        </ul>
      </UCard>
    </template>
  </div>
</template>
