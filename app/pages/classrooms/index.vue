<script setup lang="ts">
definePageMeta({ layout: 'dashboard', middleware: 'auth' })
useSeoMeta({ title: 'Aulas y revisores' })

const { data, error, pending: loading } = await useFetch('/api/catalog/classrooms')
const options = computed(() => (data.value?.plans ?? []).map(plan => ({
  label: plan.grade_label + ' · ' + plan.period_key,
  value: JSON.stringify([plan.grade_label, plan.period_key]),
  plan
})))
const planKey = ref('')
const school = ref('')
const label = ref('')
const selected = computed(() => options.value.find(item => item.value === planKey.value)?.plan)
const toast = useToast()
const busy = ref(false)

async function create() {
  if (busy.value || !selected.value || !school.value.trim() || !label.value.trim()) return
  busy.value = true
  try {
    const result = await $fetch('/api/catalog/classrooms', {
      method: 'POST',
      body: {
        action: 'create',
        grade: selected.value.grade_label,
        period: selected.value.period_key,
        school: school.value.trim(),
        label: label.value.trim()
      }
    })
    label.value = ''
    toast.add({ title: 'Aula creada. La matrícula queda cerrada hasta que la abras.', color: 'success' })
    await navigateTo(classroomPath(result.id))
  } catch (e) {
    const status = (e as { statusCode?: number }).statusCode
    const title = status === 409
      ? 'Ya existe un aula con ese nombre en esa escuela, grado y período.'
      : status === 422
        ? 'Elige un plan activado.'
        : status === 403
          ? 'Tu cuenta no tiene permiso para crear aulas.'
          : status === 400
            ? 'Revisa los datos antes de guardar.'
            : 'No se pudo crear el aula. Intenta de nuevo.'
    toast.add({ title, color: 'error' })
  } finally {
    busy.value = false
  }
}

const classroomPath = (id: string) => '/classrooms/' + encodeURIComponent(id)

function openRoom(event: MouseEvent, id: string) {
  if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey
    || (event.target instanceof Element && event.target.closest('a, button'))) return
  void navigateTo(classroomPath(id))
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
        Abre una fila para gestionar esa aula.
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
          Aún no hay aulas creadas.
        </p>
        <div
          v-else
          class="overflow-x-auto"
        >
          <table class="min-w-full text-left text-sm">
            <caption class="sr-only">
              Aulas gestionadas. Abre un aula para ver sus detalles.
            </caption>
            <thead class="border-b border-default text-muted">
              <tr>
                <th
                  scope="col"
                  class="p-3"
                >
                  Aula
                </th>
                <th
                  scope="col"
                  class="p-3"
                >
                  Escuela
                </th>
                <th
                  scope="col"
                  class="p-3"
                >
                  Grado y período
                </th>
                <th
                  scope="col"
                  class="p-3"
                >
                  Revisores
                </th>
                <th
                  scope="col"
                  class="p-3"
                >
                  Matrícula
                </th>
              </tr>
            </thead>
            <tbody class="divide-y divide-default">
              <tr
                v-for="room in data.classrooms"
                :key="room.id"
                class="cursor-pointer hover:bg-elevated/60 focus-within:bg-elevated/60"
                @click="openRoom($event, room.id)"
              >
                <th
                  scope="row"
                  class="p-3 font-medium"
                >
                  <NuxtLink
                    :to="classroomPath(room.id)"
                    :aria-label="'Abrir aula ' + room.classroom_label + ', ' + room.school_name + ', ' + room.grade_label + ', ' + room.period_key"
                    class="text-primary underline-offset-4 hover:underline"
                  >{{ room.classroom_label }}</NuxtLink>
                </th>
                <td class="p-3">
                  {{ room.school_name }}
                </td>
                <td class="p-3">
                  {{ room.grade_label }} · {{ room.period_key }}
                </td>
                <td class="p-3">
                  {{ room.reviewer_count }}
                </td>
                <td class="p-3">
                  <UBadge
                    :color="room.accepting_requests ? 'success' : 'neutral'"
                    variant="soft"
                  >
                    {{ room.accepting_requests ? 'Abierta' : 'Cerrada' }}
                  </UBadge>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </UCard>
    </template>
  </div>
</template>
