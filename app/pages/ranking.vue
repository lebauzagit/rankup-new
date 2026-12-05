<script setup lang="ts">
definePageMeta({ layout: 'dashboard', middleware: 'auth' })
useSeoMeta({ title: 'Ranking oficial | RankUp', titleTemplate: '%s', robots: 'noindex' })

const selected = ref<string>()
const busy = ref(false)
const notice = ref('')
const failure = ref('')
const number = new Intl.NumberFormat('es', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const { data, status, error, refresh } = useFetch('/api/ranking', {
  server: false,
  query: computed(() => selected.value ? { board: selected.value } : {})
})
const choice = computed({
  get: () => selected.value ?? data.value?.board?.id,
  set: (id: string | undefined) => { selected.value = id }
})
const options = computed(() => (data.value?.boards ?? []).map(board => ({
  value: board.id,
  label: [board.school_label, board.grade_label, board.period_key].join(' · ')
})))

async function setParticipation(enrollmentId: string, optedIn: boolean) {
  if (busy.value) return
  busy.value = true
  notice.value = ''
  failure.value = ''
  try {
    await $fetch('/api/ranking/preferences', { method: 'POST', body: { enrollmentId, optedIn } })
    notice.value = optedIn
      ? 'Participación activada. Tu alias aparecerá cuando cumplas los requisitos.'
      : 'Participación desactivada. Tu alias no se mostrará.'
    await refresh()
  } catch {
    failure.value = 'No se pudo cambiar tu participación. Intenta nuevamente.'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="mx-auto max-w-4xl space-y-6">
    <p class="text-muted">
      Compara resultados de la misma escuela, grado y período. Para aparecer, debes participar voluntariamente y tener certificadas todas las evaluaciones previstas.
    </p>
    <UAlert
      v-if="notice"
      color="success"
      :title="notice"
      role="status"
    />
    <UAlert
      v-if="failure"
      color="error"
      :title="failure"
      role="alert"
    />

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
        @click="selected = undefined; refresh()"
      >
        Volver a cargar
      </UButton>
    </div>
    <p
      v-else-if="status === 'pending' || status === 'idle'"
      role="status"
      class="text-muted"
    >
      Cargando ranking…
    </p>
    <template v-else-if="data">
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
              class="w-full"
            />
          </UFormField>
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
            Todavía no hay resultados que se puedan mostrar.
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
          La participación se activa por matrícula. RankUp genera tu alias, sin usar tu nombre ni tu correo. Puedes retirarlo cuando quieras.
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
              :disabled="busy"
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
