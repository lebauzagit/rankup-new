<script setup lang="ts">
import type { ChangeClassroom, ClassroomCatalog } from '../repositories/classrooms'
import { updateClassroom } from '../repositories/classrooms'
import { useClassroomNavigation } from '../composables/useClassroomNavigation'
import { classroomNeighbors, classroomPath } from '../utils/classroom-navigation'

const props = defineProps<{ catalog: ClassroomCatalog }>()
const { data, error, pending: loading, refresh } = props.catalog
const route = useRoute()
const room = computed(() => data.value?.classrooms.find(item => item.id === route.params.id))
const { activeTab, snapshot } = useClassroomNavigation()
const neighbors = computed(() => classroomNeighbors(
  snapshot.value,
  room.value?.id ?? '',
  new Set(data.value?.classrooms.map(classroom => classroom.id) ?? [])
))
const tabs = [
  { label: 'Resumen', value: 'resumen', slot: 'resumen', icon: 'i-lucide-layout-list' },
  { label: 'Revisores', value: 'revisores', slot: 'revisores', icon: 'i-lucide-users-round' },
  { label: 'Matrícula', value: 'matricula', slot: 'matricula', icon: 'i-lucide-clipboard-list' }
]
const editOpen = ref(false)
const editing = ref('')
const reviewer = ref('')
const toast = useToast()
const busy = ref(false)

async function submit(body: ChangeClassroom) {
  if (busy.value) return
  busy.value = true
  try {
    await updateClassroom(body)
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

function openReviewerEdit(id: string) {
  editOpen.value = false
  activeTab.value = 'revisores'
  edit(id)
}

function openAdmissionsEdit() {
  editOpen.value = false
  activeTab.value = 'matricula'
}
</script>

<template>
  <div class="relative w-full min-w-0">
    <div
      v-if="!room || error || loading"
      class="px-4 pt-3 sm:px-6"
    >
      <UTooltip text="Volver a Aulas y revisores">
        <UButton
          to="/classrooms"
          icon="i-lucide-arrow-left"
          aria-label="Volver a Aulas y revisores"
          color="neutral"
          variant="ghost"
        />
      </UTooltip>
    </div>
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
      <CustomTabs
        v-model="activeTab"
        dashboard-aligned
        :items="tabs"
        :ui="{ content: 'mx-auto w-full max-w-4xl px-4 pb-5 sm:px-6' }"
      >
        <template #actions>
          <UTooltip text="Volver a Aulas y revisores">
            <UButton
              :to="busy ? undefined : '/classrooms'"
              icon="i-lucide-arrow-left"
              aria-label="Volver a Aulas y revisores"
              color="neutral"
              variant="ghost"
              :disabled="busy"
            />
          </UTooltip>
          <UTooltip text="Aula anterior">
            <UButton
              :to="!busy && neighbors.previous ? classroomPath(neighbors.previous) : undefined"
              icon="i-lucide-chevron-left"
              aria-label="Aula anterior"
              color="neutral"
              variant="ghost"
              :disabled="busy || !neighbors.previous"
            />
          </UTooltip>
          <UTooltip text="Aula siguiente">
            <UButton
              :to="!busy && neighbors.next ? classroomPath(neighbors.next) : undefined"
              icon="i-lucide-chevron-right"
              aria-label="Aula siguiente"
              color="neutral"
              variant="ghost"
              :disabled="busy || !neighbors.next"
            />
          </UTooltip>
          <UModal
            v-model:open="editOpen"
            title="Editar aula"
            description="Elige qué quieres gestionar en esta aula."
          >
            <UTooltip text="Editar aula">
              <UButton
                icon="i-lucide-pencil"
                aria-label="Editar aula"
                color="neutral"
                variant="ghost"
                :disabled="busy"
              />
            </UTooltip>
            <template #body>
              <div class="flex flex-wrap gap-2">
                <UButton
                  label="Asignar revisor"
                  color="neutral"
                  variant="outline"
                  @click="openReviewerEdit(room.id)"
                />
                <UButton
                  label="Gestionar matrícula"
                  color="neutral"
                  variant="outline"
                  @click="openAdmissionsEdit"
                />
              </div>
            </template>
          </UModal>
        </template>
        <template #panel-heading>
          <header class="mb-4">
            <p class="text-sm text-muted">
              {{ room.school_name }}
            </p>
            <h2 class="text-2xl font-semibold">
              Aula {{ room.classroom_label }}
            </h2>
          </header>
        </template>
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
      </CustomTabs>
    </template>
  </div>
</template>
