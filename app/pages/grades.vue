<script setup lang="ts">
import GradeReviewQueue from '~/features/reviewer-workspace/views/GradeReviewQueue.vue'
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
const toast = useToast()

watch(error, (cause) => {
  if (cause) toast.add({ title: 'No se pudieron cargar tus notas.', color: 'error' })
})
const numberFormat = new Intl.NumberFormat('es', { maximumFractionDigits: 2 })

const enrollmentOptions = computed(() => (data.value?.enrollments ?? []).map(item => ({
  value: item.id,
  label: [item.classroom.school_name, item.classroom.grade_label, item.classroom.classroom_label, item.period_key, ...(item.status === 'transferred' ? ['Historial'] : [])].join(' · ')
})))
const enrollmentChoice = computed({
  get: () => enrollment.value ?? data.value?.activeId ?? undefined,
  set: (value: string | undefined) => {
    enrollment.value = value
  }
})
const submissions = computed(() => new Map((data.value?.submissions ?? []).map(item => [item.exam_id, item])))
const savedScores = computed(() => new Map((data.value?.drafts ?? []).map(item => [item.exam_id, item.score])))
const selectedSubject = ref<string>()
const filter = ref<'all' | 'todo' | 'pending' | 'certified'>('all')
const filters = [
  { label: 'Todas las evaluaciones', value: 'all' },
  { label: 'Por hacer', value: 'todo' },
  { label: 'En revisión', value: 'pending' },
  { label: 'Certificadas', value: 'certified' }
]

function examState(examId: string) {
  return submissions.value.get(examId)?.status ?? (savedScores.value.has(examId) ? 'draft' : 'missing')
}

const examGroups = computed(() => Object.entries(Object.groupBy(data.value?.exams ?? [], exam => exam.shared_subjects?.length ? 'Seminarios conjuntos' : exam.subject_label))
  .map(([subject, exams = []]) => ({
    subject,
    exams,
    certified: exams.filter(exam => examState(exam.id) === 'certified').length,
    pending: exams.filter(exam => examState(exam.id) === 'pending').length
  })))
const summary = computed(() => examGroups.value.reduce((totals, group) => ({
  total: totals.total + group.exams.length,
  certified: totals.certified + group.certified,
  pending: totals.pending + group.pending
}), { total: 0, certified: 0, pending: 0 }))
const todoCount = computed(() => summary.value.total - summary.value.certified - summary.value.pending)
const activeGroup = computed(() => examGroups.value.find(group => group.subject === selectedSubject.value)
  ?? examGroups.value.find(group => group.certified + group.pending < group.exams.length)
  ?? examGroups.value[0])
const subjectChoice = computed({
  get: () => activeGroup.value?.subject,
  set: (subject: string | undefined) => { selectedSubject.value = subject }
})
const visibleExams = computed(() => (activeGroup.value?.exams ?? []).filter((exam) => {
  const state = examState(exam.id)
  return filter.value === 'all'
    || (filter.value === 'todo' ? state !== 'pending' && state !== 'certified' : state === filter.value)
}))
watch(() => data.value?.activeId, (id) => {
  if (!id) return
  selectedSubject.value = undefined
  filter.value = 'all'
})
function fieldKey(examId: string) {
  return (data.value?.activeId ?? '') + ':' + examId
}
function savedLabel(examId: string) {
  const score = savedScores.value.get(examId)
  return score === undefined ? 'Sin registrar' : 'Borrador: ' + numberFormat.format(score)
}
async function save(exam: GradeExam) {
  if (saving.value || !data.value?.activeId || data.value.historical) return
  const key = fieldKey(exam.id)
  const score = (values[key] ?? '').trim().replace(',', '.')
  if (!/^[0-9]{1,6}(?:[.][0-9]{1,2})?$/.test(score) || Number(score) > exam.max_score) {
    toast.add({ title: 'Escribe una nota entre 0 y ' + numberFormat.format(exam.max_score) + ', con hasta dos decimales.', color: 'error' })
    return
  }
  saving.value = true
  try {
    await $fetch('/api/grades', { method: 'POST', body: { enrollmentId: data.value.activeId, examId: exam.id, score } })
    values[key] = undefined
    toast.add({ title: 'Borrador guardado: ' + exam.subject_label + ' · ' + exam.exam_label + '.', color: 'success' })
    await refresh()
  } catch {
    toast.add({ title: 'No se pudo guardar la nota. Comprueba que la matrícula y el examen sigan disponibles.', color: 'error' })
  } finally {
    saving.value = false
  }
}

async function submitGrade(exam: GradeExam) {
  if (sending.value || saving.value || !data.value?.activeId || data.value.historical || !savedScores.value.has(exam.id)) return
  const current = submissions.value.get(exam.id)
  if (current && current.status !== 'returned') return
  sending.value = true
  try {
    await $fetch('/api/grades/submissions', { method: 'POST', body: { enrollmentId: data.value.activeId, examId: exam.id } })
    toast.add({ title: 'Nota enviada a revisión.', color: 'success' })
    await refresh()
  } catch (cause) {
    const conflict = (cause as { statusCode?: number }).statusCode === 409
    toast.add({ title: conflict ? 'Esa nota ya se envió o se certificó.' : 'No se pudo enviar la nota. Comprueba el borrador.', color: 'error' })
    if (conflict) await refresh()
  } finally {
    sending.value = false
  }
}
</script>

<template>
  <div :class="data?.isReviewer ? 'w-full min-w-0' : 'mx-auto max-w-6xl space-y-5'">
    <GradeReviewQueue v-if="data?.isReviewer" />
    <template v-else>
      <p
        v-if="data"
        class="text-muted"
      >
        {{ data.isReviewer ? 'Certifica o devuelve las notas enviadas por alumnos de tus aulas.' : 'Guarda tus notas en privado y envía a revisión solo las que quieras certificar. El responsable acreditado ve únicamente las enviadas.' }}
      </p>

      <div
        v-if="error"
        class="space-y-2"
      >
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
      <UCard v-else-if="data && !data.isReviewer && !data.activeId">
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
      <template v-else-if="data && !data.isReviewer">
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
        <UAlert
          v-if="data.historical"
          color="info"
          title="Historial del aula anterior"
          description="Estas notas conservan su certificación original. Solo se pueden consultar aquí. Si el examen es el mismo, también cuenta en tu matrícula nueva."
        />
        <UCard v-if="!examGroups.length">
          {{ data.historical ? 'Esta matrícula no tiene notas certificadas para mostrar.' : 'No hay exámenes definidos para este grado y período.' }}
        </UCard>
        <section
          v-else
          aria-label="Evaluaciones de la matrícula"
          class="space-y-5"
        >
          <dl
            v-if="!data.historical"
            class="grid grid-cols-3 divide-x divide-default rounded-lg border border-default bg-elevated/40"
          >
            <div class="px-3 py-3 sm:px-5">
              <dt class="text-xs text-muted sm:text-sm">
                Certificadas
              </dt>
              <dd class="mt-1 text-lg font-semibold tabular-nums sm:text-xl">
                {{ summary.certified }} <span class="text-sm font-normal text-muted">/ {{ summary.total }}</span>
              </dd>
            </div>
            <div class="px-3 py-3 sm:px-5">
              <dt class="text-xs text-muted sm:text-sm">
                En revisión
              </dt>
              <dd class="mt-1 text-lg font-semibold tabular-nums sm:text-xl">
                {{ summary.pending }}
              </dd>
            </div>
            <div class="px-3 py-3 sm:px-5">
              <dt class="text-xs text-muted sm:text-sm">
                Por hacer
              </dt>
              <dd class="mt-1 text-lg font-semibold tabular-nums sm:text-xl">
                {{ todoCount }}
              </dd>
            </div>
          </dl>

          <div class="grid min-w-0 items-start gap-4 lg:grid-cols-[16rem_minmax(0,1fr)]">
            <UCard
              class="hidden lg:block"
              :ui="{ body: 'p-2 sm:p-2', header: 'px-4 py-3 sm:px-4' }"
            >
              <template #header>
                <h2 class="text-sm font-semibold">
                  Asignaturas
                </h2>
              </template>
              <ul aria-label="Asignaturas">
                <li
                  v-for="group in examGroups"
                  :key="group.subject"
                >
                  <button
                    type="button"
                    :aria-pressed="subjectChoice === group.subject"
                    class="flex w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-elevated focus-visible:outline-2 focus-visible:outline-primary"
                    :class="subjectChoice === group.subject ? 'bg-elevated font-semibold text-highlighted' : 'text-muted'"
                    @click="subjectChoice = group.subject"
                  >
                    <span>{{ group.subject }}</span>
                    <span
                      class="flex shrink-0 items-center gap-1.5 text-xs tabular-nums"
                      :class="group.certified === group.exams.length ? 'text-success' : 'text-muted'"
                    >
                      <UIcon
                        v-if="group.certified === group.exams.length"
                        name="i-lucide-check"
                        aria-hidden="true"
                      />
                      <span :aria-label="group.certified + ' de ' + group.exams.length + ' certificadas'">{{ group.certified }}/{{ group.exams.length }}</span>
                    </span>
                  </button>
                </li>
              </ul>
            </UCard>
            <div class="min-w-0 space-y-3">
              <UFormField
                label="Asignatura"
                name="grades-subject"
                class="lg:hidden"
              >
                <USelectMenu
                  v-model="subjectChoice"
                  :items="examGroups.map(group => ({ label: group.subject + ' (' + group.certified + '/' + group.exams.length + ')', value: group.subject }))"
                  value-key="value"
                  class="w-full"
                />
              </UFormField>
              <UCard :ui="{ body: 'p-0 sm:p-0' }">
                <template #header>
                  <div class="flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <h2 class="text-lg font-semibold">
                        {{ activeGroup?.subject }}
                      </h2>
                      <p class="text-sm text-muted">
                        {{ activeGroup?.certified }} de {{ activeGroup?.exams.length }} certificadas
                      </p>
                    </div>
                    <UFormField
                      v-if="!data.historical"
                      label="Mostrar"
                      name="grades-filter"
                    >
                      <USelect
                        v-model="filter"
                        :items="filters"
                        value-key="value"
                        class="min-w-44"
                      />
                    </UFormField>
                  </div>
                </template>
                <p
                  v-if="!visibleExams.length"
                  class="px-4 py-6 text-sm text-muted"
                  role="status"
                >
                  No hay evaluaciones de esta asignatura con ese estado.
                </p>
                <ul
                  v-else
                  class="divide-y divide-default"
                >
                  <li
                    v-for="exam in visibleExams"
                    :key="exam.id"
                    class="px-4 py-3 sm:px-6"
                  >
                    <div
                      v-if="examState(exam.id) === 'pending' || examState(exam.id) === 'certified'"
                      class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2"
                    >
                      <div>
                        <p class="text-sm font-medium">
                          {{ exam.exam_label }}
                        </p>
                        <p
                          v-if="exam.shared_subjects?.length"
                          class="text-sm text-muted"
                        >
                          Nota común para {{ exam.shared_subjects.join(' · ') }}
                        </p>
                      </div>
                      <div class="flex items-center gap-3">
                        <span class="whitespace-nowrap text-sm font-semibold tabular-nums">
                          {{ numberFormat.format(submissions.get(exam.id)!.score) }} / {{ numberFormat.format(submissions.get(exam.id)!.max_score) }}
                        </span>
                        <UBadge
                          :color="examState(exam.id) === 'certified' ? 'success' : 'warning'"
                          variant="subtle"
                        >
                          {{ examState(exam.id) === 'certified' ? (submissions.get(exam.id)?.recognized_from_transfer ? 'Reconocida por traslado' : 'Certificada') : 'En revisión' }}
                        </UBadge>
                      </div>
                    </div>
                    <div
                      v-else-if="!data.historical"
                      class="space-y-2"
                    >
                      <UAlert
                        v-if="examState(exam.id) === 'returned'"
                        color="warning"
                        title="Devuelta para corregir"
                        :description="submissions.get(exam.id)?.return_reason ?? undefined"
                      />
                      <form
                        class="flex flex-wrap items-end gap-2"
                        @submit.prevent="save(exam)"
                      >
                        <UFormField
                          :label="exam.exam_label"
                          :name="'score-' + exam.id"
                          :hint="'Máximo: ' + numberFormat.format(exam.max_score)"
                          class="w-full sm:max-w-xs sm:min-w-44 sm:flex-1"
                        >
                          <UInput
                            :model-value="values[fieldKey(exam.id)] ?? (savedScores.get(exam.id)?.toString() ?? '')"
                            inputmode="decimal"
                            :placeholder="savedLabel(exam.id)"
                            :disabled="saving || sending"
                            class="w-full"
                            @update:model-value="values[fieldKey(exam.id)] = String($event)"
                          />
                        </UFormField>
                        <UButton
                          type="submit"
                          size="sm"
                          :disabled="saving || sending || !values[fieldKey(exam.id)]?.trim()"
                        >
                          Guardar borrador
                        </UButton>
                        <UButton
                          v-if="savedScores.has(exam.id)"
                          type="button"
                          variant="outline"
                          size="sm"
                          :disabled="saving || sending || values[fieldKey(exam.id)] !== undefined"
                          @click="submitGrade(exam)"
                        >
                          {{ examState(exam.id) === 'returned' ? 'Reenviar a revisión' : 'Enviar a revisión' }}
                        </UButton>
                      </form>
                    </div>
                  </li>
                </ul>
              </UCard>
            </div>
          </div>
        </section>
        <p
          v-if="data.moreExams"
          class="text-sm text-muted"
        >
          Se muestran los primeros 100 exámenes del período.
        </p>
      </template>
    </template>
  </div>
</template>
