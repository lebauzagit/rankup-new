<script setup lang="ts">
import { useGradeWorkspace } from '../composables/useGradeWorkspace'

const {
  data, status, error, enrollmentChoice, cycleChoice, cycle, summary, forms, formChoice, activeForm,
  formExams, editableExams, formSummary, dirty, busy, sending, stale, errors, key, state, editable,
  submissions, value, edit, mutate, reload, requiredExams
} = useGradeWorkspace()
const number = new Intl.NumberFormat('es', { maximumFractionDigits: 2 })
const date = (value: string) => new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(value + 'T12:00:00Z'))
const labels: Record<string, string> = { missing: 'Sin registrar', draft: 'Borrador privado', pending: 'En revisión', certified: 'Certificada', returned: 'Devuelta' }
const formIndex = computed(() => forms.value.findIndex(form => form.id === formChoice.value))
const blocked = computed(() => busy.value || stale.value || status.value === 'pending' || Boolean(error.value))
async function save(submit: boolean, officialOnly = false) {
  const invalid = await mutate(submit, officialOnly)
  if (invalid) {
    await nextTick()
    document.getElementById('score-' + invalid)?.focus()
  }
}
async function goToForm(index: number) {
  const form = forms.value[index]
  if (!form || busy.value) return
  formChoice.value = form.id
  await nextTick()
  const title = document.getElementById('capture-form-title')
  title?.focus({ preventScroll: true })
  title?.scrollIntoView({ block: 'start' })
}
</script>

<template>
  <slot
    v-if="data?.isReviewer"
    name="reviewer"
  />
  <div
    v-else
    class="w-full min-w-0 space-y-6 p-4 sm:p-6"
  >
    <header class="flex flex-wrap items-start justify-between gap-3">
      <div class="min-w-0 flex-1">
        <h1 class="text-2xl font-semibold">
          Mis notas
        </h1>
        <p class="mt-2 text-muted">
          Un período, todas tus asignaturas. Avanza a tu ritmo y guarda tu progreso.
        </p>
      </div>
      <UTooltip text="Actualizar estados">
        <UButton
          variant="outline"
          color="neutral"
          icon="i-lucide-refresh-cw"
          aria-label="Actualizar estados"
          :loading="status === 'pending'"
          :disabled="busy"
          @click="reload"
        />
      </UTooltip>
    </header>
    <UAlert
      v-if="error"
      color="error"
      title="No se pudieron actualizar las notas. Tus entradas se conservan."
      description="Actualiza los estados antes de continuar."
    />
    <p
      v-if="!data && (status === 'pending' || status === 'idle')"
      role="status"
    >
      Cargando notas…
    </p>
    <UCard v-if="data && !data.activeId">
      <p class="mb-3">
        Necesitas una matrícula aprobada para registrar notas.
      </p>
      <UButton
        to="/enrollment"
        variant="outline"
      >
        Ir a Matrícula
      </UButton>
    </UCard>
    <template v-if="data?.activeId">
      <UFormField label="Matrícula">
        <USelectMenu
          v-model="enrollmentChoice"
          :disabled="busy || status === 'pending'"
          :items="data.enrollments.map(item => ({ value: item.id, label: [item.classroom.school_name, item.classroom.grade_label, item.classroom.classroom_label, item.period_key, item.status === 'transferred' ? 'Historial' : ''].filter(Boolean).join(' · ') }))"
          value-key="value"
          :ui="{ value: 'min-w-0 whitespace-normal wrap-anywhere text-start', itemLabel: 'whitespace-normal wrap-anywhere' }"
          class="w-full min-w-0"
        />
      </UFormField>
      <UAlert
        v-if="data.historical"
        color="info"
        title="Historial del aula anterior"
        description="Solo consulta. Las certificaciones compatibles conservan su reconocimiento por traslado."
      />
      <div class="space-y-3">
        <UFormField
          label="Formulario de captura"
        >
          <USelect
            v-model="formChoice"
            :disabled="busy || status === 'pending'"
            :items="forms.map(form => ({ value: form.id, label: form.label }))"
            class="w-full"
          />
        </UFormField>
        <p
          v-if="activeForm?.legacy"
          class="mt-3 text-sm text-muted"
        >
          Este plan conserva su calendario original y todas sus evaluaciones.
        </p>
      </div>
      <UAlert
        v-if="stale"
        color="warning"
        title="Cambió el estado de una nota"
        description="Actualiza los estados antes de guardar o enviar. Tus entradas se conservan."
      />
      <form
        v-if="activeForm"
        :key="data.activeId + ':' + activeForm.id"
        aria-labelledby="capture-form-title"
        class="space-y-4"
        novalidate
        @submit.prevent="save(true)"
      >
        <UCard>
          <template #header>
            <h2
              id="capture-form-title"
              tabindex="-1"
              class="scroll-mt-32 text-lg font-semibold"
            >
              {{ activeForm.label }}
            </h2>
            <p
              v-if="activeForm.coverageStart && activeForm.coverageEnd"
              class="mt-1 text-sm text-muted"
            >
              Período evaluado: {{ date(activeForm.coverageStart) }} — {{ date(activeForm.coverageEnd) }}
            </p>
            <p
              v-if="activeForm.captureDate"
              class="mt-1 text-sm text-muted"
            >
              Captura sugerida: {{ date(activeForm.captureDate) }}. Puedes registrar tus notas cuando estén disponibles.
            </p>
          </template>
          <div
            class="space-y-2"
            role="status"
            aria-live="polite"
          >
            <p class="text-sm">
              {{ formSummary.completed }} de {{ formSummary.total }} evaluaciones registradas · {{ formSummary.certified }} certificadas · {{ formSummary.pending }} en revisión
            </p>
            <UProgress
              :model-value="formSummary.completed"
              :max="formSummary.total || 1"
              aria-label="Progreso del formulario"
            />
          </div>
          <div class="mt-6 space-y-5">
            <fieldset
              v-for="exam in formExams"
              :key="exam.id"
              class="min-w-0 space-y-3 rounded-lg border border-default p-4"
            >
              <legend class="px-1 font-medium">
                {{ exam.shared_subjects?.join(' · ') ?? exam.subject_label }}
              </legend>
              <div class="flex flex-wrap items-start justify-between gap-2">
                <p class="text-sm text-muted">
                  {{ exam.exam_label }}
                </p>
                <UBadge
                  :color="state(exam.id) === 'certified' ? 'success' : state(exam.id) === 'returned' ? 'error' : state(exam.id) === 'pending' ? 'warning' : 'neutral'"
                  variant="soft"
                >
                  {{ submissions.get(exam.id)?.recognized_from_transfer ? 'Reconocida por traslado' : labels[state(exam.id)] }}
                </UBadge>
              </div>
              <p
                v-if="exam.shared_subjects?.length"
                class="text-sm text-muted"
              >
                Una sola nota para las asignaturas de este seminario.
              </p>
              <UFormField
                v-if="editable(exam.id)"
                :label="'Nota de ' + (exam.shared_subjects?.join(' · ') ?? exam.subject_label)"
                :name="'score-' + exam.id"
                :error="errors[key(exam.id)]"
                :hint="'De 0 a ' + number.format(exam.max_score)"
              >
                <UInput
                  :id="'score-' + exam.id"
                  :model-value="value(exam.id)"
                  :disabled="sending || status === 'pending'"
                  inputmode="decimal"
                  autocomplete="off"
                  class="w-full sm:w-40"
                  @update:model-value="edit(exam.id, String($event))"
                />
              </UFormField>
              <p
                v-else
                class="font-medium tabular-nums"
              >
                {{ number.format(submissions.get(exam.id)?.score ?? 0) }} / {{ number.format(exam.max_score) }}
              </p>
              <p
                v-if="state(exam.id) === 'returned'"
                class="text-sm text-error"
              >
                Motivo de devolución: {{ submissions.get(exam.id)?.return_reason }}
              </p>
            </fieldset>
          </div>
          <template
            v-if="!data.historical"
            #footer
          >
            <div class="flex flex-wrap items-center justify-between gap-3">
              <p
                class="text-sm text-muted"
                role="status"
              >
                {{ dirty.length ? dirty.length + (dirty.length === 1 ? ' cambio sin guardar en este formulario.' : ' cambios sin guardar en este formulario.') : 'Los borradores son privados.' }}
              </p>
              <div class="flex flex-wrap gap-2">
                <UButton
                  type="button"
                  icon="i-lucide-save"
                  variant="outline"
                  :loading="busy && !sending"
                  :disabled="blocked || !dirty.length"
                  @click="save(false)"
                >
                  Guardar borrador
                </UButton>
                <UButton
                  v-if="requiredExams.length"
                  type="button"
                  variant="soft"
                  :disabled="blocked"
                  @click="save(true, true)"
                >
                  Enviar evaluaciones del corte ({{ requiredExams.length }})
                </UButton>
                <UButton
                  type="submit"
                  icon="i-lucide-send"
                  :loading="sending"
                  :disabled="blocked || !editableExams.length"
                >
                  Enviar formulario
                </UButton>
              </div>
            </div>
            <p
              v-if="requiredExams.length"
              class="mt-3 text-sm"
            >
              Para «{{ cycle?.label }}» se enviarán solo estas asignaturas del formulario actual.
              {{ requiredExams.map(exam => exam.subject_label).join(', ') }}.
            </p>
            <p class="mt-3 text-sm text-muted">
              Para enviar el formulario completo, rellena todas las notas pendientes. Las certificadas y las que están en revisión se conservan.
            </p>
          </template>
        </UCard>
      </form>
      <p
        v-else
        class="text-muted"
      >
        Todavía no hay evaluaciones disponibles para esta matrícula.
      </p>
      <nav
        v-if="forms.length"
        aria-label="Formularios de captura"
        class="flex items-center justify-between gap-3"
      >
        <UButton
          color="neutral"
          variant="outline"
          icon="i-lucide-chevron-left"
          :disabled="busy || formIndex <= 0"
          @click="goToForm(formIndex - 1)"
        >
          Anterior
        </UButton>
        <span class="text-sm text-muted tabular-nums">{{ formIndex + 1 }} / {{ forms.length }}</span>
        <UButton
          color="neutral"
          variant="outline"
          trailing-icon="i-lucide-chevron-right"
          :disabled="busy || formIndex >= forms.length - 1"
          @click="goToForm(formIndex + 1)"
        >
          Siguiente
        </UButton>
      </nav>
      <UCard v-if="!data.historical">
        <h2 class="font-semibold">
          Tu próximo reto
        </h2>
        <p class="mt-2 text-sm text-muted">
          Competir es opcional. Las notas participan con tu alias cuando estén certificadas y el ciclo se publique.
        </p>
        <UFormField
          v-if="data.cycles.length"
          label="Ciclo del ranking"
          class="mt-4"
        >
          <USelect
            v-model="cycleChoice"
            :items="data.cycles.map(item => ({ value: item.id, label: item.label + (item.closed_at ? ' · Cerrado' : ' · Abierto') }))"
            class="w-full"
          />
        </UFormField>
        <p class="mt-3 text-sm">
          {{ summary.certified }} de {{ summary.total }} evaluaciones certificadas {{ cycle ? 'para este ciclo' : 'en el período' }}.
        </p>
        <UButton
          to="/ranking"
          variant="link"
          class="mt-2 px-0"
        >
          Ver mi participación en el ranking
        </UButton>
      </UCard>
    </template>
  </div>
</template>
