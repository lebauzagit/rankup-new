<script setup lang="ts">
definePageMeta({ layout: 'dashboard', middleware: 'auth' })
useSeoMeta({ title: 'Matrícula | RankUp', titleTemplate: '%s', robots: 'noindex' })

const { data, error, status, refresh } = useFetch('/api/enrollment', { server: false })
const selected = ref<string>()
const busy = ref(false)
const notice = ref('')
const failure = ref('')
const choice = ref<{ action: 'decide', enrollmentId: string, decision: 'approved' | 'rejected' }>()
const modalOpen = ref(false)

const labels = { pending: 'Pendiente', approved: 'Aprobada', rejected: 'Rechazada' }
const colors = { pending: 'warning', approved: 'success', rejected: 'error' } as const
const states = ['pending', 'approved', 'rejected'] as const
type State = typeof states[number]

function statusKey(value: string): State {
  return states.find(state => state === value) ?? 'pending'
}

const options = computed(() => (data.value?.classrooms ?? []).map(item => ({
  value: item.id,
  label: [item.school_name, item.grade_label, item.classroom_label, item.period_key].join(' · ')
})))

type Action = NonNullable<typeof choice.value> | { action: 'request', classroomId: string }

function review(enrollmentId: string, decision: 'approved' | 'rejected') {
  choice.value = { action: 'decide', enrollmentId, decision }
  modalOpen.value = true
}

async function submit(body: Action) {
  if (busy.value) return
  busy.value = true
  notice.value = ''
  failure.value = ''
  try {
    await $fetch('/api/enrollment', { method: 'POST', body })
    modalOpen.value = false
    if (body.action === 'request') selected.value = undefined
    notice.value = body.action === 'request' ? 'Solicitud enviada.' : 'Decisión guardada.'
    await refresh()
  } catch (cause) {
    modalOpen.value = false
    const code = (cause as { statusCode?: number }).statusCode
    failure.value = code === 409
      ? 'Ya tienes una solicitud para esta aula o una matrícula pendiente o aprobada en el período.'
      : code === 403 || code === 404
        ? 'El aula o la solicitud ya no está disponible para esta acción.'
        : 'No se pudo guardar el cambio. Intenta de nuevo.'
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
      <p class="mt-2 text-muted">
        Participar es voluntario. Envía tu solicitud y comparte su referencia con el responsable de tu aula para que pueda identificarla.
      </p>
    </header>

    <UAlert
      v-if="notice"
      color="success"
      :title="notice"
      role="status"
    />
    <UAlert
      v-if="failure"
      color="error"
      :title="failure"
      role="alert"
    />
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
      <UCard>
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
          @submit.prevent="selected && submit({ action: 'request', classroomId: selected })"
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
          <p
            v-if="data.classroomLimitReached"
            class="text-sm text-muted"
          >
            Se muestran las primeras 100 aulas abiertas.
          </p>
          <UButton
            type="submit"
            :disabled="!selected"
            :loading="busy"
          >
            Enviar solicitud
          </UButton>
        </form>
      </UCard>

      <UCard>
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
                :color="colors[statusKey(item.status)]"
                variant="subtle"
              >
                {{ labels[statusKey(item.status)] }}
              </UBadge>
            </div>
            <p class="break-all text-sm text-muted">
              Período: {{ item.period_key }}. Referencia: {{ item.id }}
            </p>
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
          v-if="!data.queue.length"
          class="text-muted"
        >
          No tienes solicitudes pendientes en tus aulas.
        </p>
        <ul
          v-else
          class="divide-y divide-default"
        >
          <li
            v-for="item in data.queue"
            :key="item.id"
            class="space-y-2 py-3"
          >
            <p class="font-medium">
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
      v-model:open="modalOpen"
      title="Confirmar decisión"
      description="Verifica la referencia con el alumno. La decisión no se puede modificar aquí."
    >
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
          {{ choice.decision === 'rejected' ? 'Confirmar rechazo' : 'Confirmar aprobación' }}
        </UButton>
      </template>
    </UModal>
  </div>
</template>
