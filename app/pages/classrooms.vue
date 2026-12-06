<script setup lang="ts">
definePageMeta({ layout: 'dashboard', middleware: 'auth' })
useSeoMeta({ title: 'Aulas y revisores' })

const { data, error, pending: loading, refresh } = await useFetch('/api/catalog/classrooms')
const options = computed(() => (data.value?.plans ?? []).map(plan => ({
  label: plan.grade_label + ' · ' + plan.period_key,
  value: JSON.stringify([plan.grade_label, plan.period_key]),
  plan
})))
const planKey = ref('')
const school = ref('')
const label = ref('')
const selected = computed(() => options.value.find(item => item.value === planKey.value)?.plan)
const editing = ref('')
const reviewer = ref('')
const toast = useToast()
const busy = ref(false)

type Change
  = | { action: 'create', grade: string, period: string, school: string, label: string }
    | { action: 'assign', classroomId: string, email: string }
    | { action: 'admissions', classroomId: string, open: boolean }

async function submit(body: Change) {
  if (busy.value) return
  busy.value = true
  toast.add({ title: '', color: 'success' })
  try {
    await $fetch('/api/catalog/classrooms', { method: 'POST', body })
    if (body.action === 'create') {
      label.value = ''
      toast.add({ title: 'Aula creada. La matrícula queda cerrada hasta que la abras.', color: 'success' })
    } else if (body.action === 'assign') {
      reviewer.value = ''
      editing.value = ''
      toast.add({ title: 'Revisor asignado a esta aula.', color: 'success' })
    } else {
      toast.add({ title: body.open ? 'Matrícula abierta.' : 'Matrícula cerrada a solicitudes nuevas.', color: 'success' })
    }
    await refresh()
    if (error.value) toast.add({ title: 'El cambio se guardó, pero no pude actualizar la lista. Recarga la página.', color: 'warning' })
  } catch (e) {
    const status = (e as { statusCode?: number }).statusCode
    const reason = (e as { data?: { data?: { reason?: string } } }).data?.data?.reason
    if (status === 409 && reason === 'academic-role') {
      toast.add({ title: 'Esta cuenta ya es de alumno. Usa otra cuenta para asignar un supervisor.', color: 'error' })
    } else if (status === 409) toast.add({ title: 'Ya existe un aula con ese nombre en esa escuela, grado y período.', color: 'error' })
    else if (status === 422) toast.add({ title: body.action === 'create'
      ? 'Elige un plan activado.'
      : 'Asigna primero un revisor activo.', color: 'error' })
    else if (status === 404 && body.action === 'assign') {
      toast.add({ title: 'No pude asignarlo. Verifica el correo de una cuenta activa y confirmada, distinta de la tuya.', color: 'error' })
    } else if (status === 403) toast.add({ title: 'Tu cuenta no tiene permiso para hacer ese cambio.', color: 'error' })
    else if (status === 400) toast.add({ title: 'Revisa los datos antes de guardar.', color: 'error' })
    else toast.add({ title: 'No se pudo completar la operación. Intenta de nuevo.', color: 'error' })
  } finally {
    busy.value = false
  }
}

function create() {
  if (!selected.value || !school.value.trim() || !label.value.trim()) return
  return submit({
    action: 'create',
    grade: selected.value.grade_label,
    period: selected.value.period_key,
    school: school.value.trim(),
    label: label.value.trim()
  })
}

function edit(id: string) {
  editing.value = id
  reviewer.value = ''
  toast.add({ title: '', color: 'success' })
}
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
    <header>
      <h1 class="text-2xl font-semibold">
        Aulas y revisores
      </h1>
      <p class="mt-2 text-muted">
        Crea un aula a partir de un plan activado, asigna un revisor existente y decide cuándo abrir la matrícula.
        No se publica ningún ranking.
      </p>
    </header>
    <UAlert
      v-if="error?.statusCode === 403"
      color="warning"
      title="Área reservada a administradores del catálogo."
    />
    <UAlert
      v-else-if="error && !data"
      color="error"
      title="No se pudieron cargar las aulas."
    />
    <p
      v-else-if="loading && !data"
      role="status"
    >
      Cargando aulas…
    </p>
    <template v-else-if="data">
      <UCard>
        <template #header>
          <h2 class="font-semibold">
            Crear aula
          </h2>
        </template>
        <p
          v-if="!options.length"
          class="text-muted"
        >
          Primero activa un plan en <NuxtLink
            to="/catalog"
            class="text-primary underline"
          >Planes académicos</NuxtLink>.
        </p>
        <form
          v-else
          class="grid items-end gap-3 sm:grid-cols-2"
          @submit.prevent="create"
        >
          <UFormField
            label="Plan activado"
            required
          >
            <USelect
              v-model="planKey"
              :items="options"
              placeholder="Selecciona grado y período"
              class="w-full"
            />
          </UFormField>
          <UFormField
            label="Escuela"
            required
          >
            <UInput
              v-model="school"
              maxlength="160"
              required
              class="w-full"
            />
          </UFormField>
          <UFormField
            label="Nombre del aula"
            required
          >
            <UInput
              v-model="label"
              placeholder="Por ejemplo, A"
              maxlength="60"
              required
              class="w-full"
            />
          </UFormField>
          <div>
            <UButton
              type="submit"
              :loading="busy"
              :disabled="busy || !selected || !school.trim() || !label.trim()"
            >
              Crear aula
            </UButton>
          </div>
        </form>
      </UCard>
      <UCard>
        <template #header>
          <h2 class="font-semibold">
            Aulas gestionadas
          </h2>
        </template>
        <p
          v-if="!data.classrooms.length"
          class="text-muted"
        >
          Aún no hay aulas creadas desde aquí.
        </p>
        <ul
          v-else
          class="divide-y divide-default"
        >
          <li
            v-for="room in data.classrooms"
            :key="room.id"
            class="space-y-3 py-4"
          >
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 class="font-medium">
                  {{ room.school_name }} · {{ room.classroom_label }}
                </h3>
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
          </li>
        </ul>
      </UCard>
    </template>
  </div>
</template>
