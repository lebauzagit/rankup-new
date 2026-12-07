<script setup lang="ts">
definePageMeta({ layout: 'dashboard', middleware: 'auth', key: route => route.path })
useSeoMeta({ title: 'Detalle del aula' })

const { data, error, pending: loading, refresh } = await useFetch('/api/catalog/classrooms')
const route = useRoute()
const room = computed(() => data.value?.classrooms.find(item => item.id === route.params.id))
const activeTab = ref('resumen')
const tabs = [
  { label: 'Resumen', value: 'resumen', slot: 'resumen', icon: 'i-lucide-layout-list' },
  { label: 'Revisores', value: 'revisores', slot: 'revisores', icon: 'i-lucide-users-round' },
  { label: 'Matrícula', value: 'matricula', slot: 'matricula', icon: 'i-lucide-clipboard-list' }
]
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
      <UTabs
        v-model="activeTab"
        :items="tabs"
        variant="link"
        activation-mode="manual"
        :unmount-on-hide="false"
        :ui="{ root: 'gap-5', list: 'sticky top-0 z-10 overflow-x-auto overflow-y-hidden bg-default', trigger: 'shrink-0 whitespace-nowrap', leadingIcon: 'hidden sm:block' }"
      >
        <template #resumen>
          <UCard>
            <template #header>
              <h2 class="font-semibold">
                Datos del aula
              </h2>
            </template>
            <dl class="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div>
                <dt class="text-sm text-muted">
                  Grado
                </dt>
                <dd>{{ room.grade_label }}</dd>
              </div>
              <div>
                <dt class="text-sm text-muted">
                  Período
                </dt>
                <dd>{{ room.period_key }}</dd>
              </div>
              <div>
                <dt class="text-sm text-muted">
                  Revisores activos
                </dt>
                <dd>{{ room.reviewer_count }}</dd>
              </div>
              <div>
                <dt class="text-sm text-muted">
                  Matrícula
                </dt>
                <dd>
                  <UBadge
                    :color="room.accepting_requests ? 'success' : 'error'"
                    :class="room.accepting_requests ? 'text-success' : 'text-error'"
                    variant="soft"
                  >
                    {{ room.accepting_requests ? 'Abierta' : 'Cerrada' }}
                  </UBadge>
                </dd>
              </div>
            </dl>
          </UCard>
        </template>
        <template #revisores>
          <UCard>
            <template #header>
              <h2 class="font-semibold">
                Revisores del aula
              </h2>
            </template>
            <div class="space-y-4">
              <p class="text-sm text-muted">
                {{ room.reviewer_count }} {{ room.reviewer_count === 1 ? 'revisor activo' : 'revisores activos' }}
              </p>
              <UButton
                v-if="editing !== room.id"
                :disabled="busy"
                variant="outline"
                @click="edit(room.id)"
              >
                Asignar revisor
              </UButton>
              <form
                v-else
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
        <template #matricula>
          <UCard>
            <template #header>
              <h2 class="font-semibold">
                Admisiones
              </h2>
            </template>
            <div class="space-y-4">
              <UBadge
                :color="room.accepting_requests ? 'success' : 'error'"
                :class="room.accepting_requests ? 'text-success' : 'text-error'"
                variant="soft"
              >
                {{ room.accepting_requests ? 'Matrícula abierta' : 'Matrícula cerrada' }}
              </UBadge>
              <p class="text-sm text-muted">
                Cerrar la matrícula detiene las solicitudes nuevas sin borrar el aula ni las matrículas existentes.
              </p>
              <div
                v-if="!room.accepting_requests && !room.reviewer_count"
                class="space-y-2"
              >
                <p class="text-sm">
                  Asigna al menos un revisor activo para abrir la matrícula.
                </p>
                <UButton
                  color="neutral"
                  variant="link"
                  @click="activeTab = 'revisores'"
                >
                  Ir a Revisores
                </UButton>
              </div>
              <UButton
                v-else
                :loading="busy"
                :disabled="busy"
                color="neutral"
                variant="outline"
                @click="submit({ action: 'admissions', classroomId: room.id, open: !room.accepting_requests })"
              >
                {{ room.accepting_requests ? 'Cerrar matrícula' : 'Abrir matrícula' }}
              </UButton>
            </div>
          </UCard>
        </template>
      </UTabs>
    </template>
  </div>
</template>
