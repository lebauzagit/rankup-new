<script setup lang="ts">
import { putClassroomFirst } from '../../../shared/utils/classroom-list'

definePageMeta({ layout: 'dashboard', middleware: 'auth' })
useSeoMeta({ title: 'Aulas y revisores' })

const tabs = [
  { label: 'Aulas gestionadas', icon: 'i-lucide-list', value: 'gestionadas', slot: 'gestionadas' }
]
const createOpen = ref(false)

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
  if (busy.value || !data.value || !selected.value || !school.value.trim() || !label.value.trim()) return
  const plan = selected.value
  const schoolName = school.value.trim()
  const roomLabel = label.value.trim()
  busy.value = true
  try {
    const result = await $fetch('/api/catalog/classrooms', {
      method: 'POST',
      body: {
        action: 'create',
        grade: plan.grade_label,
        period: plan.period_key,
        school: schoolName,
        label: roomLabel
      }
    })
    const saved = {
      id: result.id,
      school_name: schoolName,
      classroom_label: roomLabel,
      grade_label: plan.grade_label,
      period_key: plan.period_key,
      accepting_requests: false,
      reviewer_count: 0
    }
    data.value = { ...data.value, classrooms: putClassroomFirst(data.value.classrooms, saved) }
    planKey.value = ''
    school.value = ''
    label.value = ''
    createOpen.value = false
    toast.add({ title: 'Aula creada. La matrícula queda cerrada hasta que la abras.', color: 'success' })

    const updated = await $fetch('/api/catalog/classrooms').catch(() => null)
    if (updated) {
      const confirmed = updated.classrooms.find(room => room.id === saved.id) ?? saved
      data.value = { ...updated, classrooms: putClassroomFirst(updated.classrooms, confirmed) }
    }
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
  <div class="relative w-full min-w-0">
    <h1 class="sr-only">
      Aulas y revisores
    </h1>
    <UAlert
      v-if="error?.statusCode === 403"
      color="warning"
      title="Área reservada a administradores del catálogo."
    />
    <UAlert
      v-else-if="error && !data"
      color="error"
      title="No se pudieron cargar las aulas."
      class="m-4"
    />
    <p
      v-else-if="loading && !data"
      class="m-4"
      role="status"
    >
      Cargando aulas…
    </p>
    <UTabs
      v-else-if="data"
      default-value="gestionadas"
      :items="tabs"
      variant="link"
      activation-mode="manual"
      :unmount-on-hide="false"
      :ui="{ root: 'gap-[40px]', list: 'sticky top-0 z-10 mb-0 min-h-12 bg-default overflow-x-auto overflow-y-hidden px-4 pb-px sm:px-6', trigger: 'shrink-0 whitespace-nowrap ps-0 pe-1.5', indicator: 'bottom-0', content: 'w-full min-w-0 px-4 pb-5 sm:px-6' }"
    >
      <template #gestionadas>
        <UCard :ui="{ root: 'ring-inset', body: 'p-0 sm:p-0' }">
          <template #header>
            <h2 class="font-semibold">
              Aulas gestionadas
            </h2>
          </template>
          <p
            v-if="!data.classrooms.length"
            class="p-4 text-muted sm:px-6"
          >
            Aún no hay aulas creadas. Usa «Crear aula» en la barra superior para empezar.
          </p>
          <div
            v-else
            class="overflow-x-auto"
          >
            <table class="w-full text-left text-sm">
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
    </UTabs>
    <ClientOnly>
      <Teleport
        v-if="data && error?.statusCode !== 403"
        to="#rankup-classrooms-actions"
        defer
      >
        <UModal
          v-model:open="createOpen"
          title="Crear aula"
          description="Elige un plan activado e indica la escuela y el nombre del aula."
          :dismissible="!busy"
          :close="!busy"
        >
          <UButton
            icon="i-lucide-plus"
            label="Crear aula"
          />
          <template #body>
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
              id="rankup-create-classroom-form"
              class="grid gap-4"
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
                  :disabled="busy"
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
                  :disabled="busy"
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
                  :disabled="busy"
                  required
                  class="w-full"
                />
              </UFormField>
            </form>
          </template>
          <template #footer>
            <div class="flex w-full justify-end gap-2">
              <UButton
                color="neutral"
                variant="outline"
                type="button"
                :disabled="busy"
                @click="createOpen = false"
              >
                Cancelar
              </UButton>
              <UButton
                v-if="options.length"
                type="submit"
                form="rankup-create-classroom-form"
                :loading="busy"
                :disabled="busy || !selected || !school.trim() || !label.trim()"
              >
                Crear aula
              </UButton>
            </div>
          </template>
        </UModal>
      </Teleport>
    </ClientOnly>
  </div>
</template>
