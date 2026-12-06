<script setup lang="ts">
definePageMeta({ layout: 'dashboard', middleware: 'auth' })
useSeoMeta({ title: 'Matrícula | RankUp', titleTemplate: '%s', robots: 'noindex' })

const { data, error, status, refresh } = useFetch('/api/enrollment', { server: false })
const selected = ref<string>()
const studentNameEdit = ref<string>()
const studentName = computed({
  get: () => studentNameEdit.value ?? data.value?.suggestedStudentName ?? '',
  set: (value: string) => { studentNameEdit.value = value }
})
const legacyNames = reactive<Record<string, string>>({})
const legacyName = (id: string) => legacyNames[id] ?? data.value?.suggestedStudentName ?? ''
const busy = ref(false)
const toast = useToast()
const choice = ref<{ action: 'decide', enrollmentId: string, decision: 'approved' | 'rejected', confirmTransfer?: boolean }>()
const modalOpen = ref(false)
const resolvedIds = ref(new Set<string>())
const reviewQueue = computed(() => (data.value?.queue ?? []).filter(row => !resolvedIds.value.has(row.id)))
const selectedReview = computed(() => data.value?.queue.find(row => row.id === choice.value?.enrollmentId))

const labels = { pending: 'Pendiente', approved: 'Aprobada', rejected: 'Rechazada', transferred: 'Trasladada' }
const colors = { pending: 'warning', approved: 'success', rejected: 'error', transferred: 'neutral' } as const
const states = ['pending', 'approved', 'rejected', 'transferred'] as const
type State = typeof states[number]

function statusKey(value: string): State {
  return states.find(state => state === value) ?? 'pending'
}

const options = computed(() => (data.value?.classrooms ?? []).map(item => ({
  value: item.id,
  label: [item.school_name, item.grade_label, item.classroom_label, item.period_key].join(' · ')
})))

type Action = NonNullable<typeof choice.value>
  | { action: 'request', classroomId: string, studentName: string }
  | { action: 'add-name', enrollmentId: string, studentName: string }

function review(enrollmentId: string, decision: 'approved' | 'rejected') {
  const transfer = reviewQueue.value.find(row => row.id === enrollmentId)?.is_transfer
  choice.value = { action: 'decide', enrollmentId, decision, confirmTransfer: transfer && decision === 'approved' }
  modalOpen.value = true
}

async function submit(body: Action) {
  if (busy.value) return
  busy.value = true
  try {
    await $fetch('/api/enrollment', { method: 'POST', body })
    modalOpen.value = false
    if (body.action === 'request') {
      selected.value = undefined
      studentNameEdit.value = undefined
    }
    if (body.action === 'add-name') legacyNames[body.enrollmentId] = ''
    if (body.action === 'decide') resolvedIds.value.add(body.enrollmentId)
    const title = body.action === 'request'
      ? 'Solicitud enviada.'
      : body.action === 'add-name'
        ? 'Nombre guardado.'
        : body.decision === 'rejected' ? 'Matrícula rechazada.' : body.confirmTransfer ? 'Traslado aprobado.' : 'Matrícula aprobada.'
    toast.add({ color: 'success', title })
    await refresh()
  } catch (cause) {
    modalOpen.value = false
    const code = (cause as { statusCode?: number }).statusCode
    const title = code === 409
      ? body.action === 'add-name'
        ? 'Esta matrícula ya no admite agregar el nombre.'
        : body.action === 'decide'
          ? 'La matrícula o el traslado cambió. Revisa la solicitud antes de decidir.'
          : 'Ya tienes una solicitud para esta aula o una pendiente en este período.'
      : code === 403 || code === 404
        ? 'El aula o la solicitud ya no está disponible para esta acción.'
        : 'No se pudo guardar el cambio. Intenta de nuevo.'
    toast.add({ color: 'error', title })
    if (code === 404 || code === 409) await refresh()
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="mx-auto max-w-4xl space-y-6">
    <header>
      <h1 class="text-2xl font-semibold text-highlighted">
        Matrícula
      </h1>
      <p
        v-if="data"
        class="mt-2 text-muted"
      >
        {{ data.canReview ? 'Revisa las solicitudes de las aulas que tienes asignadas.' : 'Participar es voluntario. Escribe tu nombre como figura en el registro del aula. No se mostrará en el ranking.' }}
      </p>
    </header>

    <div
      v-if="error"
      class="space-y-2"
    >
      <UAlert
        color="warning"
        title="No se pudo cargar Matrícula."
      />
      <UButton
        variant="outline"
        @click="refresh()"
      >
        Reintentar
      </UButton>
    </div>
    <p
      v-else-if="status === 'pending' || status === 'idle'"
      role="status"
      class="text-muted"
    >
      Cargando matrícula…
    </p>
    <template v-else-if="data">
      <UCard v-if="!data.canReview">
        <template #header>
          <h2 class="font-semibold">
            Solicitar un aula
          </h2>
        </template>
        <p
          v-if="!options.length"
          class="text-muted"
        >
          No hay aulas abiertas para recibir solicitudes.
        </p>
        <form
          v-else
          class="space-y-4"
          @submit.prevent="selected && submit({ action: 'request', classroomId: selected, studentName })"
        >
          <UFormField
            label="Aula"
            name="classroom"
          >
            <USelectMenu
              v-model="selected"
              value-key="value"
              :items="options"
              placeholder="Selecciona un aula"
              class="w-full"
            />
          </UFormField>
          <p class="text-sm text-muted">
            Si ya tienes una matrícula aprobada en ese período, la solicitud será un traslado. Tu aula actual no cambia mientras se revisa.
          </p>
          <UFormField
            label="Nombre y apellidos"
            name="student-name"
            help="Comprueba que coincide con el registro de tu aula."
            required
          >
            <UInput
              v-model="studentName"
              autocomplete="name"
              :maxlength="120"
              class="w-full"
            />
          </UFormField>
          <p
            v-if="data.classroomLimitReached"
            class="text-sm text-muted"
          >
            Se muestran las primeras 100 aulas abiertas.
          </p>
          <UButton
            type="submit"
            :disabled="!selected || studentName.trim().length < 2"
            :loading="busy"
          >
            Enviar solicitud
          </UButton>
        </form>
      </UCard>

      <UCard v-if="!data.canReview">
        <template #header>
          <h2 class="font-semibold">
            Mis solicitudes
          </h2>
        </template>
        <p
          v-if="!data.own.length"
          class="text-muted"
        >
          Todavía no has solicitado un aula.
        </p>
        <ul
          v-else
          class="divide-y divide-default"
        >
          <li
            v-for="item in data.own"
            :key="item.id"
            class="space-y-1 py-3"
          >
            <div class="flex flex-wrap items-center gap-2">
              <p class="font-medium">
                {{ item.classroom?.school_name }} · {{ item.classroom?.grade_label }} · {{ item.classroom?.classroom_label }}
              </p>
              <UBadge
                v-if="item.is_transfer && item.status === 'pending'"
                color="info"
                variant="subtle"
              >
                Traslado solicitado
              </UBadge>
              <UBadge
                :color="colors[statusKey(item.status)]"
                variant="subtle"
              >
                {{ labels[statusKey(item.status)] }}
              </UBadge>
            </div>
            <p class="break-all text-sm text-muted">
              Período: {{ item.period_key }}. Referencia: {{ item.id }}
            </p>
            <p
              v-if="item.student_name"
              class="text-sm text-muted"
            >
              Nombre en el aula: {{ item.student_name }}
            </p>
            <form
              v-else-if="item.status === 'pending' || item.status === 'approved'"
              class="flex flex-wrap items-end gap-2"
              @submit.prevent="submit({ action: 'add-name', enrollmentId: item.id, studentName: legacyName(item.id) })"
            >
              <UFormField
                label="Nombre y apellidos"
                :name="'student-name-' + item.id"
                help="Comprueba que coincide con el registro de tu aula."
              >
                <UInput
                  :model-value="legacyName(item.id)"
                  autocomplete="name"
                  :maxlength="120"
                  @update:model-value="legacyNames[item.id] = String($event)"
                />
              </UFormField>
              <UButton
                type="submit"
                size="sm"
                variant="outline"
                :disabled="busy || legacyName(item.id).trim().length < 2"
              >
                Guardar nombre
              </UButton>
            </form>
          </li>
        </ul>
      </UCard>

      <UCard v-if="data.canReview">
        <template #header>
          <h2 class="font-semibold">
            Solicitudes para revisar
          </h2>
        </template>
        <p
          v-if="!reviewQueue.length"
          class="text-muted"
        >
          No tienes solicitudes pendientes en tus aulas.
        </p>
        <ul
          v-else
          class="divide-y divide-default"
        >
          <li
            v-for="item in reviewQueue"
            :key="item.id"
            class="space-y-2 py-3"
          >
            <h3 class="font-semibold text-highlighted">
              {{ item.student_name ?? 'Nombre no registrado' }}
            </h3>
            <UBadge
              v-if="item.is_transfer"
              color="info"
              variant="subtle"
            >
              Solicitud de traslado
            </UBadge>
            <p class="text-sm text-muted">
              {{ item.classroom?.school_name }} · {{ item.classroom?.grade_label }} · {{ item.classroom?.classroom_label }}
            </p>
            <p class="break-all text-sm text-muted">
              Período: {{ item.period_key }}. Referencia: {{ item.id }}
            </p>
            <div class="flex flex-wrap gap-2">
              <UButton
                :disabled="busy"
                @click="review(item.id, 'approved')"
              >
                Aprobar
              </UButton>
              <UButton
                color="error"
                variant="outline"
                :disabled="busy"
                @click="review(item.id, 'rejected')"
              >
                Rechazar
              </UButton>
            </div>
          </li>
        </ul>
        <p
          v-if="data.morePending"
          class="mt-3 text-sm text-muted"
        >
          Hay más solicitudes. Aparecerán al resolver las primeras.
        </p>
      </UCard>
    </template>

    <UModal
      v-if="data?.canReview"
      v-model:open="modalOpen"
      title="Confirmar decisión"
      :description="selectedReview?.student_name ? 'Contrasta el nombre con el registro del aula. La decisión no se puede modificar aquí.' : 'No hay nombre registrado; verifica la referencia con el alumno antes de decidir.'"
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
            description="El aula actual dejará de estar activa. Las notas certificadas del mismo examen oficial contarán en el aula nueva; el historial anterior se conserva."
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
          @click="submit(choice)"
        >
          {{ choice.decision === 'rejected' ? 'Confirmar rechazo' : choice.confirmTransfer ? 'Confirmar traslado' : 'Confirmar aprobación' }}
        </UButton>
      </template>
    </UModal>
  </div>
</template>
