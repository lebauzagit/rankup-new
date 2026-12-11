<script setup lang="ts">
import type { CyclePreview } from '../../../../shared/features/ranking/types'

const props = defineProps<{ boardId: string, boardLabel?: string }>()
const emit = defineEmits<{ published: [context: { boardId: string, eligible: number, minimum: number }] }>()
const { data, error, status, refresh } = useFetch('/api/catalog/ranking-cycles', { query: computed(() => ({ board: props.boardId })) })
type Cycle = NonNullable<typeof data.value>['cycles'][number]
const selectedId = ref<string>()
const selected = computed(() => data.value?.cycles.find(item => item.id === selectedId.value))
const label = ref('')
const examIds = ref<string[]>([])
const subject = ref('all')
const kind = ref('all')
const page = ref(1)
const busy = ref(false)
const closeConfirmed = ref(false)
const publishConfirmed = ref(false)
const preview = ref<CyclePreview>()
const toast = useToast()
const editable = computed(() => !selected.value?.closed_at)
const unsaved = computed(() => !!selected.value && (label.value !== selected.value.label
  || [...examIds.value].sort().join() !== selected.value.exams.map(exam => exam.id).sort().join()))
const visibleExams = computed(() => (data.value?.exams ?? []).filter(exam => (subject.value === 'all' || exam.subject_label === subject.value) && (kind.value === 'all' || exam.ranking_kind === kind.value)))
const shown = computed(() => visibleExams.value.slice((page.value - 1) * 50, page.value * 50))
const subjectOptions = computed(() => [...new Set(data.value?.exams.map(exam => exam.subject_label) ?? [])].map(value => ({ value, label: value })))
watch([subject, kind], () => {
  page.value = 1
})
function choose(cycle?: Cycle) {
  selectedId.value = cycle?.id
  label.value = cycle?.label ?? ''
  examIds.value = cycle?.exams.map(exam => exam.id) ?? []
  preview.value = undefined
  closeConfirmed.value = false
  publishConfirmed.value = false
}
watch(() => props.boardId, () => choose())
function toggle(id: string, checked: boolean) {
  examIds.value = checked ? [...new Set([...examIds.value, id])] : examIds.value.filter(value => value !== id)
}
async function change(action: 'save' | 'close' | 'preview' | 'publish') {
  if (busy.value) return
  if (action !== 'save' && !selected.value) return
  if (action === 'close' && (!closeConfirmed.value || unsaved.value)) return
  if (action === 'publish' && (!preview.value || !publishConfirmed.value)) return
  const boardId = props.boardId
  busy.value = true
  try {
    const body = action === 'save'
      ? { action, boardId: props.boardId, cycleId: selected.value?.id, revision: selected.value?.revision, label: label.value, examIds: examIds.value }
      : action === 'close'
        ? { action, boardId: props.boardId, cycleId: selected.value!.id, revision: selected.value!.revision, confirmed: true as const }
        : action === 'publish'
          ? { action, boardId: props.boardId, cycleId: selected.value!.id, eligible: preview.value!.eligible, confirmed: true as const }
          : { action, boardId: props.boardId, cycleId: selected.value!.id }
    const result = await $fetch('/api/catalog/ranking-cycles', { method: 'POST', body })
    if (props.boardId !== boardId) {
      if (action === 'publish' && result.kind === 'preview') emit('published', { boardId, eligible: result.preview.eligible, minimum: result.preview.minimum })
      return
    }
    if (result.kind === 'cycle') {
      if (data.value) data.value = { ...data.value, cycles: [...data.value.cycles.filter(item => item.id !== result.cycle.id), result.cycle].sort((a, b) => a.sequence - b.sequence) }
      choose(result.cycle)
    } else {
      preview.value = result.preview
      if (action === 'publish' && data.value) {
        data.value = { ...data.value, cycles: data.value.cycles.map(item => item.id === selectedId.value ? { ...item, published_at: result.preview.published_at } : item) }
        emit('published', { boardId, eligible: result.preview.eligible, minimum: result.preview.minimum })
      }
    }
    publishConfirmed.value = false
    if (action !== 'preview') toast.add({ title: action === 'save' ? 'Ciclo guardado.' : action === 'close' ? 'Ciclo cerrado. Sus requisitos quedan fijados.' : 'Ciclo publicado. Ya se puede competir con estas evaluaciones.', color: 'success' })
  } catch (cause) {
    preview.value = undefined
    publishConfirmed.value = false
    const code = (cause as { statusCode?: number }).statusCode
    toast.add({ title: code === 409 ? 'El ciclo o la vista previa cambió. Actualiza antes de continuar.' : code === 422 ? 'Comprueba la selección: todas las asignaturas necesitan los mismos tipos de componente, o faltan participantes para publicar.' : 'No se pudo completar la operación del ciclo.', color: 'error' })
  } finally { busy.value = false }
}
</script>

<template>
  <UCard>
    <template #header>
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 class="font-semibold">
            Ciclos de competición
          </h2>
          <p
            v-if="boardLabel"
            class="text-sm font-medium"
          >
            {{ boardLabel }}
          </p>
          <p class="text-sm text-muted">
            Define un corte común. Puede contener sistemáticas, controles parciales o pruebas finales.
          </p>
        </div><UButton
          variant="outline"
          color="neutral"
          :disabled="busy"
          @click="choose()"
        >
          Nuevo ciclo
        </UButton>
      </div>
    </template>
    <UAlert
      v-if="error"
      color="error"
      title="No se pudo cargar el catálogo de ciclos."
    />
    <p
      v-if="!data && status === 'pending'"
      role="status"
    >
      Cargando ciclos…
    </p>
    <div
      v-if="data"
      class="space-y-5"
    >
      <div class="flex flex-wrap items-end gap-3">
        <UFormField
          label="Ciclo existente"
          class="min-w-48 flex-1"
        >
          <USelectMenu
            :model-value="selectedId"
            :items="data.cycles.map(item => ({ value: item.id, label: item.sequence + '. ' + item.label + (item.published_at ? ' · Publicado' : item.closed_at ? ' · Cerrado' : ' · Borrador') }))"
            value-key="value"
            placeholder="Nuevo ciclo"
            :disabled="busy"
            class="w-full"
            @update:model-value="choose(data.cycles.find(item => item.id === $event))"
          />
        </UFormField>
        <UButton
          color="neutral"
          variant="ghost"
          :disabled="busy"
          @click="refresh()"
        >
          Actualizar
        </UButton>
      </div>
      <UFormField
        label="Nombre del ciclo"
        required
      >
        <UInput
          v-model="label"
          :maxlength="100"
          :disabled="busy || !editable"
          placeholder="Por ejemplo, Primer control parcial"
          class="w-full"
        />
      </UFormField>
      <p class="text-sm text-muted">
        {{ examIds.length }} evaluaciones seleccionadas. Cada asignatura del plan debe estar representada con los mismos tipos de componente. Los pesos 20/30/50 se normalizan sobre los componentes incluidos.
      </p>
      <div
        v-if="editable"
        class="flex flex-wrap items-end gap-3"
      >
        <UFormField label="Asignatura">
          <USelect
            v-model="subject"
            :items="[{ value: 'all', label: 'Todas' }, ...subjectOptions]"
            class="min-w-44"
          />
        </UFormField>
        <UFormField label="Tipo">
          <USelect
            v-model="kind"
            :items="[{ value: 'all', label: 'Todos' }, { value: 'systematic', label: 'Sistemáticas' }, { value: 'partial', label: 'Parciales' }, { value: 'final', label: 'Finales' }]"
            class="min-w-40"
          />
        </UFormField>
        <UButton
          variant="outline"
          color="neutral"
          :disabled="busy"
          @click="examIds = [...new Set([...examIds, ...visibleExams.filter(exam => exam.ranking_kind).map(exam => exam.id)])]"
        >
          Seleccionar filtro
        </UButton>
        <UButton
          variant="ghost"
          color="neutral"
          :disabled="busy"
          @click="examIds = []"
        >
          Limpiar
        </UButton>
      </div>
      <div class="overflow-x-auto rounded-lg border border-default">
        <table class="w-full text-sm">
          <caption class="sr-only">
            Evaluaciones que integran este ciclo
          </caption><thead class="border-b border-default text-left text-muted">
            <tr>
              <th
                class="p-3"
                scope="col"
              >
                Incluida
              </th><th
                class="p-3"
                scope="col"
              >
                Asignatura
              </th><th
                class="p-3"
                scope="col"
              >
                Evaluación
              </th><th
                class="p-3"
                scope="col"
              >
                Máximo
              </th>
            </tr>
          </thead><tbody class="divide-y divide-default">
            <tr
              v-for="exam in (editable ? shown : selected?.exams ?? [])"
              :key="exam.id"
            >
              <td class="p-3">
                <UCheckbox
                  :model-value="examIds.includes(exam.id)"
                  :disabled="busy || !editable || !exam.ranking_kind"
                  :aria-label="'Incluir ' + exam.subject_label + ' · ' + exam.exam_label"
                  @update:model-value="toggle(exam.id, $event === true)"
                />
              </td><td class="p-3">
                {{ exam.subject_label }}
              </td><td class="p-3">
                {{ exam.exam_label }}
              </td><td class="p-3 tabular-nums">
                {{ exam.max_score }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <UPagination
        v-if="editable"
        v-model:page="page"
        :total="visibleExams.length"
        :items-per-page="50"
      />
      <div
        v-if="editable"
        class="flex flex-wrap gap-3"
      >
        <UButton
          :loading="busy"
          :disabled="busy || !label.trim() || !examIds.length"
          @click="change('save')"
        >
          Guardar ciclo
        </UButton>
      </div>
      <div
        v-if="selected && editable"
        class="space-y-3 border-t border-default pt-4"
      >
        <p
          v-if="unsaved"
          class="text-sm text-warning"
        >
          Guarda los cambios antes de cerrar el ciclo.
        </p><UCheckbox
          v-model="closeConfirmed"
          :disabled="busy || unsaved"
          label="He guardado y revisado la selección. Al cerrar, el nombre y las evaluaciones guardadas quedarán fijados."
        /><UButton
          color="neutral"
          variant="outline"
          :disabled="busy || unsaved || !closeConfirmed"
          @click="change('close')"
        >
          Cerrar ciclo guardado
        </UButton>
      </div>
      <div
        v-if="selected?.closed_at"
        class="space-y-3 border-t border-default pt-4"
      >
        <p class="text-sm text-muted">
          Este conjunto está cerrado. Certificar notas después del cierre permite incorporarse; no es necesario esperar a completar el período.
        </p>
        <UButton
          variant="outline"
          :disabled="busy"
          @click="change('preview')"
        >
          Comprobar participantes del ciclo
        </UButton>
        <template v-if="preview">
          <p><strong>{{ preview.eligible }}</strong> participantes válidos · mínimo {{ preview.minimum }}.</p><UCheckbox
            v-model="publishConfirmed"
            :disabled="busy || preview.eligible < preview.minimum"
            label="Confirmo publicar este ciclo como corte activo del ranking escolar."
          /><UButton
            :disabled="busy || !publishConfirmed || preview.eligible < preview.minimum"
            @click="change('publish')"
          >
            Publicar ciclo
          </UButton>
        </template>
      </div>
    </div>
  </UCard>
</template>
