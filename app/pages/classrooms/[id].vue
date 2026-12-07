<script setup lang="ts">
definePageMeta({ layout: 'dashboard', middleware: 'auth', key: route => route.path })
useSeoMeta({ title: 'Detalle del aula' })

const { data, error, pending: loading, refresh } = await useFetch('/api/catalog/classrooms')
const route = useRoute()
const room = computed(() => data.value?.classrooms.find(item => item.id === route.params.id))
const editing = ref('')
const reviewer = ref('')
const toast = useToast()
const busy = ref(false)

type Change
  = | { action: 'assign', classroomId: string, email: string }
    | { action: 'admissions', classroomId: string, open: boolean }

async function submit(body: Change) {
  if (busy.value) return
  busy.value = true
  try {
    await $fetch('/api/catalog/classrooms', { method: 'POST', body })
    if (body.action === 'assign') {
      reviewer.value = ''
      editing.value = ''
      toast.add({ title: 'Revisor asignado a esta aula.', color: 'success' })
    } else {
      toast.add({ title: body.open ? 'Matrícula abierta.' : 'Matrícula cerrada a solicitudes nuevas.', color: 'success' })
    }
    await refresh()
    if (error.value) toast.add({ title: 'El cambio se guardó, pero no pude actualizar la ficha. Recarga la página.', color: 'warning' })
  } catch (e) {
    const status = (e as { statusCode?: number }).statusCode
    const reason = (e as { data?: { data?: { reason?: string } } }).data?.data?.reason
    if (status === 409 && reason === 'academic-role') {
      toast.add({ title: 'Esta cuenta ya es de alumno. Usa otra cuenta para asignar un supervisor.', color: 'error' })
    } else if (status === 409) toast.add({ title: 'Ya existe un aula con ese nombre en esa escuela, grado y período.', color: 'error' })
    else if (status === 422) toast.add({ title: 'Asigna primero un revisor activo.', color: 'error' })
    else if (status === 404 && body.action === 'assign') {
      toast.add({ title: 'No pude asignarlo. Verifica el correo de una cuenta activa y confirmada, distinta de la tuya.', color: 'error' })
    } else if (status === 403) toast.add({ title: 'Tu cuenta no tiene permiso para hacer ese cambio.', color: 'error' })
    else if (status === 400) toast.add({ title: 'Revisa los datos antes de guardar.', color: 'error' })
    else toast.add({ title: 'No se pudo completar la operación. Intenta de nuevo.', color: 'error' })
  } finally {
    busy.value = false
  }
}

function edit(id: string) {
  editing.value = id
  reviewer.value = ''
}
</script>

<template>
  <div class="mx-auto max-w-4xl space-y-6 p-4 sm:p-6">
    <UButton
      to="/classrooms"
      icon="i-lucide-arrow-left"
      color="neutral"
      variant="ghost"
    >
      Volver a Aulas y revisores
    </UButton>
    <UAlert
      v-if="error?.statusCode === 403"
      color="warning"
      title="Área reservada a administradores del catálogo."
    />
    <UAlert
      v-else-if="error"
      color="error"
      title="No se pudo cargar el aula."
    />
    <p
      v-else-if="loading"
      role="status"
    >
      Cargando aula.
    </p>
    <UAlert
      v-else-if="!room"
      color="warning"
      title="No encontramos esa aula."
    />
    <template v-else>
      <header>
        <p class="text-sm text-muted">
          {{ room.school_name }}
        </p>
        <h1 class="text-2xl font-semibold">
          Aula {{ room.classroom_label }}
        </h1>
      </header>
      <UCard>
        <template #header>
          <h2 class="font-semibold">
            Datos y gestión del aula
          </h2>
        </template>
        <div class="space-y-4">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p class="text-sm text-muted">
                {{ room.grade_label }} · {{ room.period_key }} ·
                {{ room.reviewer_count }} {{ room.reviewer_count === 1 ? 'revisor activo' : 'revisores activos' }}
              </p>
            </div>
            <UBadge
              :color="room.accepting_requests ? 'success' : 'neutral'"
              variant="soft"
            >
              {{ room.accepting_requests ? 'Matrícula abierta' : 'Matrícula cerrada' }}
            </UBadge>
          </div>
          <div class="flex flex-wrap gap-2">
            <UButton
              :disabled="busy"
              variant="outline"
              @click="edit(room.id)"
            >
              Asignar revisor
            </UButton>
            <UButton
              :disabled="busy || (!room.accepting_requests && !room.reviewer_count)"
              color="neutral"
              variant="outline"
              @click="submit({ action: 'admissions', classroomId: room.id, open: !room.accepting_requests })"
            >
              {{ room.accepting_requests ? 'Cerrar matrícula' : 'Abrir matrícula' }}
            </UButton>
          </div>
          <p
            v-if="!room.accepting_requests && !room.reviewer_count"
            class="text-sm text-muted"
          >
            Asigna al menos un revisor activo para abrir la matrícula.
          </p>
          <form
            v-if="editing === room.id"
            class="flex flex-wrap items-end gap-2"
            @submit.prevent="submit({ action: 'assign', classroomId: room.id, email: reviewer.trim() })"
          >
            <UFormField
              label="Correo de una cuenta existente"
              required
            >
              <UInput
                v-model="reviewer"
                type="email"
                maxlength="254"
                required
              />
            </UFormField>
            <UButton
              type="submit"
              :loading="busy"
              :disabled="busy || !reviewer.trim()"
            >
              Guardar asignación
            </UButton>
            <UButton
              type="button"
              :disabled="busy"
              color="neutral"
              variant="ghost"
              @click="editing = ''"
            >
              Cancelar
            </UButton>
          </form>
        </div>
      </UCard>
    </template>
  </div>
</template>
