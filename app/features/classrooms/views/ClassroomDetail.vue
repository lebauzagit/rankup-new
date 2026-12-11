<script setup lang="ts">
import type { ChangeClassroom, ClassroomCatalog } from '../repositories/classrooms'
import { fetchSchoolReviewers, updateClassroom } from '../repositories/classrooms'
import ClassroomReviewerAvatars from '../components/ClassroomReviewerAvatars.vue'
import { useClassroomNavigation } from '../composables/useClassroomNavigation'
import { classroomTopbarOperation } from '../utils/classroom-list'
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

  { label: 'Matrícula', value: 'matricula', slot: 'matricula', icon: 'i-lucide-clipboard-list' }
]
const editOpen = ref(false)
const availabilityOpen = ref(false)
const topbarOperation = computed(() => room.value ? classroomTopbarOperation(room.value) : undefined)
const availabilityHint = computed(() => topbarOperation.value?.enabled
  ? topbarOperation.value.label
  : 'La gestión del estado requiere actualizar la base de datos.')

const reviewer = ref<string>()
const schoolLinked = ref(true)
const reviewerOptions = ref<{ value: string, label: string }[]>([])
const reviewerStatus = ref<'idle' | 'loading' | 'error' | 'ready'>('idle')
const reviewerRetry = ref(0)
const toast = useToast()
const busy = ref(false)

watch([editOpen, () => room.value?.id, reviewerRetry], async ([open, id], _, onCleanup) => {
  reviewer.value = undefined
  reviewerOptions.value = []
  reviewerStatus.value = 'idle'
  if (!open || !id) return
  const controller = new AbortController()
  onCleanup(() => controller.abort())
  reviewerStatus.value = 'loading'
  try {
    const result = await fetchSchoolReviewers(id, controller.signal)
    if (controller.signal.aborted) return
    schoolLinked.value = result.schoolLinked
    const names = new Map<string, number>()
    for (const item of result.reviewers) {
      if (item.name) names.set(item.name, (names.get(item.name) ?? 0) + 1)
    }
    reviewerOptions.value = result.reviewers.map(item => ({
      value: item.id,
      label: item.name && names.get(item.name) === 1
        ? item.name
        : `${item.name || 'Supervisor sin nombre'} (…${item.id.slice(-6)})`
    }))
    reviewerStatus.value = 'ready'
  } catch {
    if (!controller.signal.aborted) reviewerStatus.value = 'error'
  }
})
watch(activeTab, (tab) => {
  if (tab !== 'resumen' && tab !== 'matricula') activeTab.value = 'resumen'
}, { immediate: true })
const breadcrumbs = computed(() => [
  { label: 'Aulas y supervisores', to: '/classrooms', disabled: busy.value },
  { label: room.value ? 'Aula ' + room.value.classroom_label : 'Detalle del aula', active: true }
])

async function submit(body: ChangeClassroom) {
  if (busy.value) return
  busy.value = true
  try {
    await updateClassroom(body)
    if (body.action === 'assign-reviewer') {
      editOpen.value = false
      toast.add({ title: 'Supervisor asignado a esta aula.', color: 'success' })
    } else if (body.action === 'availability') {
      availabilityOpen.value = false
      toast.add({
        title: body.disabled ? 'Aula deshabilitada.' : 'Aula reactivada con la matrícula cerrada.',
        color: 'success'
      })
    } else {
      availabilityOpen.value = false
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
    else if (status === 422 && reason === 'classroom-disabled') {
      toast.add({ title: 'Reactiva el aula antes de abrir la matrícula.', color: 'error' })
    } else if (status === 422) toast.add({ title: 'Asigna primero un supervisor activo.', color: 'error' })
    else if (status === 404 && body.action === 'assign-reviewer') {
      toast.add({ title: 'Ese supervisor ya no está disponible para esta aula. Elige otro.', color: 'error' })
      reviewerRetry.value++
    } else if (status === 403) toast.add({ title: 'Tu cuenta no tiene permiso para hacer ese cambio.', color: 'error' })
    else if (status === 400) toast.add({ title: 'Revisa los datos antes de guardar.', color: 'error' })
    else toast.add({ title: 'No se pudo completar la operación. Intenta de nuevo.', color: 'error' })
  } finally {
    busy.value = false
  }
}

function submitTopbarOperation() {
  if (topbarOperation.value?.enabled) void submit(topbarOperation.value.body)
}
</script>

<template>
  <div class="relative w-full min-w-0">
    <CustomBreadcrumb
      :items="breadcrumbs"
      :previous-to="neighbors.previous ? classroomPath(neighbors.previous) : undefined"
      :next-to="neighbors.next ? classroomPath(neighbors.next) : undefined"
      previous-label="Aula anterior"
      next-label="Aula siguiente"
      :busy="busy"
    />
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
      <ClientOnly>
        <Teleport
          defer
          to="#rankup-dashboard-page-actions"
        >
          <UModal
            v-model:open="editOpen"
            title="Editar aula"
            description="Consulta quién revisa esta aula o añade otro supervisor."
            :ui="{ content: 'max-w-2xl', body: 'min-w-0' }"
            :dismissible="!busy"
            :close="!busy"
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
              <div class="space-y-4">
                <section
                  aria-label="Supervisores actuales"
                  class="space-y-2"
                >
                  <p class="font-medium">
                    Supervisores actuales ({{ room.reviewer_count }})
                  </p>
                  <ul
                    v-if="room.reviewers?.length"
                    class="list-disc space-y-1 pl-5 text-sm wrap-anywhere text-muted"
                  >
                    <li
                      v-for="assigned in room.reviewers"
                      :key="assigned.id"
                    >
                      {{ assigned.name || 'Supervisor sin nombre' }}
                    </li>
                  </ul>
                  <p
                    v-else-if="!room.reviewer_count"
                    class="text-sm text-muted"
                  >
                    Esta aula no tiene supervisores.
                  </p>
                  <p
                    v-else
                    class="text-sm text-muted"
                  >
                    Hay asignaciones, pero no se pudieron mostrar sus nombres.
                  </p>
                </section>
                <form
                  class="space-y-4"
                  aria-labelledby="add-classroom-reviewer"
                  @submit.prevent="reviewer && submit({ action: 'assign-reviewer', classroomId: room.id, reviewerId: reviewer })"
                >
                  <h3
                    id="add-classroom-reviewer"
                    class="font-medium"
                  >
                    {{ room.reviewer_count ? 'Añadir otro supervisor' : 'Asignar supervisor' }}
                  </h3>
                  <p
                    v-if="reviewerStatus === 'idle' || reviewerStatus === 'loading'"
                    role="status"
                    class="text-sm text-muted"
                  >
                    Cargando supervisores de la escuela…
                  </p>
                  <div
                    v-else-if="reviewerStatus === 'error'"
                    class="space-y-2"
                  >
                    <UAlert
                      color="warning"
                      variant="subtle"
                      title="No se pudo cargar la lista de supervisores."
                    />
                    <UButton
                      type="button"
                      label="Reintentar"
                      variant="outline"
                      @click="reviewerRetry++"
                    />
                  </div>
                  <UAlert
                    v-else-if="!schoolLinked"
                    color="warning"
                    variant="subtle"
                    title="Vincula el aula a una escuela del catálogo"
                    description="Completa la vinculación en Escuelas y municipios para tener un listado fiable."
                  />
                  <UAlert
                    v-else-if="!reviewerOptions.length"
                    color="neutral"
                    variant="subtle"
                    :title="room.reviewer_count ? 'No hay otros supervisores para añadir' : 'No hay supervisores activos para asignar'"
                    description="Para añadir a alguien nuevo, envíale una invitación desde Gestión de supervisores y espera a que la acepte."
                  />
                  <UFormField
                    v-else
                    label="Supervisor disponible de la escuela"
                    name="reviewer"
                    required
                  >
                    <USelectMenu
                      v-model="reviewer"
                      value-key="value"
                      :items="reviewerOptions"
                      :search-input="{ placeholder: 'Buscar por nombre…' }"
                      placeholder="Selecciona un supervisor"
                      :disabled="busy"
                      :ui="{ value: 'min-w-0 whitespace-normal wrap-anywhere text-start', itemLabel: 'whitespace-normal wrap-anywhere' }"
                      class="w-full min-w-0"
                    />
                  </UFormField>
                  <div class="flex flex-wrap justify-end gap-2">
                    <UButton
                      type="button"
                      :label="reviewerOptions.length ? 'Cancelar' : 'Cerrar'"
                      color="neutral"
                      variant="outline"
                      :disabled="busy"
                      @click="editOpen = false"
                    />
                    <UButton
                      v-if="reviewerOptions.length"
                      type="submit"
                      label="Guardar asignación"
                      :loading="busy"
                      :disabled="busy || !reviewer || reviewerStatus !== 'ready'"
                    />
                  </div>
                </form>
              </div>
            </template>
          </UModal>
          <UModal
            v-if="topbarOperation"
            :open="availabilityOpen"
            :dismissible="!busy"
            :close="!busy"
            :title="topbarOperation.label"
            :description="topbarOperation.description"
            @update:open="availabilityOpen = $event && !busy && topbarOperation.enabled"
          >
            <UTooltip :text="availabilityHint">
              <span class="inline-flex">
                <UButton
                  :icon="topbarOperation.icon"
                  :aria-label="topbarOperation.label"
                  :color="room.disabled ? 'neutral' : 'error'"
                  variant="ghost"
                  :disabled="busy || !topbarOperation.enabled"
                />
              </span>
            </UTooltip>
            <template #footer>
              <UButton
                label="Cancelar"
                color="neutral"
                variant="outline"
                :disabled="busy"
                @click="availabilityOpen = false"
              />
              <UButton
                :label="topbarOperation.label"
                :color="room.disabled ? 'primary' : 'error'"
                :loading="busy"
                :disabled="busy || !topbarOperation.enabled"
                @click="submitTopbarOperation"
              />
            </template>
          </UModal>
        </Teleport>
      </ClientOnly>
      <CustomTabs
        v-model="activeTab"
        dashboard-aligned
        :items="tabs"
        :ui="{ content: 'mx-auto w-full max-w-4xl px-4 pb-5 sm:px-6' }"
      >
        <template #panel-heading>
          <header class="mb-4">
            <p class="text-sm text-muted">
              {{ room.school_name }}
            </p>
            <div class="flex flex-wrap items-center gap-2">
              <h2 class="text-2xl font-semibold">
                Aula {{ room.classroom_label }}
              </h2>
              <UBadge
                v-if="room.disabled"
                color="neutral"
                variant="soft"
              >
                Aula deshabilitada
              </UBadge>
            </div>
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
                  Supervisores activos
                </dt>
                <dd class="mt-1">
                  <ClassroomReviewerAvatars
                    :reviewers="room.reviewers"
                    :reviewer-count="room.reviewer_count"
                  />
                </dd>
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
              <p
                v-if="room.disabled"
                class="text-sm text-muted"
              >
                Reactiva el aula para volver a abrir la matrícula.
              </p>
              <div
                v-else-if="!room.accepting_requests && !room.reviewer_count"
                class="space-y-2"
              >
                <p class="text-sm">
                  Asigna al menos un supervisor activo para abrir la matrícula.
                </p>
                <UButton
                  color="neutral"
                  :disabled="busy"
                  @click="editOpen = true"
                >
                  Asignar supervisor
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
