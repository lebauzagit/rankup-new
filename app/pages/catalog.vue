<script setup lang="ts">
import { catalogKeySchema, catalogMonthPattern, catalogPlanSchema, fixedAssessmentFormat, suggestedAssessmentFormats } from '~~/shared/types/catalog'
import type { AssessmentFormat, CatalogPlan, CatalogRecord } from '~~/shared/types/catalog'

definePageMeta({ layout: 'dashboard', middleware: 'auth' })
useSeoMeta({ title: 'Planes académicos' })

const { data, error, status, refresh } = await useFetch('/api/catalog')
const plans = computed(() => data.value?.plans ?? [])
const forbidden = computed(() => error.value?.statusCode === 403)
const grade = ref('')
const period = ref('')
const revision = ref(0)
const activated = ref(false)
const form = ref<CatalogPlan>({ months: [], subjects: [] })
const month = ref('')
const subject = ref('')
const seminarName = ref('')
const seminarSubjects = ref<string[]>([])
const toast = useToast()
const pending = ref(false)
const confirming = ref(false)
const groupFor = (name: string) => form.value.finalSeminars?.find(group => group.subjects.includes(name))
const seminarOptions = computed(() => form.value.subjects.filter(row => !fixedAssessmentFormat(row.label) && !groupFor(row.label)).map(row => row.label))
const lastSaved = ref('')
const fingerprint = computed(() => JSON.stringify(form.value))
const dirty = computed(() => lastSaved.value !== fingerprint.value)
const count = computed(() => form.value.subjects.reduce((sum, item) =>
  sum + item.partials + Number(item.final) + item.systematics.reduce((a, b) => a + b, 0), 0)
- (form.value.finalSeminars ?? []).reduce((sum, group) => sum + group.subjects.length - 1, 0))
const formatItems = (closing: boolean): { label: string, value: AssessmentFormat }[] => [
  { label: closing ? 'Prueba final' : 'Control parcial', value: 'exam' },
  { label: 'Seminario integrador', value: 'seminar' },
  { label: 'Evaluación por boletas', value: 'tickets' },
  { label: 'Discusión de trabajo', value: 'project' },
  { label: 'Actividad y rendimiento', value: 'activity' }
]
const requiredPartials = computed(() => Math.max(1, Math.ceil(form.value.months.length / 6)))
const monthlyComplete = (row: CatalogPlan['subjects'][number]) =>
  form.value.months.every((_, i) => row.systematics[i] === 1)
const displayedFormat = (row: CatalogPlan['subjects'][number], closing: boolean): AssessmentFormat =>
  (closing ? row.finalFormat : row.partialFormat)
  ?? (activated.value ? 'exam' : fixedAssessmentFormat(row.label) ?? 'exam')
const formatLabel = (row: CatalogPlan['subjects'][number], closing: boolean) =>
  formatItems(closing).find(item => item.value === displayedFormat(row, closing))?.label

const incomplete = computed(() => {
  const items: string[] = []
  if (!form.value.months.length) items.push('Añade al menos un mes académico.')
  if (!form.value.subjects.length) items.push('Añade al menos una asignatura.')
  for (const row of form.value.subjects) {
    form.value.months.forEach((label, i) => {
      if ((row.systematics[i] ?? 0) !== 1) items.push(row.label + ', ' + label + ': debe haber exactamente una sistemática.')
    })
    if (row.partials !== requiredPartials.value) items.push(row.label + ': configura ' + requiredPartials.value + (requiredPartials.value === 1 ? ' evaluación parcial.' : ' evaluaciones parciales.'))
    if (!row.final) items.push(row.label + ': falta la evaluación de cierre.')
  }
  return items
})

function selectPlan(record?: CatalogRecord) {
  grade.value = record?.grade_label ?? ''
  period.value = record?.period_key ?? ''
  revision.value = record?.revision ?? 0
  activated.value = Boolean(record?.activated_at)
  form.value = record
    ? structuredClone({
        months: [...record.plan.months],
        subjects: record.plan.subjects.map(row => ({ ...row, systematics: [...row.systematics] })),
        ...(record.plan.finalSeminars ? { finalSeminars: record.plan.finalSeminars.map(group => ({ ...group, subjects: [...group.subjects] })) } : {})
      })
    : { months: [], subjects: [] }
  lastSaved.value = record ? JSON.stringify(form.value) : ''
  month.value = ''
  subject.value = ''
  confirming.value = false
  seminarName.value = ''
  seminarSubjects.value = []
}

function addMonth() {
  if (!catalogMonthPattern.test(month.value)) {
    toast.add({ title: 'Escribe el mes como AAAA-MM (por ejemplo, 2027-02).', color: 'error' })
    return
  }
  if (form.value.months.includes(month.value)) {
    toast.add({ title: 'Ese mes ya está en el plan.', color: 'error' })
    return
  }
  const previousPartials = requiredPartials.value
  form.value.months.push(month.value)
  for (const row of form.value.subjects) {
    row.systematics.push(1)
    if (row.partials === previousPartials) row.partials = requiredPartials.value
  }
  month.value = ''
}

function addSubject() {
  const name = subject.value.trim()
  if (!name) return
  if (form.value.subjects.some(row => row.label.toLowerCase() === name.toLowerCase())) {
    toast.add({ title: 'Esa asignatura ya está en el plan.', color: 'error' })
    return
  }
  form.value.subjects.push({ label: name, systematics: form.value.months.map(() => 1), partials: requiredPartials.value, final: true, ...suggestedAssessmentFormats(name) })
  subject.value = ''
}

function addSeminar() {
  const label = seminarName.value.trim()
  const names = seminarSubjects.value
  if (!label || names.length < 2 || names.some(name => !seminarOptions.value.includes(name))) return
  const groups = form.value.finalSeminars ?? []
  if (groups.length >= 10 || groups.some(group => group.label.toLowerCase() === label.toLowerCase())) {
    toast.add({ title: 'Usa un nombre de seminario único. Se admiten hasta diez grupos.', color: 'error' })
    return
  }
  for (const row of form.value.subjects) {
    if (names.includes(row.label)) {
      row.final = true
      row.finalFormat = 'seminar'
    }
  }
  form.value.finalSeminars = [...groups, { label, subjects: [...names] }]
  seminarName.value = ''
  seminarSubjects.value = []
}

function removeSeminar(index: number) {
  form.value.finalSeminars?.splice(index, 1)
}

function removeMonth(index: number) {
  const previousPartials = requiredPartials.value
  form.value.months.splice(index, 1)
  for (const row of form.value.subjects) {
    row.systematics.splice(index, 1)
    if (row.partials === previousPartials) row.partials = requiredPartials.value
  }
}

function removeSubject(index: number) {
  const row = form.value.subjects[index]
  if (!row || groupFor(row.label)) return
  seminarSubjects.value = seminarSubjects.value.filter(name => name !== row.label)
  form.value.subjects.splice(index, 1)
}

async function submit(action: 'save' | 'activate') {
  if (pending.value || activated.value) return
  if (action === 'activate' && (!revision.value || dirty.value || incomplete.value.length)) return
  confirming.value = false
  const key = catalogKeySchema.safeParse({ grade: grade.value, period: period.value, revision: revision.value })
  const plan = catalogPlanSchema.safeParse(form.value)
  if (!key.success) {
    toast.add({ title: 'Indica el grado y un código de hasta 40 caracteres en minúscula, sin espacios.', color: 'error' })
    return
  }
  if (!plan.success) {
    toast.add({ title: 'Revisa los meses, las asignaturas y las cantidades antes de guardar.', color: 'error' })
    return
  }
  pending.value = true
  try {
    const { record } = await $fetch('/api/catalog', {
      method: 'POST',
      body: action === 'save' ? { ...key.data, action, plan: plan.data } : { ...key.data, action }
    })
    selectPlan(record)
    toast.add({ title: action === 'save' ? 'Borrador guardado.' : 'Plan activado. No se publicó ningún ranking.', color: 'success' })
    await refresh()
  } catch (e) {
    const failure = e as { statusCode?: number, data?: { data?: { reason?: string } } }
    toast.add({ title: failure.statusCode === 409
      ? failure.data?.data?.reason === 'revision'
        ? 'Otra sesión cambió el borrador. Recarga la lista y vuelve a abrirlo antes de editar.'
        : 'Ese grado y período ya tienen un catálogo o aulas. Usa un período nuevo.'
      : failure.statusCode === 422
        ? 'Aún faltan evaluaciones para activar este plan.'
        : failure.statusCode === 403
          ? 'Tu cuenta ya no tiene permiso para administrar planes.'
          : 'No se pudo completar la operación. Intenta de nuevo.', color: 'error' })
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
    <header>
      <h1 class="text-2xl font-semibold">
        Planes académicos
      </h1>
      <p class="mt-2 text-muted">
        Define las evaluaciones de un grado y período nuevo. Activar el plan no abre matrículas ni publica rankings.
      </p>
    </header>
    <UAlert
      v-if="forbidden"
      color="warning"
      title="Área reservada a administradores del catálogo."
    />
    <UAlert
      v-else-if="error && !data"
      color="error"
      title="No se pudieron cargar los planes académicos."
    >
      <template #description>
        <UButton
          size="sm"
          color="neutral"
          variant="outline"
          @click="refresh()"
        >
          Reintentar
        </UButton>
      </template>
    </UAlert>
    <p
      v-else-if="!data && status === 'pending'"
      role="status"
    >
      Cargando planes…
    </p>
    <template v-else-if="data">
      <UCard>
        <template #header>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="font-semibold">
              Planes del editor
            </h2>
            <div class="flex gap-2">
              <UButton
                :disabled="pending"
                color="neutral"
                variant="outline"
                @click="refresh()"
              >
                Actualizar lista
              </UButton>
              <UButton
                :disabled="pending"
                @click="selectPlan()"
              >
                Nuevo plan
              </UButton>
            </div>
          </div>
        </template>
        <p
          v-if="!plans.length"
          class="text-muted"
        >
          Aún no hay planes creados con este editor.
        </p>
        <ul
          v-else
          class="divide-y divide-default"
        >
          <li
            v-for="item in plans"
            :key="item.grade_label + ':' + item.period_key"
            class="flex flex-wrap items-center justify-between gap-2 py-2"
          >
            <span>{{ item.grade_label }} · {{ item.period_key }}</span>
            <UButton
              :disabled="pending"
              color="neutral"
              variant="outline"
              @click="selectPlan(item)"
            >
              {{ item.activated_at ? 'Ver plan activado' : 'Abrir borrador' }}
            </UButton>
          </li>
        </ul>
      </UCard>

      <UCard>
        <template #header>
          <h2 class="font-semibold">
            {{ activated ? 'Plan activado' : 'Configurar plan' }}
          </h2>
        </template>
        <fieldset
          :disabled="activated || pending"
          class="space-y-5"
        >
          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField
              label="Grado"
              help="Usa la misma etiqueta que tendrán las aulas, por ejemplo: 9.º."
            >
              <UInput
                v-model="grade"
                :disabled="revision > 0"
                maxlength="60"
                class="w-full"
              />
            </UFormField>
            <UFormField
              label="Código de período"
              help="Por ejemplo: piloto-2027-s1. El código no se puede cambiar después de guardar."
            >
              <UInput
                v-model="period"
                :disabled="revision > 0"
                maxlength="40"
                class="w-full"
              />
            </UFormField>
          </div>

          <div class="space-y-2">
            <h3 class="font-medium">
              Meses académicos
            </h3>
            <div
              v-if="!activated"
              class="flex flex-wrap items-end gap-2"
            >
              <UFormField label="Mes (AAAA-MM)">
                <UInput
                  v-model="month"
                  placeholder="2027-02"
                  maxlength="7"
                  @keydown.enter.prevent="addMonth"
                />
              </UFormField>
              <UButton
                :disabled="form.months.length >= 12"
                @click="addMonth"
              >
                Añadir mes
              </UButton>
            </div>
            <ul class="flex flex-wrap gap-2">
              <li
                v-for="(label, index) in form.months"
                :key="label"
                class="flex items-center gap-1 rounded-md border border-default px-2"
              >
                {{ label }}
                <UButton
                  v-if="!activated"
                  icon="i-lucide-x"
                  size="xs"
                  color="neutral"
                  variant="ghost"
                  :aria-label="'Quitar mes ' + label"
                  @click="removeMonth(index)"
                />
              </li>
            </ul>
          </div>

          <div class="space-y-2">
            <h3 class="font-medium">
              Asignaturas y evaluaciones
            </h3>
            <div
              v-if="!activated"
              class="flex flex-wrap items-end gap-2"
            >
              <UFormField label="Asignatura">
                <UInput
                  v-model="subject"
                  placeholder="Matemáticas"
                  maxlength="100"
                  @keydown.enter.prevent="addSubject"
                />
              </UFormField>
              <UButton
                :disabled="form.subjects.length >= 20"
                @click="addSubject"
              >
                Añadir asignatura
              </UButton>
            </div>
            <fieldset
              v-for="(row, index) in form.subjects"
              :key="row.label"
              class="space-y-3 rounded-lg border border-default p-3"
            >
              <legend class="px-1 font-medium">
                {{ row.label }}
              </legend>
              <div class="grid gap-4 md:grid-cols-3">
                <div class="space-y-2">
                  <p class="text-sm font-medium">
                    {{ displayedFormat(row, false) === 'activity' && fixedAssessmentFormat(row.label) === 'activity' ? 'Actividad mensual' : 'Sistemática mensual' }} · 20 puntos
                  </p>
                  <template v-if="form.months.length">
                    <p
                      v-if="monthlyComplete(row)"
                      class="text-sm text-muted"
                    >
                      Una por mes ({{ form.months.length }} en total).
                    </p>
                    <details
                      v-else
                      class="text-sm"
                    >
                      <summary class="cursor-pointer">
                        {{ activated ? 'Ver evaluaciones por mes' : 'Revisar meses incompletos' }}
                      </summary>
                      <UFormField
                        v-for="(label, i) in form.months"
                        :key="label"
                        :label="label"
                        class="mt-2"
                      >
                        <USelect
                          v-model="row.systematics[i]"
                          :items="activated ? [row.systematics[i] ?? 0] : [0, 1]"
                          :aria-label="row.label + ': evaluaciones previstas para ' + label"
                          class="w-full"
                        />
                      </UFormField>
                    </details>
                  </template>
                  <p
                    v-else
                    class="text-sm text-muted"
                  >
                    Añade los meses del plan.
                  </p>
                </div>

                <div class="space-y-2">
                  <UFormField label="Evaluaciones parciales · 30 puntos">
                    <USelect
                      v-model="row.partials"
                      :items="activated ? [row.partials] : [0, requiredPartials]"
                      :aria-label="row.label + ': número de evaluaciones parciales'"
                      class="w-full"
                    />
                  </UFormField>
                  <p
                    v-if="activated || fixedAssessmentFormat(row.label)"
                    class="text-sm text-muted"
                  >
                    {{ formatLabel(row, false) }}
                  </p>
                  <USelect
                    v-else
                    :model-value="displayedFormat(row, false)"
                    :items="formatItems(false)"
                    :aria-label="row.label + ': formato parcial'"
                    class="w-full"
                    @update:model-value="row.partialFormat = $event"
                  />
                </div>

                <div class="space-y-2">
                  <div
                    v-if="groupFor(row.label)"
                    class="text-sm"
                  >
                    <p class="font-medium">
                      Cierre · 50 puntos
                    </p>
                    <p class="text-muted">
                      Nota común: {{ groupFor(row.label)?.label }}
                    </p>
                  </div>
                  <template v-else>
                    <UCheckbox
                      v-model="row.final"
                      label="Evaluación de cierre · 50 puntos"
                      :aria-label="row.label + ': evaluación de cierre'"
                    />
                    <template v-if="row.final">
                      <p
                        v-if="activated || fixedAssessmentFormat(row.label)"
                        class="text-sm text-muted"
                      >
                        {{ formatLabel(row, true) }}{{ !activated && fixedAssessmentFormat(row.label) === 'exam' ? ' obligatoria' : '' }}
                      </p>
                      <USelect
                        v-else
                        :model-value="displayedFormat(row, true)"
                        :items="formatItems(true)"
                        :aria-label="row.label + ': formato de cierre'"
                        class="w-full"
                        @update:model-value="row.finalFormat = $event"
                      />
                    </template>
                  </template>
                </div>
              </div>
              <UButton
                v-if="!activated"
                color="neutral"
                variant="ghost"
                :disabled="Boolean(groupFor(row.label))"
                :aria-label="'Quitar ' + row.label"
                @click="removeSubject(index)"
              >
                Quitar asignatura
              </UButton>
            </fieldset>
          </div>
          <section
            v-if="(form.finalSeminars?.length ?? 0) || (!activated && seminarOptions.length >= 2)"
            class="space-y-3 rounded-lg border border-default p-4"
          >
            <div>
              <h3 class="font-medium">
                Seminarios conjuntos
              </h3>
              <p class="text-sm text-muted">
                Una sola nota de cierre se aplica a todas las asignaturas elegidas.
              </p>
            </div>
            <ul
              v-if="form.finalSeminars?.length"
              class="space-y-2"
            >
              <li
                v-for="(group, i) in form.finalSeminars"
                :key="group.label"
                class="flex flex-wrap items-center justify-between gap-2"
              >
                <div>
                  <p class="text-sm font-medium">
                    {{ group.label }}
                  </p>
                  <p class="text-sm text-muted">
                    {{ group.subjects.join(' · ') }}
                  </p>
                </div>
                <UButton
                  v-if="!activated"
                  color="neutral"
                  variant="ghost"
                  @click="removeSeminar(i)"
                >
                  Quitar grupo
                </UButton>
              </li>
            </ul>
            <div
              v-if="!activated && seminarOptions.length >= 2"
              class="grid items-end gap-3 sm:grid-cols-2"
            >
              <UFormField label="Nombre del seminario">
                <UInput
                  v-model="seminarName"
                  placeholder="Por ejemplo, Ciencias"
                  maxlength="80"
                  class="w-full"
                />
              </UFormField>
              <UFormField
                label="Asignaturas"
                help="Elige al menos dos. Se muestran las asignaturas con formato de cierre flexible."
              >
                <USelectMenu
                  v-model="seminarSubjects"
                  :items="seminarOptions"
                  multiple
                  placeholder="Elegir asignaturas"
                  class="w-full"
                />
              </UFormField>
              <UButton
                class="justify-self-start"
                :disabled="!seminarName.trim() || seminarSubjects.length < 2 || (form.finalSeminars?.length ?? 0) >= 10"
                @click="addSeminar"
              >
                Añadir seminario
              </UButton>
            </div>
          </section>
        </fieldset>

        <template #footer>
          <div class="space-y-3">
            <p
              aria-live="polite"
              class="text-muted"
            >
              Evaluaciones previstas: {{ count }}.
            </p>
            <details
              v-if="!activated && incomplete.length"
              class="text-muted"
            >
              <summary>{{ incomplete.length }} requisitos pendientes para activar</summary>
              <ul class="ms-6 mt-2 list-disc">
                <li
                  v-for="item in incomplete"
                  :key="item"
                >
                  {{ item }}
                </li>
              </ul>
            </details>
            <p
              v-else-if="!activated"
              class="text-muted"
            >
              {{ dirty ? 'Guarda antes de activar.' : 'El borrador cumple los mínimos.' }}
            </p>
            <div
              v-if="!activated"
              class="flex flex-wrap gap-2"
            >
              <UButton
                :loading="pending"
                :disabled="!form.months.length || !form.subjects.length"
                @click="submit('save')"
              >
                Guardar borrador
              </UButton>
              <UButton
                :disabled="pending || !revision || dirty || incomplete.length > 0"
                color="primary"
                variant="outline"
                @click="confirming = true"
              >
                Activar plan
              </UButton>
            </div>
            <div
              v-if="confirming && !activated"
              class="space-y-2 rounded-lg border border-default p-3"
            >
              <p>Al activar se crea el catálogo de evaluaciones y este plan queda de solo lectura. No se publicará ningún ranking.</p>
              <div class="flex flex-wrap gap-2">
                <UButton
                  :disabled="pending || dirty"
                  @click="submit('activate')"
                >
                  Confirmar activación
                </UButton>
                <UButton
                  color="neutral"
                  variant="outline"
                  @click="confirming = false"
                >
                  Cancelar
                </UButton>
              </div>
            </div>
          </div>
        </template>
      </UCard>
    </template>
  </div>
</template>
