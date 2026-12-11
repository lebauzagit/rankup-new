<script setup lang="ts">
import * as z from 'zod'
import type { FormSubmitEvent } from '@nuxt/ui'

const props = defineProps<{ reviewerOnly?: boolean, generalOnly?: boolean, initialSchoolId?: string }>()
const emit = defineEmits<{ sent: [schoolId?: string] }>()

const invitationTypes = [
  { label: 'Cuenta general', value: 'general' as const },
  { label: 'Supervisor de escuela', value: 'reviewer' as const }
]
const schema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('general'), email: z.string().trim().pipe(z.email('Introduce un correo válido').max(254)), schoolId: z.string().optional() }),
  z.object({ kind: z.literal('reviewer'), email: z.string().trim().pipe(z.email('Introduce un correo válido').max(254)), schoolId: z.uuid('Selecciona una escuela') })
])
const state = reactive<{ kind: 'general' | 'reviewer', email: string, schoolId?: string }>({ kind: props.reviewerOnly ? 'reviewer' : 'general', email: '', schoolId: props.initialSchoolId })
const { data: territory, status: schoolsStatus, execute: loadSchools } = useFetch('/api/catalog/territory', { immediate: props.reviewerOnly === true, server: false })
const schoolOptions = computed(() => (territory.value?.schools ?? []).map((school) => {
  const municipality = territory.value?.municipalities.find(item => item.id === school.municipality_id)
  return {
    value: school.id,
    label: [school.name, municipality?.name, municipality?.region_name, school.school_code].filter(Boolean).join(' · ')
  }
}))
const busy = ref(false)
const toast = useToast()

watch(() => state.kind, (kind) => {
  state.schoolId = undefined
  if (kind === 'reviewer' && schoolsStatus.value === 'idle') void loadSchools()
})

async function submit(event: FormSubmitEvent<z.output<typeof schema>>) {
  if (busy.value) return
  busy.value = true
  try {
    const body = event.data.kind === 'reviewer'
      ? { email: event.data.email, schoolId: event.data.schoolId }
      : { email: event.data.email }
    await $fetch('/api/account/invitations', { method: 'POST', body })
    toast.add({ title: 'Invitación enviada', description: `${event.data.email}. Si la persona no la encuentra en Recibidos, pídele que revise Spam o Correo no deseado.`, color: 'success' })
    emit('sent', event.data.kind === 'reviewer' ? event.data.schoolId : undefined)
  } catch (cause) {
    const { statusCode: status, data } = cause as { statusCode?: number, data?: { data?: { reason?: string } } }
    if (data?.data?.reason === 'pending') {
      toast.add({ title: 'Ya hay una invitación pendiente', description: 'Desde su ficha puedes reenviarla si hace falta.', color: 'warning' })
      return
    }
    const errors: Record<number, string> = {
      409: 'Ese correo ya tiene una cuenta activa.',
      422: 'La escuela no está disponible o ese correo tiene una invitación pendiente para otra escuela.',
      429: 'Se alcanzó el límite de envíos. Espera un momento antes de reintentar.',
      502: 'El proveedor no pudo enviar el correo. Revisa el servicio de correo de Supabase y vuelve a intentarlo.',
      503: 'Las invitaciones no están disponibles. Revisa la configuración de RankUp.'
    }
    toast.add({ title: errors[status ?? 0] ?? 'No se pudo enviar la invitación. Inténtalo más tarde.', color: 'error' })
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <UCard :class="{ 'mt-6': !reviewerOnly && !generalOnly }">
    <template
      v-if="!reviewerOnly && !generalOnly"
      #header
    >
      <h2 class="text-xl font-semibold">
        Invitar a RankUp
      </h2>
    </template>

    <UForm
      :schema="schema"
      :state="state"
      class="space-y-3"
      @submit="submit"
    >
      <UFormField
        v-if="!reviewerOnly && !generalOnly"
        label="Tipo de invitación"
        name="kind"
      >
        <USelect
          v-model="state.kind"
          :items="invitationTypes"
          :disabled="busy"
          class="w-full"
        />
      </UFormField>
      <UFormField
        v-if="state.kind === 'reviewer'"
        label="Escuela del supervisor"
        name="schoolId"
        help="Al aceptar, aparecerá en los selectores de esta escuela. No se le asigna ningún aula."
        required
      >
        <USelectMenu
          v-model="state.schoolId"
          value-key="value"
          :items="schoolOptions"
          :search-input="{ placeholder: 'Buscar escuela…' }"
          placeholder="Selecciona una escuela"
          :loading="schoolsStatus === 'pending'"
          :disabled="busy || schoolsStatus === 'pending' || schoolsStatus === 'error'"
          class="w-full"
        />
        <UButton
          v-if="schoolsStatus === 'error'"
          type="button"
          variant="outline"
          label="Volver a cargar escuelas"
          class="mt-2"
          @click="loadSchools()"
        />
      </UFormField>
      <UFormField
        label="Correo de la persona invitada"
        name="email"
        help="La persona recibirá por correo un enlace de un solo uso para activar su cuenta."
        required
      >
        <UInput
          v-model="state.email"
          type="email"
          autocomplete="off"
          :disabled="busy"
          class="w-full"
        />
      </UFormField>
      <UButton
        type="submit"
        icon="i-lucide-user-plus"
        :loading="busy"
        :disabled="state.kind === 'reviewer' && !state.schoolId"
      >
        Enviar invitación
      </UButton>
    </UForm>
  </UCard>
</template>
