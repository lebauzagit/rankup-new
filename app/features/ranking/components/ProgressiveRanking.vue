<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import type { RankingRow } from '../../../../shared/types/ranking'
import { useCompetitionEntries, getStanding, setScopeConsent } from '../repositories/checkpoints'

const scopes = [
  { value: 'classroom', label: 'Aula' }, { value: 'school', label: 'Escuela' },
  { value: 'municipality', label: 'Municipio' }, { value: 'province', label: 'Provincia' },
  { value: 'country', label: 'País' }
]
const modes = [{ value: 'cumulative', label: 'Acumulado' }, { value: 'period', label: 'Por período' }]
const { data: entries, error: loadError, status } = useCompetitionEntries()
const entry = ref<string>()
const scope = ref('classroom')
const mode = ref('cumulative')
const history = ref('current')
const page = ref(1)
const current = computed(() => entries.value?.find(item => item.id === entry.value))
const result = ref<Awaited<ReturnType<typeof getStanding>>>()
const pending = ref(false)
const saving = ref(false)
const failed = ref(false)
const toast = useToast()
const number = new Intl.NumberFormat('es', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const columns: TableColumn<RankingRow>[] = [
  { accessorKey: 'position', header: 'Posición' },
  { accessorKey: 'alias', header: 'Alias' },
  { accessorKey: 'score', header: 'Puntos / 100', meta: { class: { th: 'text-right', td: 'text-right tabular-nums' } } }
]
const statuses: Record<string, string> = { pending: 'En revisión', returned: 'Devuelta para corregir', missing: 'Falta enviar' }
let revision = 0
async function load() {
  const id = ++revision
  result.value = undefined
  failed.value = false
  if (!entry.value) return
  pending.value = true
  try {
    const data = await getStanding(entry.value, scope.value, mode.value, history.value, page.value)
    if (revision !== id) return
    if (page.value > 1 && !data.rows.length) page.value = 1
    else result.value = data
  } catch {
    if (revision === id) failed.value = true
  } finally {
    if (revision === id) pending.value = false
  }
}
watch(entries, (items) => {
  entry.value = items?.[0]?.id
}, { immediate: true })
watch([entry, scope, mode], () => {
  history.value = 'current'
}, { flush: 'sync' })
watch([entry, scope, mode, history], () => {
  page.value = 1
}, { flush: 'sync' })
watch([entry, scope, mode, history, page], load, { immediate: true })
async function toggle() {
  if (!entry.value || !result.value || saving.value) return
  saving.value = true
  try {
    await setScopeConsent(entry.value, scope.value, !result.value.enabled)
    toast.add({ title: 'Participación actualizada', color: 'success' })
    await load()
  } catch {
    toast.add({ title: 'No se pudo confirmar tu participación', color: 'error' })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <section class="space-y-5">
    <h1 class="text-2xl font-semibold">
      Escalafón progresivo
    </h1>
    <UAlert
      v-if="loadError"
      color="error"
      title="No se pudieron consultar tus matrículas."
    />
    <p v-else-if="status === 'success' && !entries?.length">
      Necesitas una matrícula aprobada para consultar tu escalafón.
    </p>
    <template v-if="entries?.length">
      <div class="flex flex-wrap items-end gap-3">
        <UFormField label="Matrícula">
          <USelect
            v-model="entry"
            :items="entries"
            value-key="id"
            :disabled="saving"
          />
        </UFormField>
        <UFormField label="Ámbito">
          <USelect
            v-model="scope"
            :items="scopes"
            :disabled="saving"
          />
        </UFormField>
        <UFormField label="Clasificación">
          <USelect
            v-model="mode"
            :items="modes"
            :disabled="saving"
          />
        </UFormField>
        <UFormField
          v-if="result?.history.length"
          label="Historial"
        >
          <USelect
            v-model="history"
            :disabled="saving"
            :items="[{ value: 'current', label: 'Vigente' }, ...result.history.map(h => ({ value: h.id, label: h.starts + ' · ' + h.label }))]"
          />
        </UFormField>
        <UButton
          variant="outline"
          :loading="pending"
          :disabled="saving"
          @click="load"
        >
          Actualizar
        </UButton>
      </div>
      <UAlert
        v-if="failed"
        color="warning"
        title="No se pudo consultar este corte. Vuelve a actualizar."
      />
      <p v-else-if="result?.unlinked">
        Falta vincular el aula al ámbito seleccionado.
      </p>
      <template v-else-if="result">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <p class="text-sm text-muted">
            Participar comparte tu alias, posición y puntaje en este ámbito para ambas modalidades.
          </p>
          <UButton
            v-if="current?.active || result.enabled"
            :loading="saving"
            variant="soft"
            @click="toggle"
          >
            {{ result.enabled ? 'Retirar participación' : 'Participar con alias' }}
          </UButton>
        </div>
        <p v-if="!result.cut || !result.me">
          No hay un corte vigente para esta selección.
        </p>
        <template v-else>
          <UCard>
            <div class="flex flex-wrap items-center gap-2">
              <h2 class="text-lg font-semibold">
                {{ result.cut.label }} · {{ result.cut.period }}
              </h2>
              <UBadge variant="subtle">
                {{ result.cut.final ? 'Definitivo' : 'Provisional' }}
              </UBadge>
              <UBadge
                v-if="history !== 'current'"
                color="neutral"
              >
                Histórico
              </UBadge>
              <UBadge
                v-if="result.cut.corrected"
                color="warning"
              >
                Rectificado
              </UBadge>
            </div>
            <p class="mt-2 text-sm text-muted">
              {{ result.cut.starts }} – {{ result.cut.ends }} · Mínimo de {{ result.cut.minimum }} asignaturas
            </p>
            <p
              v-if="result.cut.updated"
              class="text-sm text-muted"
            >
              Actualizado el {{ new Date(result.cut.updated).toLocaleString('es') }}
            </p>
            <div
              v-if="result.me.position"
              class="mt-4 flex flex-wrap gap-5 text-xl font-semibold tabular-nums"
            >
              <span>Puesto {{ result.me.position }} de {{ result.total }}</span>
              <span>{{ number.format(result.me.score ?? 0) }} / 100</span>
              <span>{{ result.me.change === null ? 'Sin referencia anterior' : result.me.change === 0 ? 'Sin cambios' : (result.me.change > 0 ? 'Subes ' : 'Bajas ') + Math.abs(result.me.change) }}</span>
            </div>
            <template v-if="history === 'current'">
              <p class="mt-4 font-medium">
                {{ result.me.certified }} de {{ result.me.required }} evaluaciones certificadas · {{ result.me.subjects }} asignaturas
              </p>
              <p v-if="!result.enabled">
                Participación desactivada.
              </p>
              <p v-else-if="result.me.certified < result.me.required">
                Te faltan {{ result.me.required - result.me.certified }} certificaciones. <NuxtLink
                  to="/grades"
                  class="text-primary underline"
                >Revisar mis notas</NuxtLink>
              </p>
              <p v-else-if="!result.me.position">
                Cumples los requisitos. Aún no hay suficientes participantes para publicar.
              </p>
              <details class="mt-4 text-sm">
                <summary class="cursor-pointer font-medium">
                  Cómo se calcula mi puntuación
                </summary>
                <p class="my-2">
                  Cada asignatura pesa igual. Normalizamos las notas sobre 100 y promediamos cada tipo. Los pesos de sistemáticas (20), parciales (30) y finales (50) se dividen por la suma de los pesos incluidos.
                </p>
                <ul class="space-y-1">
                  <li
                    v-for="item in result.details"
                    :key="item.name"
                  >
                    {{ item.name }} · {{ item.score === null ? statuses[item.status] : item.score + ' / ' + item.max }}
                  </li>
                </ul>
                <h3
                  v-if="result.extras?.length"
                  class="mt-3 font-medium"
                >
                  Certificadas fuera del corte
                </h3>
                <ul>
                  <li
                    v-for="item in result.extras"
                    :key="item.name"
                  >
                    {{ item.name }} · {{ item.future ? 'Período posterior' : 'No incluida en este conjunto' }}
                  </li>
                </ul>
              </details>
            </template>
          </UCard>
          <CustomTable
            v-model:remote-page="page"
            :remote-total="result.total"
            :columns="columns"
            :data="result.rows"
            readonly
            caption="Posiciones del corte seleccionado"
            title="Posiciones por alias"
            empty="Resultados reservados por privacidad o participación insuficiente."
          >
            <template #score-cell="{ row }">
              {{ number.format(row.original.score) }}
            </template>
          </CustomTable>
        </template>
      </template>
    </template>
  </section>
</template>
