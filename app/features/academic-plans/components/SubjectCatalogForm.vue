<script setup lang="ts">
import type { FormSubmitEvent } from '@nuxt/ui'
import * as z from 'zod'
import { assessmentFormatSchema } from '~~/shared/types/catalog'
import { assessmentFormatLabel, fixedSubjectModel, subjectModelDefaults, subjectModelLabels, subjectModelSchema } from '~~/shared/types/subject-catalog'
import type { SubjectCatalogChange, SubjectCatalogRecord, SubjectModel } from '~~/shared/types/subject-catalog'
import { saveSubjectCatalogEntry } from '../repositories/subject-catalog'

const props = defineProps<{ entry?: SubjectCatalogRecord }>()
const emit = defineEmits<{ saved: [entry: SubjectCatalogRecord], busy: [value: boolean] }>()
const toast = useToast()
const busy = ref(false)
const schema = z.object({
  label: z.string().trim().min(1, 'Escribe el nombre de la asignatura.').max(100),
  model: subjectModelSchema,
  partialFormat: assessmentFormatSchema,
  finalFormat: assessmentFormatSchema,
  active: z.boolean()
})
const form = reactive<z.infer<typeof schema>>(props.entry
  ? { ...props.entry }
  : { label: '', model: 'standard', ...subjectModelDefaults('standard'), active: true })
const lockedModel = computed(() => fixedSubjectModel(form.label))
const modelItems = subjectModelSchema.options.map(value => ({ value, label: subjectModelLabels[value] }))
const formatItems = (closing: boolean) => assessmentFormatSchema.options.map(value => ({ value, label: assessmentFormatLabel(value, closing) }))

function setModel(model: SubjectModel) {
  form.model = model
  Object.assign(form, subjectModelDefaults(model))
}

watch(lockedModel, (model) => {
  if (model && model !== form.model) setModel(model)
})

async function submit(event: FormSubmitEvent<z.infer<typeof schema>>) {
  if (busy.value) return
  busy.value = true
  emit('busy', true)
  try {
    const fields = event.data
    const body: SubjectCatalogChange = props.entry
      ? { action: 'update', id: props.entry.id, revision: props.entry.revision, ...fields }
      : { action: 'create', ...fields }
    const { subject } = await saveSubjectCatalogEntry(body)
    toast.add({ title: props.entry ? 'Modelo actualizado.' : 'Asignatura añadida al catálogo.', color: 'success' })
    emit('saved', subject)
  } catch (cause) {
    const error = cause as { statusCode?: number, data?: { data?: { reason?: string } } }
    const title = error.statusCode === 409
      ? error.data?.data?.reason === 'duplicate'
        ? 'Ya existe una asignatura con ese nombre.'
        : 'Otra sesión cambió la asignatura. Cierra el formulario y actualiza la lista.'
      : error.statusCode === 422 ? 'Ese modelo no se puede usar para esta asignatura.' : 'No se pudo guardar la asignatura.'
    toast.add({ title, color: 'error' })
  } finally {
    busy.value = false
    emit('busy', false)
  }
}
</script>

<template>
  <UForm
    id="subject-catalog-form"
    :schema="schema"
    :state="form"
    class="space-y-4"
    @submit="submit"
  >
    <UFormField
      label="Nombre de la asignatura"
      name="label"
      required
    >
      <UInput
        v-model="form.label"
        class="w-full"
        maxlength="100"
        placeholder="Por ejemplo, Biología"
        :disabled="!!entry || busy"
      />
    </UFormField>
    <UFormField
      label="Modelo de evaluación"
      name="model"
      :help="lockedModel ? 'Esta asignatura tiene un modelo obligatorio.' : 'El modelo propone formatos que se copian al añadir la asignatura a un plan.'"
      required
    >
      <USelect
        :model-value="form.model"
        :items="modelItems"
        :disabled="Boolean(lockedModel) || busy"
        class="w-full"
        @update:model-value="setModel"
      />
    </UFormField>
    <div class="grid gap-4 sm:grid-cols-2">
      <UFormField
        label="Formato del parcial"
        name="partialFormat"
      >
        <USelect
          v-model="form.partialFormat"
          :items="formatItems(false)"
          :disabled="form.model !== 'standard' || busy"
          class="w-full"
        />
      </UFormField>
      <UFormField
        label="Formato de cierre"
        name="finalFormat"
      >
        <USelect
          v-model="form.finalFormat"
          :items="formatItems(true)"
          :disabled="form.model !== 'standard' || busy"
          class="w-full"
        />
      </UFormField>
    </div>
    <USwitch
      v-model="form.active"
      label="Disponible para planes nuevos"
      description="Ocultarla del selector no modifica ningún plan guardado."
      :disabled="busy"
    />
  </UForm>
</template>
