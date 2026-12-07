<script setup lang="ts">
import type { TableColumn, TableRow } from '@nuxt/ui'
import type { TableExportColumn, TableFilter } from '../../../shared/utils/table-tools'

import { putClassroomFirst } from '../../../shared/utils/classroom-list'

definePageMeta({ layout: 'dashboard', middleware: 'auth' })
useSeoMeta({ title: 'Aulas y revisores' })

const tabs = [
  { label: 'Aulas gestionadas', icon: 'i-lucide-list', value: 'gestionadas', slot: 'gestionadas' }
]
const createOpen = ref(false)
const lastCreatedId = ref<string>()

const { data, error, pending: loading } = await useFetch('/api/catalog/classrooms')

type ClassroomRow = NonNullable<typeof data.value>['classrooms'][number]
const filters: TableFilter<ClassroomRow>[] = [
  { id: 'school', label: 'Escuela', kind: 'choice', value: room => room.school_name },
  { id: 'grade', label: 'Grado', kind: 'choice', value: room => room.grade_label },
  { id: 'reviewers', label: 'Revisores', kind: 'choice', value: room => String(room.reviewer_count) },
  { id: 'admissions', label: 'Matrícula', kind: 'choice', value: room => room.accepting_requests ? 'open' : 'closed',
    options: [{ label: 'Abierta', value: 'open' }, { label: 'Cerrada', value: 'closed' }] }
]
const exportColumns: TableExportColumn<ClassroomRow>[] = [
  { header: 'Aula', value: room => room.classroom_label },
  { header: 'Escuela', value: room => room.school_name },
  { header: 'Grado', value: room => room.grade_label },
  { header: 'Período', value: room => room.period_key },
  { header: 'Revisores', value: room => room.reviewer_count },
  { header: 'Matrícula', value: room => room.accepting_requests ? 'Abierta' : 'Cerrada' }
]

const columns: TableColumn<ClassroomRow>[] = [
  { accessorKey: 'classroom_label', header: 'Aula' },
  { accessorKey: 'school_name', header: 'Escuela' },
  { id: 'plan', accessorFn: room => room.grade_label + ' · ' + room.period_key, header: 'Grado y período' },
  { accessorKey: 'reviewer_count', header: 'Revisores' },
  { accessorKey: 'accepting_requests', header: 'Matrícula' }
]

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
      reviewer_count: 0, reviewers: []
    }
    data.value = { ...data.value, classrooms: putClassroomFirst(data.value.classrooms, saved) }
    planKey.value = ''
    school.value = ''
    label.value = ''
    lastCreatedId.value = result.id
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

function openRoom(event: Event, row: TableRow<ClassroomRow>) {
  if ((event instanceof MouseEvent || event instanceof KeyboardEvent)
    && (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey)) return
  void navigateTo(classroomPath(row.original.id))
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
      :ui="{ root: 'gap-[40px]', list: 'sticky top-0 z-10 mb-0 min-h-12 items-center bg-default overflow-x-auto overflow-y-hidden px-4 pb-px sm:px-6', trigger: 'shrink-0 whitespace-nowrap ps-0 pe-1.5', indicator: 'bottom-0', content: 'w-full min-w-0 px-4 pb-5 sm:px-6' }"
    >
      <template #list-trailing>
        <div class="ms-auto flex shrink-0 items-center ps-2">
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
              size="sm"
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
        </div>
      </template>
      <template #gestionadas>
        <UCard :ui="{ root: 'ring-inset', body: 'p-0 sm:p-0' }">
          <CustomTable
            title="Aulas gestionadas"
            :data="data.classrooms"
            :columns="columns"
            :row-key="room => room.id"
            :row-label="room => room.classroom_label + ', ' + room.school_name"
            :on-row-select="openRoom"
            :selection-scope="lastCreatedId"
            :filters="filters"
            :export-columns="exportColumns"
            :empty="data.classrooms.length ? 'No hay aulas que coincidan con los filtros.' : 'Aún no hay aulas creadas. Usa Crear aula para empezar.'"
            caption="Aulas gestionadas. Abre un aula para ver sus detalles."
            file-name="rankup-aulas"
            :ui="{ base: 'w-full', th: 'p-3', td: 'p-3 text-default', tr: 'data-[selectable=true]:cursor-pointer focus-within:bg-elevated/60' }"
          >
            <template #classroom_label-cell="{ row }">
              <NuxtLink
                :to="classroomPath(row.original.id)"
                :aria-label="'Abrir aula ' + row.original.classroom_label + ', ' + row.original.school_name + ', ' + row.original.grade_label + ', ' + row.original.period_key"
                class="font-medium text-primary underline-offset-4 hover:underline"
              >{{ row.original.classroom_label }}</NuxtLink>
            </template>
            <template #reviewer_count-cell="{ row }">
              <UAvatarGroup
                v-if="row.original.reviewers?.length"
                as="span"
                role="group"
                :aria-label="row.original.reviewers.map(reviewer => reviewer.name || 'Revisor').join(', ')"
                :max="4"
                size="sm"
              >
                <UAvatar
                  v-for="reviewer in row.original.reviewers"
                  :key="reviewer.id"
                  :as="{ img: 'img' }"
                  :src="reviewer.has_avatar ? '/api/catalog/reviewer-avatar/' + reviewer.id : undefined"
                  :alt="reviewer.name || 'Revisor'"
                  :title="reviewer.name || 'Revisor'"
                  :icon="reviewer.name ? undefined : 'i-lucide-user'"
                />
              </UAvatarGroup>
              <span
                v-else-if="row.original.reviewer_count"
                class="text-muted"
              >Avatares no disponibles</span>
              <span
                v-else
                class="text-muted"
              >Sin revisores</span>
            </template>
            <template #accepting_requests-cell="{ row }">
              <UBadge
                :color="row.original.accepting_requests ? 'success' : 'error'"
                :class="row.original.accepting_requests ? 'text-success' : 'text-error'"
                variant="soft"
              >
                {{ row.original.accepting_requests ? 'Abierta' : 'Cerrada' }}
              </UBadge>
            </template>
          </CustomTable>
        </UCard>
      </template>
    </UTabs>
  </div>
</template>
