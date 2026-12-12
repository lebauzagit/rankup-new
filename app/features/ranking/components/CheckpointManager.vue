<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import { schedule, type Schedule } from '../../../../shared/features/ranking/checkpoints'
import { useCheckpoints, reviewCheckpoint } from '../repositories/checkpoints'

const { data, error, refresh } = useCheckpoints()
type Cut = NonNullable<typeof data.value>['cuts'][number]
const columns: TableColumn<Cut>[] = [
  { accessorKey: 'label', header: 'Corte' },
  { accessorKey: 'grade', header: 'Grado' },
  { accessorKey: 'course', header: 'Curso' },
  { accessorKey: 'mode', header: 'Modalidad' },
  { accessorKey: 'starts', header: 'Desde' },
  { accessorKey: 'ends', header: 'Hasta' },
  { accessorKey: 'subjects', header: 'Asignaturas' }
]
const modes = [{ value: 'cumulative', label: 'Acumulado' }, { value: 'period', label: 'Por período' }]
const periods = computed(() => data.value?.periods.map(p => ({ ...p, label: [p.grade, p.course, p.label].join(' · ') })) ?? [])
const draft = reactive<Schedule>({ period: '', label: '', starts: '', ends: '', minimum: 3, subjects: [], final: false, mode: 'cumulative' })
const selected = computed(() => periods.value.find(p => p.id === draft.period))
const policy = computed(() => data.value?.cuts.find(c => c.grade === selected.value?.grade && c.course === selected.value?.course))
const preview = ref<{ coverage: number, requirements: number }>()
const busy = ref(false)
const message = ref('')
const open = ref(false)
const confirmed = ref(false)
const toast = useToast()
watch(() => draft.period, () => {
  draft.subjects = []
  draft.minimum = policy.value?.minimum ?? 3
  draft.starts = selected.value?.opens ?? ''
  draft.ends = ''
  draft.final = false
})
watch(draft, () => {
  preview.value = undefined
  confirmed.value = false
  message.value = ''
}, { flush: 'sync' })
async function submit() {
  if (busy.value) return
  const input = schedule.safeParse(draft)
  if (!input.success || draft.subjects.length < draft.minimum || draft.ends < draft.starts) {
    message.value = 'Revisa el nombre, las fechas, el mínimo y las asignaturas.'
    return
  }
  if (preview.value && !confirmed.value) return
  busy.value = true
  try {
    const result = await reviewCheckpoint(input.data, Boolean(preview.value))
    if ('coverage' in result) preview.value = result
    else {
      open.value = false
      toast.add({ title: 'Corte oficial programado', color: 'success' })
      await refresh()
    }
  } catch {
    message.value = 'No se pudo validar el corte. Revisa la vigencia, los cortes previos y las evaluaciones independientes.'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <section class="space-y-4">
    <UAlert
      v-if="error"
      color="error"
      title="No se pudieron cargar los cortes oficiales."
    />
    <p>Los cortes se aplican a todos los centros del grado y curso. Programa las fechas en orden, sin solapamientos. El acumulado conserva las asignaturas anteriores.</p>
    <UModal
      v-model:open="open"
      title="Nuevo corte oficial"
      description="La vigencia usa el calendario de La Habana. Una vez programado, el corte queda cerrado."
      :dismissible="!busy"
      :close="!busy"
      @after:leave="draft.period = ''; draft.label = ''"
    >
      <UButton
        :disabled="!periods.length"
        icon="i-lucide-plus"
      >
        Nuevo corte
      </UButton>
      <template #body>
        <form
          class="space-y-4"
          @submit.prevent="submit"
        >
          <fieldset
            :disabled="busy"
            class="space-y-4"
          >
            <UFormField
              label="Grado, curso y evaluación"
              required
            >
              <USelectMenu
                v-model="draft.period"
                :items="periods"
                value-key="id"
                class="w-full"
              />
            </UFormField>
            <UFormField
              label="Nombre del corte"
              required
            >
              <UInput
                v-model="draft.label"
                required
                maxlength="100"
                class="w-full"
              />
            </UFormField>
            <UFormField label="Modalidad">
              <USelect
                v-model="draft.mode"
                :items="modes"
                @update:model-value="draft.final = false"
              />
            </UFormField>
            <div class="flex flex-wrap gap-3">
              <UFormField
                label="Desde"
                required
              >
                <UInput
                  v-model="draft.starts"
                  type="date"
                  required
                  :min="selected?.opens"
                />
              </UFormField>
              <UFormField
                label="Hasta inclusive"
                required
              >
                <UInput
                  v-model="draft.ends"
                  type="date"
                  required
                  :min="draft.starts"
                />
              </UFormField>
            </div>
            <UFormField
              label="Mínimo de asignaturas y evaluaciones independientes"
              help="El primer corte fija el mínimo para todo el curso y grado."
            >
              <UInput
                v-model.number="draft.minimum"
                type="number"
                :min="1"
                :disabled="Boolean(policy)"
              />
            </UFormField>
            <UFormField
              label="Asignaturas"
              required
            >
              <USelectMenu
                v-model="draft.subjects"
                multiple
                :items="selected?.subjects ?? []"
                class="w-full"
              />
            </UFormField>
            <UCheckbox
              v-if="selected?.sequence === 10 && draft.mode === 'cumulative'"
              v-model="draft.final"
              label="Cierre definitivo del plan completo"
            />
            <template v-if="preview">
              <p>{{ preview.requirements }} requisitos por alumno. {{ preview.coverage }} matrículas con cobertura completa antes del consentimiento.</p>
              <UCheckbox
                v-model="confirmed"
                label="Confirmo la programación para todos los centros y ámbitos."
              />
            </template>
          </fieldset>
          <UAlert
            v-if="message"
            color="warning"
            :title="message"
          />
          <UButton
            type="submit"
            :loading="busy"
            :disabled="Boolean(preview) && !confirmed"
          >
            {{ preview ? 'Programar corte' : 'Comprobar requisitos' }}
          </UButton>
        </form>
      </template>
    </UModal>
    <CustomTable
      readonly
      :data="data?.cuts ?? []"
      :columns="columns"
      title="Cortes oficiales"
      caption="Cortes oficiales por grado y curso"
      empty="Todavía no se ha programado ningún corte."
    >
      <template #mode-cell="{ row }">
        {{ row.original.definitive ? 'Definitivo' : row.original.mode === 'period' ? 'Por período' : 'Acumulado' }}
      </template>
      <template #subjects-cell="{ row }">
        {{ row.original.subjects.join(', ') }}
      </template>
    </CustomTable>
  </section>
</template>
