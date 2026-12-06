<script setup lang="ts">
import { catalogKeySchema, catalogMonthPattern, catalogPlanSchema } from '~~/shared/types/catalog'
import type { CatalogPlan, CatalogRecord } from '~~/shared/types/catalog'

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
const pending = ref(false)
const feedback = ref('')
const success = ref('')
const confirming = ref(false)
const lastSaved = ref('')
const fingerprint = computed(() => JSON.stringify(form.value))
const dirty = computed(() => lastSaved.value !== fingerprint.value)
const count = computed(() => form.value.subjects.reduce((sum, item) =>
  sum + item.partials + Number(item.final) + item.systematics.reduce((a, b) => a + b, 0), 0))
const incomplete = computed(() => {
  const items: string[] = []
  if (!form.value.months.length) items.push('Añade al menos un mes académico.')
  if (!form.value.subjects.length) items.push('Añade al menos una asignatura.')
  for (const row of form.value.subjects) {
    form.value.months.forEach((label, i) => {
      if ((row.systematics[i] ?? 0) < 2) items.push(row.label + ', ' + label + ': mínimo dos sistemáticas.')
    })
    if (!row.partials) items.push(row.label + ': hace falta al menos un control parcial.')
    if (!row.final) items.push(row.label + ': falta la prueba final.')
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
        subjects: record.plan.subjects.map(row => ({ ...row, systematics: [...row.systematics] }))
      })
    : { months: [], subjects: [] }
  lastSaved.value = record ? JSON.stringify(form.value) : ''
  month.value = ''
  subject.value = ''
  feedback.value = ''
  success.value = ''
  confirming.value = false
}

function addMonth() {
  feedback.value = ''
  if (!catalogMonthPattern.test(month.value)) {
    feedback.value = 'Escribe el mes como AAAA-MM (por ejemplo, 2027-02).'
    return
  }
  if (form.value.months.includes(month.value)) {
    feedback.value = 'Ese mes ya está en el plan.'
    return
  }
  form.value.months.push(month.value)
  for (const row of form.value.subjects) row.systematics.push(0)
  month.value = ''
}

function addSubject() {
  feedback.value = ''
  const name = subject.value.trim()
  if (!name) return
  if (form.value.subjects.some(row => row.label.toLowerCase() === name.toLowerCase())) {
    feedback.value = 'Esa asignatura ya está en el plan.'
    return
  }
  form.value.subjects.push({ label: name, systematics: form.value.months.map(() => 0), partials: 0, final: false })
  subject.value = ''
}

function removeMonth(index: number) {
  form.value.months.splice(index, 1)
  for (const row of form.value.subjects) row.systematics.splice(index, 1)
}

async function submit(action: 'save' | 'activate') {
  if (pending.value || activated.value) return
  if (action === 'activate' && (!revision.value || dirty.value || incomplete.value.length)) return
  confirming.value = false
  success.value = ''
  feedback.value = ''
  const key = catalogKeySchema.safeParse({ grade: grade.value, period: period.value, revision: revision.value })
  const plan = catalogPlanSchema.safeParse(form.value)
  if (!key.success) {
    feedback.value = 'Indica el grado y un código de hasta 40 caracteres en minúscula, sin espacios.'
    return
  }
  if (!plan.success) {
    feedback.value = 'Revisa los meses, las asignaturas y las cantidades antes de guardar.'
    return
  }
  pending.value = true
  try {
    const { record } = await $fetch('/api/catalog', {
      method: 'POST',
      body: action === 'save' ? { ...key.data, action, plan: plan.data } : { ...key.data, action }
    })
    selectPlan(record)
    success.value = action === 'save' ? 'Borrador guardado.' : 'Plan activado. No se publicó ningún ranking.'
    await refresh()
  } catch (e) {
    const failure = e as { statusCode?: number, data?: { data?: { reason?: string } } }
    feedback.value = failure.statusCode === 409
      ? failure.data?.data?.reason === 'revision'
        ? 'Otra sesión cambió el borrador. Recarga la lista y vuelve a abrirlo antes de editar.'
        : 'Ese grado y período ya tienen un catálogo o aulas. Usa un período nuevo.'
      : failure.statusCode === 422
        ? 'Aún faltan evaluaciones para activar este plan.'
        : failure.statusCode === 403
          ? 'Tu cuenta ya no tiene permiso para administrar planes.'
          : 'No se pudo completar la operación. Intenta de nuevo.'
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
              <div class="flex flex-wrap items-end gap-3">
                <UFormField
                  v-for="(label, i) in form.months"
                  :key="label"
                  :label="'Sistemáticas ' + label"
                >
                  <USelect
                    v-model="row.systematics[i]"
                    :items="[0, 1, 2, 3, 4, 5, 6, 7, 8]"
                    :aria-label="row.label + ': sistemáticas ' + label"
                    class="min-w-28"
                  />
                </UFormField>
                <UFormField label="Controles parciales">
                  <USelect
                    v-model="row.partials"
                    :items="[0, 1, 2]"
                    :aria-label="row.label + ': controles parciales'"
                    class="min-w-28"
                  />
                </UFormField>
                <UCheckbox
                  v-model="row.final"
                  label="Prueba final"
                  :aria-label="row.label + ': prueba final'"
                />
                <UButton
                  v-if="!activated"
                  color="neutral"
                  variant="ghost"
                  :aria-label="'Quitar ' + row.label"
                  @click="form.subjects.splice(index, 1)"
                >
                  Quitar
                </UButton>
              </div>
            </fieldset>
          </div>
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
              v-if="incomplete.length"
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
            <UAlert
              v-if="feedback"
              color="error"
              :title="feedback"
              role="alert"
            />
            <UAlert
              v-if="success"
              color="success"
              :title="success"
              role="status"
            />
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
