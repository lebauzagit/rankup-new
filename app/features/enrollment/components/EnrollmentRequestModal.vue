<script setup lang="ts">
import type { EnrollmentClassroom } from '~~/shared/types/enrollment'

const props = defineProps<{
  triggerLabel?: string
  schools: { label: string, value: string }[]
  grades: string[]
  classroomOptions: { label: string, value: string }[]
  selectedClassroom?: EnrollmentClassroom
  activeLink: boolean
  pendingLink: boolean
  limitReached: boolean
  busy: boolean
}>()
const emit = defineEmits<{ request: [classroomId: string, studentName: string] }>()
const open = defineModel<boolean>('open', { required: true })
const school = defineModel<string | undefined>('school', { required: true })
const grade = defineModel<string | undefined>('grade', { required: true })
const selected = defineModel<string | undefined>('selected', { required: true })
const studentName = defineModel<string>('studentName', { required: true })

function request() {
  if (props.selectedClassroom && !props.pendingLink && !props.busy && studentName.value.trim().length >= 2) {
    emit('request', props.selectedClassroom.id, studentName.value)
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    title="Confirmar mi aula"
    description="Selecciona el aula que ya te asignó tu escuela."
    :dismissible="!busy"
    :close="!busy"
    :ui="{ content: 'max-w-2xl', body: 'min-w-0' }"
  >
    <UButton
      icon="i-lucide-plus"
      :label="triggerLabel ?? 'Confirmar mi aula'"
      size="sm"
    />
    <template #body>
      <p
        v-if="!schools.length"
        class="text-muted"
      >
        No hay aulas abiertas para recibir solicitudes. Si no encuentras la tuya, consulta con tu escuela.
      </p>
      <form
        v-else
        class="space-y-4"
        @submit.prevent="request"
      >
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <UFormField
            label="Escuela"
            name="school"
            required
          >
            <USelectMenu
              v-model="school"
              value-key="value"
              :items="schools"
              placeholder="Selecciona tu escuela"
              class="w-full min-w-0"
            />
          </UFormField>
          <UFormField
            label="Grado"
            name="grade"
            required
          >
            <USelectMenu
              v-model="grade"
              :items="grades"
              :disabled="!school"
              placeholder="Selecciona tu grado"
              class="w-full min-w-0"
            />
          </UFormField>
        </div>
        <UFormField
          label="Aula asignada por tu escuela"
          name="classroom"
          required
        >
          <USelectMenu
            v-model="selected"
            value-key="value"
            :items="classroomOptions"
            :disabled="!grade"
            placeholder="Selecciona tu aula"
            class="w-full min-w-0"
          />
        </UFormField>
        <UAlert
          v-if="pendingLink"
          color="warning"
          variant="subtle"
          title="Ya tienes una solicitud pendiente"
          description="Espera la decisión del supervisor. No se puede enviar otra solicitud para el mismo curso o período."
        />
        <UAlert
          v-else-if="activeLink"
          color="info"
          variant="subtle"
          title="Esta solicitud es un traslado"
          description="Tu aula actual sigue activa hasta que el supervisor del destino apruebe el traslado."
        />
        <UFormField
          label="Nombre y apellidos"
          name="student-name"
          help="Comprueba que coincide con el registro de tu aula."
          required
        >
          <UInput
            v-model="studentName"
            autocomplete="name"
            :maxlength="120"
            class="w-full min-w-0"
          />
        </UFormField>
        <p
          v-if="limitReached"
          class="text-sm text-muted"
        >
          Se muestran las primeras 100 aulas abiertas.
        </p>
        <UButton
          type="submit"
          :disabled="!selectedClassroom || !!pendingLink || studentName.trim().length < 2"
          :loading="busy"
        >
          {{ activeLink ? 'Solicitar traslado' : 'Solicitar vinculación' }}
        </UButton>
      </form>
    </template>
  </UModal>
</template>
