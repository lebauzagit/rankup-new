<script setup lang="ts">
import type { ClassroomLink, TerritorialCatalog } from '../repositories/territory'
import { schoolsMatchingClassroom } from '../utils/territory-rows'

type Catalog = NonNullable<TerritorialCatalog['data']['value']>
const props = defineProps<{
  classrooms: Catalog['classrooms']
  schools: (Catalog['schools'][number] & { province: string, municipality: string })[]
  busy: boolean
}>()
const emit = defineEmits<{ save: [body: ClassroomLink] }>()
const open = defineModel<boolean>('open', { required: true })
const classroomId = ref<string>()
const schoolId = ref<string>()
const confirmed = ref(false)
const selected = computed(() => props.classrooms.find(room => room.id === classroomId.value))
const classroomOptions = computed(() => props.classrooms.map(room => ({
  value: room.id, label: [room.school_name, room.grade_label, room.classroom_label, room.period_key].join(' · ')
})))
const exactSchools = computed(() => schoolsMatchingClassroom(props.schools, selected.value))
const chosenSchool = computed(() => props.schools.find(school => school.id === schoolId.value))
const mismatchedName = computed(() => !!chosenSchool.value && !exactSchools.value.some(school => school.id === chosenSchool.value?.id))
const schoolOptions = computed(() => {
  if (!selected.value) return []
  const exact = new Set(exactSchools.value.map(school => school.id))
  return [...exactSchools.value, ...props.schools.filter(school => !exact.has(school.id))].map(school => ({
    value: school.id, label: [school.name, school.school_code, school.municipality, school.province].join(' · ')
  }))
})
watch(classroomId, () => {
  schoolId.value = undefined
}, { flush: 'sync' })
watch([classroomId, schoolId], () => {
  confirmed.value = false
}, { flush: 'sync' })
watch(open, (value) => {
  if (!value) classroomId.value = undefined
})

function save() {
  const school = chosenSchool.value
  if (props.busy || !selected.value || !school || !confirmed.value) return
  emit('save', {
    classroomId: selected.value.id,
    schoolId: school.id,
    confirmed: true,
    ...(mismatchedName.value && { verifiedSchool: { schoolCode: school.school_code, municipalityId: school.municipality_id } })
  })
}
</script>

<template>
  <UModal
    v-model:open="open"
    title="Vincular aula"
    description="Selecciona un aula sin vincular y verifica la ubicación de su escuela."
    :dismissible="!busy"
    :close="!busy"
  >
    <UButton
      icon="i-lucide-link"
      label="Vincular aula"
      aria-label="Vincular aula"
      title="Vincular aula"
      :ui="{ label: 'hidden sm:inline' }"
      size="sm"
    />
    <template #body>
      <p
        v-if="!classrooms.length"
        class="text-muted"
      >
        No hay aulas pendientes de vincular.
      </p>
      <form
        v-else
        id="rankup-link-classroom"
        class="grid gap-4"
        @submit.prevent="save"
      >
        <UFormField
          label="Aula sin vincular"
          required
        >
          <USelectMenu
            v-model="classroomId"
            :items="classroomOptions"
            value-key="value"
            placeholder="Selecciona un aula"
            :search-input="{ placeholder: 'Buscar aula…' }"
            :disabled="busy"
            class="w-full"
          />
        </UFormField>
        <UAlert
          v-if="selected && !schoolOptions.length"
          color="warning"
          title="No hay escuelas registradas. Registra la escuela oficial antes de vincular el aula."
        />
        <UFormField
          v-if="schoolOptions.length"
          label="Escuela y municipio"
          help="Busca por nombre, código institucional o municipio. Las coincidencias exactas aparecen primero."
          required
        >
          <USelectMenu
            v-model="schoolId"
            :items="schoolOptions"
            value-key="value"
            placeholder="Selecciona la escuela correcta"
            :search-input="{ placeholder: 'Buscar escuela…' }"
            :disabled="busy"
            class="w-full"
          />
        </UFormField>
        <UAlert
          v-if="mismatchedName"
          color="warning"
          title="El nombre registrado en el aula es distinto."
          :description="'En el aula figura «' + selected?.school_name + '». Comprueba el código institucional y el municipio antes de continuar.'"
        />
        <UCheckbox
          v-if="chosenSchool"
          v-model="confirmed"
          :label="mismatchedName ? 'Confirmo que es la misma escuela aunque el nombre sea distinto. Verifiqué el código y el municipio.' : 'Verifiqué el código y el municipio; quiero vincular esta aula.'"
          :disabled="busy"
        />
      </form>
    </template>
    <template #footer>
      <div class="flex w-full flex-wrap justify-end gap-2">
        <UButton
          type="button"
          label="Cancelar"
          color="neutral"
          variant="outline"
          :disabled="busy"
          @click="open = false"
        />
        <UButton
          v-if="classrooms.length"
          type="submit"
          form="rankup-link-classroom"
          label="Vincular aula"
          :loading="busy"
          :disabled="busy || !chosenSchool || !confirmed"
        />
      </div>
    </template>
  </UModal>
</template>
