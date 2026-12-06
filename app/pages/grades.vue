<script setup lang="ts">
import type { GradeExam } from '../../shared/types/grades'

definePageMeta({ layout: 'dashboard', middleware: 'auth' })
useSeoMeta({ title: 'Notas | RankUp', titleTemplate: '%s', robots: 'noindex' })

const enrollment = ref<string>()
const { data, status, error, refresh } = useFetch('/api/grades', {
  server: false,
  query: computed(() => enrollment.value ? { enrollment: enrollment.value } : {})
})
const values = reactive<Record<string, string | undefined>>({})
const saving = ref(false)
const sending = ref(false)
const notice = ref('')
const failure = ref('')
const numberFormat = new Intl.NumberFormat('es', { maximumFractionDigits: 2 })

const enrollmentOptions = computed(() => (data.value?.enrollments ?? []).map(item => ({
  value: item.id,
  label: [item.classroom.school_name, item.classroom.grade_label, item.classroom.classroom_label, item.period_key].join(' · ')
})))
const enrollmentChoice = computed({
  get: () => enrollment.value ?? data.value?.activeId ?? undefined,
  set: (value: string | undefined) => {
    notice.value = ''
    failure.value = ''
    enrollment.value = value
  }
})
const submissions = computed(() => new Map((data.value?.submissions ?? []).map(item => [item.exam_id, item])))
const savedScores = computed(() => new Map((data.value?.drafts ?? []).map(item => [item.exam_id, item.score])))
const examGroups = computed(() => Object.entries(Object.groupBy(data.value?.exams ?? [], exam => exam.subject_label)))
function fieldKey(examId: string) {
  return (data.value?.activeId ?? '') + ':' + examId
}
function savedLabel(examId: string) {
  const score = savedScores.value.get(examId)
  return score === undefined ? 'Sin registrar' : 'Borrador: ' + numberFormat.format(score)
}
async function save(exam: GradeExam) {
  if (saving.value || !data.value?.activeId) return
  const key = fieldKey(exam.id)
  const score = (values[key] ?? '').trim().replace(',', '.')
  notice.value = ''
  failure.value = ''
  if (!/^[0-9]{1,6}(?:[.][0-9]{1,2})?$/.test(score) || Number(score) > exam.max_score) {
    failure.value = 'Escribe una nota entre 0 y ' + numberFormat.format(exam.max_score) + ', con hasta dos decimales.'
    return
  }
  saving.value = true
  try {
    await $fetch('/api/grades', { method: 'POST', body: { enrollmentId: data.value.activeId, examId: exam.id, score } })
    values[key] = undefined
    notice.value = 'Borrador guardado: ' + exam.subject_label + ' · ' + exam.exam_label + '.'
    await refresh()
  } catch {
    failure.value = 'No se pudo guardar la nota. Comprueba que la matrícula y el examen sigan disponibles.'
  } finally {
    saving.value = false
  }
}

async function submitGrade(exam: GradeExam) {
  if (sending.value || saving.value || !data.value?.activeId || !savedScores.value.has(exam.id)) return
  const current = submissions.value.get(exam.id)
  if (current && current.status !== 'returned') return
  sending.value = true
  notice.value = ''
  failure.value = ''
  try {
    await $fetch('/api/grades/submissions', { method: 'POST', body: { enrollmentId: data.value.activeId, examId: exam.id } })
    notice.value = 'Nota enviada a revisión.'
    await refresh()
  } catch (cause) {
    const conflict = (cause as { statusCode?: number }).statusCode === 409
    failure.value = conflict ? 'Esa nota ya se envió o se certificó.' : 'No se pudo enviar la nota. Comprueba el borrador.'
    if (conflict) await refresh()
  } finally {
    sending.value = false
  }
}
</script>

<template>
  <div class="mx-auto max-w-4xl space-y-6">
    <p class="text-muted">
      Guarda tus notas en privado y envía a revisión solo las que quieras certificar. El responsable acreditado ve únicamente las enviadas.
    </p>

    <GradeReviewQueue />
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
        title="No se pudieron cargar tus notas."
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
      Cargando notas…
    </p>
    <UCard v-else-if="data && !data.activeId">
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
    <template v-else-if="data">
      <UFormField
        label="Matrícula"
        name="enrollment"
      >
        <USelectMenu
          v-model="enrollmentChoice"
          :items="enrollmentOptions"
          value-key="value"
          :disabled="saving || sending"
          class="w-full"
        />
      </UFormField>
      <UCard v-if="!examGroups.length">
        No hay exámenes definidos para este grado y período.
      </UCard>
      <UCard
        v-for="[subject, exams] in examGroups"
        :key="subject"
      >
        <template #header>
          <h2 class="font-semibold">
            {{ subject }}
          </h2>
        </template>
        <div class="divide-y divide-default">
          <div
            v-for="exam in exams"
            :key="exam.id"
            class="space-y-2 py-4"
          >
            <template v-if="submissions.get(exam.id)?.status === 'pending' || submissions.get(exam.id)?.status === 'certified'">
              <p class="font-medium">
                {{ exam.exam_label }}
              </p>
              <UBadge :color="submissions.get(exam.id)?.status === 'certified' ? 'success' : 'warning'">
                {{ submissions.get(exam.id)?.status === 'certified' ? 'Certificada' : 'En revisión' }}
              </UBadge>
              <p class="text-sm text-muted">
                Nota enviada: {{ numberFormat.format(submissions.get(exam.id)!.score) }} / {{ numberFormat.format(submissions.get(exam.id)!.max_score) }}
              </p>
            </template>
            <template v-else>
              <UAlert
                v-if="submissions.get(exam.id)?.status === 'returned'"
                color="warning"
                title="Devuelta para corregir"
                :description="submissions.get(exam.id)?.return_reason ?? undefined"
              />
              <form
                class="flex flex-wrap items-end gap-3"
                @submit.prevent="save(exam)"
              >
                <UFormField
                  :label="exam.exam_label"
                  :name="'score-' + exam.id"
                  :help="savedLabel(exam.id) + ' · Máximo: ' + numberFormat.format(exam.max_score)"
                  class="min-w-40 flex-1"
                >
                  <UInput
                    :model-value="values[fieldKey(exam.id)] ?? (savedScores.get(exam.id)?.toString() ?? '')"
                    inputmode="decimal"
                    :disabled="saving || sending"
                    @update:model-value="values[fieldKey(exam.id)] = String($event)"
                  />
                </UFormField>
                <UButton
                  type="submit"
                  :disabled="saving || sending || !values[fieldKey(exam.id)]?.trim()"
                >
                  Guardar borrador
                </UButton>
                <UButton
                  v-if="savedScores.has(exam.id)"
                  type="button"
                  variant="outline"
                  :disabled="saving || sending || values[fieldKey(exam.id)] !== undefined"
                  @click="submitGrade(exam)"
                >
                  {{ submissions.get(exam.id)?.status === 'returned' ? 'Reenviar a revisión' : 'Enviar a revisión' }}
                </UButton>
              </form>
            </template>
          </div>
        </div>
      </UCard>
      <p
        v-if="data.moreExams"
        class="text-sm text-muted"
      >
        Se muestran los primeros 100 exámenes del período.
      </p>
    </template>
  </div>
</template>
