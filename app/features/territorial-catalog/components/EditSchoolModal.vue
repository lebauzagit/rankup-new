<script setup lang="ts">
import type { SchoolEdit } from '../repositories/territory'

const props = defineProps<{
  school: { id: string, name: string, school_code: string, source_reference: string, municipality: string, province: string }
  busy: boolean
}>()
const emit = defineEmits<{ save: [body: SchoolEdit] }>()
const open = defineModel<boolean>('open', { required: true })
const draft = reactive({ name: '', schoolCode: '', source: '' })
const codeValid = computed(() => /^[a-z0-9][a-z0-9._-]{0,39}$/i.test(draft.schoolCode.trim()))
const valid = computed(() => draft.name.trim() && codeValid.value && draft.source.trim().length >= 3)

watch(open, (visible) => {
  if (visible) Object.assign(draft, { name: props.school.name, schoolCode: props.school.school_code, source: props.school.source_reference })
}, { immediate: true })

function save() {
  if (!props.busy && valid.value) emit('save', { schoolId: props.school.id, ...draft })
}
</script>

<template>
  <UModal
    v-model:open="open"
    title="Editar escuela"
    :description="school.name + ' · ' + school.school_code"
    :dismissible="!busy"
    :close="!busy"
  >
    <UTooltip text="Editar escuela">
      <UButton
        icon="i-lucide-pencil"
        aria-label="Editar escuela"
        color="neutral"
        variant="ghost"
        :disabled="busy"
      />
    </UTooltip>
    <template #body>
      <form
        id="rankup-edit-school"
        class="grid gap-4"
        @submit.prevent="save"
      >
        <p class="text-sm text-muted">
          Ubicación: {{ school.municipality }} · {{ school.province }}. Los vínculos y la ubicación no cambian.
        </p>
        <UFormField
          label="Nombre de la escuela"
          required
        >
          <UInput
            v-model="draft.name"
            maxlength="160"
            required
            :disabled="busy"
            class="w-full"
          />
        </UFormField>
        <UFormField
          label="Código institucional"
          :error="draft.schoolCode && !codeValid ? 'Empieza con una letra o un número y no uses espacios.' : undefined"
          required
        >
          <UInput
            v-model="draft.schoolCode"
            maxlength="40"
            required
            :disabled="busy"
            class="w-full"
          />
        </UFormField>
        <UFormField
          label="Fuente institucional"
          required
        >
          <UInput
            v-model="draft.source"
            minlength="3"
            maxlength="350"
            required
            :disabled="busy"
            class="w-full"
          />
        </UFormField>
      </form>
    </template>
    <template #footer>
      <UButton
        label="Cancelar"
        color="neutral"
        variant="outline"
        :disabled="busy"
        @click="open = false"
      />
      <UButton
        type="submit"
        form="rankup-edit-school"
        label="Guardar cambios"
        :loading="busy"
        :disabled="busy || !valid"
      />
    </template>
  </UModal>
</template>
