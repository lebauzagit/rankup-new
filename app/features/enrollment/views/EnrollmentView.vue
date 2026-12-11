<script setup lang="ts">
import type { TableColumn, TableRow } from '@nuxt/ui'
import type { EnrollmentRow } from '~~/shared/types/enrollment'
import type { TableViewContext } from '~~/shared/utils/table-tools'
import { adjacentListItems } from '~~/shared/utils/list-navigation'
import EnrollmentRequestModal from '../components/EnrollmentRequestModal.vue'
import { useEnrollment } from '../composables/useEnrollment'
import { enrollmentDetail, enrollmentPath, enrollmentStatus } from '../utils/enrollment-display'

const {
  data, error, status, refresh, selected, studentName, legacyNames, legacyName, busy,
  choice, modalOpen, reviewQueue, selectedReview, school, grade, schools, grades,
  classroomOptions, selectedClassroom, activeLink, pendingLink, latestPendingRequest, canOpenRequest, yearOrPeriod, review, submit
} = useEnrollment()

const route = useRoute()
const requestOpen = ref(false)
const editNameOpen = ref(false)
const withdrawOpen = ref(false)
const tableContext = ref<TableViewContext>({ filters: {}, page: 1 })
const detailTab = ref<string | number>('resumen')
const columns = computed<TableColumn<EnrollmentRow>[]>(() => [
  ...(data.value?.canReview ? [{ accessorKey: 'student_name', header: 'Alumno' } as const] : []),
  { id: 'school', accessorFn: row => row.classroom?.school_name ?? '—', header: 'Escuela' },
  { id: 'classroom', accessorFn: row => row.classroom?.classroom_label ?? '—', header: 'Aula' },
  { id: 'grade', accessorFn: row => row.classroom?.grade_label ?? '—', header: 'Grado' },
  { id: 'period', accessorFn: row => yearOrPeriod(row.period_key), header: 'Curso o período' },
  { accessorKey: 'status', header: 'Estado' }
])
const listLabel = computed(() => data.value?.canReview ? 'Solicitudes pendientes' : 'Mis solicitudes')
const rows = computed(() => data.value?.canReview ? reviewQueue.value : data.value?.own ?? [])
const requestId = computed(() => typeof route.query.solicitud === 'string' ? route.query.solicitud : undefined)
const item = computed(() => rows.value.find(row => row.id === requestId.value))
const neighbors = computed(() => {
  const ids = rows.value.map(row => row.id)
  return adjacentListItems(ids, item.value?.id ?? '', new Set(ids))
})
const breadcrumbs = computed(() => [
  { label: listLabel.value, to: enrollmentPath, disabled: busy.value },
  { label: 'Detalle de solicitud', active: true }
])
const canAddName = computed(() => !!item.value && !data.value?.canReview && !item.value.student_name
  && (item.value.status === 'pending' || item.value.status === 'approved'))

watch(requestId, () => {
  detailTab.value = 'resumen'
  editNameOpen.value = false
  withdrawOpen.value = false
})
watch(() => item.value?.status, (status) => {
  if (status !== 'pending') withdrawOpen.value = false
})

function openDetail(_: Event, row: TableRow<EnrollmentRow>) {
  return navigateTo(enrollmentDetail(row.original.id))
}

async function request(classroomId: string, name: string) {
  if (await submit({ action: 'request', classroomId, studentName: name })) {
    requestOpen.value = false
    tableContext.value = { filters: {}, page: 1 }
  }
}

async function saveName(id: string) {
  if (await submit({ action: 'add-name', enrollmentId: id, studentName: legacyName(id) })) editNameOpen.value = false
}

async function withdrawRequest(id: string) {
  if (await submit({ action: 'withdraw', enrollmentId: id })) withdrawOpen.value = false
}

async function saveDecision() {
  if (choice.value && await submit(choice.value)) await navigateTo(enrollmentPath, { replace: true })
}
</script>

<template>
  <div class="relative w-full min-w-0">
    <h1 class="sr-only">
      Vinculación a aulas
    </h1>
    <UAlert
      v-if="error && !data"
      color="warning"
      title="No se pudo cargar la vinculación a aulas."
      class="m-4"
    >
      <template #actions>
        <UButton
          label="Reintentar"
          variant="outline"
          @click="refresh()"
        />
      </template>
    </UAlert>
    <p
      v-else-if="!data && (status === 'pending' || status === 'idle')"
      role="status"
      class="m-4 text-muted"
    >
      Cargando solicitudes de aula…
    </p>
    <template v-else-if="data">
      <CustomBreadcrumb
        v-if="requestId"
        :items="breadcrumbs"
        :previous-to="neighbors.previous ? enrollmentDetail(neighbors.previous) : undefined"
        :next-to="neighbors.next ? enrollmentDetail(neighbors.next) : undefined"
        previous-label="Solicitud anterior"
        next-label="Solicitud siguiente"
        :busy="busy"
      />
      <CustomTabs
        v-if="!requestId"
        default-value="solicitudes"
        dashboard-aligned
        responsive-actions
        :items="[{ label: data.canReview ? 'Solicitudes de aula' : listLabel, value: 'solicitudes', slot: 'solicitudes', icon: 'i-lucide-clipboard-list' }]"
        :ui="{ content: 'w-full min-w-0 space-y-4 px-4 pb-5 sm:px-6' }"
      >
        <template
          v-if="!data.canReview"
          #actions
        >
          <UButton
            v-if="latestPendingRequest"
            :to="enrollmentDetail(latestPendingRequest.id)"
            icon="i-lucide-clipboard-list"
            label="Ver mi solicitud"
            size="sm"
          />
          <EnrollmentRequestModal
            v-if="canOpenRequest"
            v-model:open="requestOpen"
            v-model:school="school"
            v-model:grade="grade"
            v-model:selected="selected"
            v-model:student-name="studentName"
            :trigger-label="latestPendingRequest ? 'Confirmar aula de otro curso' : undefined"
            :schools="schools"
            :grades="grades"
            :classroom-options="classroomOptions"
            :selected-classroom="selectedClassroom"
            :active-link="!!activeLink"
            :pending-link="!!pendingLink"
            :limit-reached="data.classroomLimitReached"
            :busy="busy"
            @request="request"
          />
        </template>
        <template #solicitudes>
          <p class="text-muted">
            {{ data.canReview ? 'Revisa las solicitudes de las aulas que tienes asignadas.' : 'La escuela te matricula y te asigna un aula. En RankUp confirmas cuál es; un supervisor de esa aula revisará la solicitud.' }}
          </p>
          <UCard :ui="{ body: 'p-0 sm:p-0' }">
            <CustomTable
              v-model:view-context="tableContext"
              :data="rows"
              :columns="columns"
              :row-key="row => row.id"
              :on-row-select="openDetail"
              :caption="listLabel"
              :title="listLabel"
              :empty="data.canReview ? 'No tienes solicitudes pendientes en tus aulas.' : 'Todavía no has solicitado un aula.'"
              :ui="{ tr: 'data-[selectable=true]:cursor-pointer focus-within:bg-elevated/60' }"
              readonly
            >
              <template #classroom-cell="{ row }">
                <NuxtLink
                  :to="enrollmentDetail(row.original.id)"
                  class="font-medium text-primary underline-offset-4 hover:underline"
                  :aria-label="'Ver solicitud de ' + (row.original.student_name || 'aula') + ', ' + (row.original.classroom?.classroom_label || 'sin aula')"
                  @click.stop
                >
                  {{ row.original.classroom?.classroom_label ?? 'Ver solicitud' }}
                </NuxtLink>
              </template>
              <template #status-cell="{ row }">
                <div class="flex flex-wrap gap-1">
                  <UBadge
                    :color="enrollmentStatus[row.original.status].color"
                    variant="soft"
                  >
                    {{ enrollmentStatus[row.original.status].label }}
                  </UBadge>
                  <UBadge
                    v-if="row.original.is_transfer && row.original.status === 'pending'"
                    color="info"
                    variant="soft"
                  >
                    Traslado
                  </UBadge>
                </div>
              </template>
            </CustomTable>
          </UCard>
          <p
            v-if="data.canReview && data.morePending"
            class="text-sm text-muted"
          >
            Hay más solicitudes. Aparecerán al resolver las primeras.
          </p>
        </template>
      </CustomTabs>
      <UAlert
        v-else-if="!item"
        class="m-4"
        color="warning"
        title="La solicitud no está disponible"
        description="Vuelve al listado para consultar las solicitudes que puedes ver."
      />
      <template v-else>
        <ClientOnly>
          <Teleport
            defer
            to="#rankup-dashboard-page-actions"
          >
            <template v-if="data.canReview && item.status === 'pending'">
              <UTooltip text="Aprobar solicitud">
                <UButton
                  icon="i-lucide-check"
                  aria-label="Aprobar solicitud"
                  color="success"
                  variant="ghost"
                  :disabled="busy"
                  @click="review(item.id, 'approved')"
                />
              </UTooltip>
              <UTooltip text="Rechazar solicitud">
                <UButton
                  icon="i-lucide-x"
                  aria-label="Rechazar solicitud"
                  color="error"
                  variant="ghost"
                  :disabled="busy"
                  @click="review(item.id, 'rejected')"
                />
              </UTooltip>
            </template>
            <UModal
              v-else-if="canAddName"
              v-model:open="editNameOpen"
              title="Completar nombre"
              description="Comprueba que coincide con el registro de tu aula."
              :dismissible="!busy"
              :close="!busy"
            >
              <UTooltip text="Completar nombre">
                <UButton
                  icon="i-lucide-pencil"
                  aria-label="Completar nombre"
                  color="neutral"
                  variant="ghost"
                />
              </UTooltip>
              <template #body>
                <form
                  id="rankup-complete-enrollment-name"
                  @submit.prevent="saveName(item.id)"
                >
                  <UFormField
                    label="Nombre y apellidos"
                    name="student-name"
                    required
                  >
                    <UInput
                      :model-value="legacyName(item.id)"
                      autocomplete="name"
                      :maxlength="120"
                      class="w-full"
                      @update:model-value="legacyNames[item.id] = String($event)"
                    />
                  </UFormField>
                </form>
              </template>
              <template #footer>
                <UButton
                  label="Cancelar"
                  color="neutral"
                  variant="outline"
                  :disabled="busy"
                  @click="editNameOpen = false"
                />
                <UButton
                  label="Guardar nombre"
                  type="submit"
                  form="rankup-complete-enrollment-name"
                  :loading="busy"
                  :disabled="busy || legacyName(item.id).trim().length < 2"
                />
              </template>
            </UModal>
            <UModal
              v-if="!data.canReview && item.status === 'pending'"
              v-model:open="withdrawOpen"
              title="Retirar solicitud"
              :description="item.is_transfer
                ? 'El supervisor ya no revisará esta solicitud de traslado. Tu aula actual no cambia.'
                : 'El supervisor ya no revisará esta solicitud. Podrás enviar otra si la necesitas.'"
              :dismissible="!busy"
              :close="!busy"
            >
              <UTooltip text="Retirar solicitud">
                <UButton
                  icon="i-lucide-circle-x"
                  aria-label="Retirar solicitud"
                  color="error"
                  variant="soft"
                  :disabled="busy"
                />
              </UTooltip>
              <template #footer>
                <UButton
                  label="Volver"
                  color="neutral"
                  variant="outline"
                  :disabled="busy"
                  @click="withdrawOpen = false"
                />
                <UButton
                  label="Retirar solicitud"
                  color="error"
                  :loading="busy"
                  @click="withdrawRequest(item.id)"
                />
              </template>
            </UModal>
          </Teleport>
        </ClientOnly>
        <CustomTabs
          v-model="detailTab"
          dashboard-aligned
          :items="[{ label: 'Resumen', value: 'resumen', slot: 'resumen', icon: 'i-lucide-layout-list' }]"
          :ui="{ content: 'mx-auto w-full max-w-4xl px-4 pb-5 sm:px-6' }"
        >
          <template #panel-heading>
            <header class="mb-4">
              <p class="text-sm text-muted">
                {{ item.classroom?.school_name }}
              </p>
              <h2 class="text-2xl font-semibold">
                {{ item.is_transfer ? 'Traslado de aula' : 'Vinculación al aula' }} {{ item.classroom?.classroom_label }}
              </h2>
            </header>
          </template>
          <template #resumen>
            <UCard>
              <template #header>
                <h2 class="font-semibold">
                  Datos de la solicitud
                </h2>
              </template>
              <dl class="grid grid-cols-2 gap-4">
                <div>
                  <dt class="text-sm text-muted">
                    Nombre y apellidos
                  </dt>
                  <dd>{{ item.student_name ?? 'Nombre no registrado' }}</dd>
                </div>
                <div>
                  <dt class="text-sm text-muted">
                    Grado
                  </dt>
                  <dd>{{ item.classroom?.grade_label ?? '—' }}</dd>
                </div>
                <div>
                  <dt class="text-sm text-muted">
                    Curso o período
                  </dt>
                  <dd>{{ yearOrPeriod(item.period_key) }}</dd>
                </div>
                <div>
                  <dt class="text-sm text-muted">
                    Estado
                  </dt>
                  <dd>
                    <UBadge
                      :color="enrollmentStatus[item.status].color"
                      variant="soft"
                    >
                      {{ enrollmentStatus[item.status].label }}
                    </UBadge>
                  </dd>
                </div>
                <div class="col-span-full">
                  <dt class="text-sm text-muted">
                    Referencia
                  </dt>
                  <dd class="break-all text-sm">
                    {{ item.id }}
                  </dd>
                </div>
              </dl>
              <p
                v-if="data.canReview"
                class="mt-4 text-sm text-muted"
              >
                Contrasta la solicitud con el registro escolar antes de confirmar tu decisión.
              </p>
              <p
                v-else-if="canAddName"
                class="mt-4 text-sm text-muted"
              >
                Si tu solicitud no tiene nombre, puedes completarlo desde la barra de acciones.
              </p>
            </UCard>
          </template>
        </CustomTabs>
      </template>
    </template>
    <UModal
      v-if="data?.canReview"
      v-model:open="modalOpen"
      title="Confirmar decisión"
      :dismissible="!busy"
      :close="!busy"
      :ui="{ content: 'max-w-2xl' }"
      :description="selectedReview?.student_name ? 'Contrasta la solicitud con el registro escolar. Si hay dudas de identidad, usa el contacto que ya tiene la escuela.' : 'No hay nombre registrado; verifica la referencia con el alumno antes de decidir.'"
    >
      <template #body>
        <div
          v-if="selectedReview"
          class="space-y-1"
        >
          <p class="font-semibold">
            {{ selectedReview.student_name ?? 'Nombre no registrado' }}
          </p>
          <p class="text-sm text-muted">
            {{ selectedReview.classroom.school_name }} · {{ selectedReview.classroom.grade_label }} · {{ selectedReview.classroom.classroom_label }}
          </p>
          <p class="break-all text-xs text-muted">
            Referencia: {{ selectedReview.id }}
          </p>
          <UAlert
            v-if="selectedReview.is_transfer && choice?.decision === 'approved'"
            color="warning"
            title="Confirmar traslado"
            description="El aula actual dejará de estar activa. Las notas certificadas compatibles cuentan en el aula nueva. El historial anterior se conserva."
          />
        </div>
      </template>
      <template #footer>
        <UButton
          color="neutral"
          variant="outline"
          :disabled="busy"
          @click="modalOpen = false"
        >
          Cancelar
        </UButton>
        <UButton
          v-if="choice"
          :color="choice.decision === 'rejected' ? 'error' : 'primary'"
          :loading="busy"
          @click="saveDecision"
        >
          {{ choice.decision === 'rejected' ? 'Confirmar rechazo' : choice.confirmTransfer ? 'Confirmar traslado' : 'Confirmar aprobación' }}
        </UButton>
      </template>
    </UModal>
  </div>
</template>
