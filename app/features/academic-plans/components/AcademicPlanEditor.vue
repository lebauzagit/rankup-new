<script setup lang="ts">
import type { CatalogRecord } from '~~/shared/types/catalog'
import { fixedAssessmentFormat } from '~~/shared/types/catalog'
import { academicGradeLabel, academicGradeOptions } from '~~/shared/utils/academic-grade'
import { academicPeriodLabel } from '~~/shared/utils/academic-course'
import { subjectCatalogKey, subjectModelLabels } from '~~/shared/types/subject-catalog'
import { useSubjectCatalog } from '../repositories/subject-catalog'
import { useAcademicPlanEditor } from '../composables/useAcademicPlanEditor'

const props = defineProps<{ record?: CatalogRecord, readOnly?: boolean }>()
const emit = defineEmits<{ dirty: [dirty: boolean], busy: [busy: boolean], saved: [record: CatalogRecord] }>()
const {
  grade, period, courseYear, fixedCalendar, setCourseYear, revision, activated, form, month,
  seminarName, seminarSubjects, pending, confirming, groupFor,
  seminarOptions, dirty, count, formatItems, requiredPartials,
  monthlyComplete, displayedFormat, formatLabel, incomplete, capturePeriods, expectedMonthly,
  addMonth, addSubjects, addSeminar, removeSeminar, removeMonth,
  removeSubject, submit
} = useAcademicPlanEditor(props.record)
const editable = computed(() => !props.readOnly && !activated.value)
const catalog = props.readOnly ? undefined : useSubjectCatalog()
const selection = ref<string[]>([])
const catalogPending = computed(() => Boolean(catalog?.pending.value))
const catalogError = computed(() => Boolean(catalog?.error.value))
const candidates = computed(() => {
  const used = new Set(form.value.subjects.map(subject => subjectCatalogKey(subject.label)))
  return (catalog?.data.value?.subjects ?? []).filter(subject => subject.active && !used.has(subjectCatalogKey(subject.label)))
})
const candidateItems = computed(() => candidates.value.map(subject => ({
  value: subject.id,
  label: subject.label + ' · ' + subjectModelLabels[subject.model]
})))
function addSelectedSubjects() {
  if (selection.value.length > 20 - form.value.subjects.length) return
  const ids = new Set(selection.value)
  addSubjects(candidates.value.filter(subject => ids.has(subject.id)))
  selection.value = []
}

const sections = [
  { label: 'General', icon: 'i-lucide-calendar-days', value: 'general', slot: 'general' },
  { label: 'Evaluaciones', icon: 'i-lucide-list-checks', value: 'evaluations', slot: 'evaluations' },
  { label: 'Seminarios', icon: 'i-lucide-presentation', value: 'seminars', slot: 'seminars' }
]
watch(dirty, value => emit('dirty', value), { flush: 'sync' })
watch(pending, value => emit('busy', value), { flush: 'sync' })

async function save(action: 'save' | 'activate') {
  if (!editable.value) return
  const updated = await submit(action)
  if (updated) emit('saved', updated)
}
</script>

<template>
  <div class="w-full min-w-0">
    <CustomTabs
      :items="sections"
      default-value="general"
      :ui="{ content: 'w-full min-w-0 px-4 sm:px-6' }"
      :dashboard-aligned="readOnly"
      unmount-on-hide
    >
      <template #actions>
        <UBadge
          :color="activated ? 'success' : 'neutral'"
          variant="soft"
          class="me-2 sm:me-0"
        >
          {{ activated ? 'Activado · Solo lectura' : 'Borrador' }}
        </UBadge>
        <slot name="actions" />
      </template>
      <template #general>
        <fieldset
          :disabled="!editable || pending"
          class="min-w-0 space-y-5"
        >
          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField
              label="Grado"
              help="Usa el grado oficial. No se puede cambiar después de guardar."
              required
            >
              <UInput
                v-if="revision > 0 || readOnly"
                :model-value="academicGradeLabel(grade)"
                class="w-full"
                disabled
              />
              <USelect
                v-else
                v-model="grade"
                :items="academicGradeOptions"
                placeholder="Selecciona un grado"
                class="w-full"
              />
            </UFormField>
            <UFormField
              v-if="revision === 0"
              label="Año de inicio del curso"
              help="Por ejemplo, 2027 para el curso 2027–2028."
              required
            >
              <UInput
                :model-value="courseYear"
                inputmode="numeric"
                placeholder="2027"
                maxlength="4"
                class="w-full"
                @update:model-value="setCourseYear"
              />
            </UFormField>
            <UFormField
              v-else
              :label="fixedCalendar ? 'Curso académico' : 'Código de período'"
            >
              <UInput
                :model-value="academicPeriodLabel(period)"
                class="w-full"
                disabled
              />
            </UFormField>
          </div>

          <div class="space-y-2">
            <h3 class="font-medium">
              Meses académicos
            </h3>
            <p
              v-if="fixedCalendar"
              class="text-sm text-muted"
            >
              {{ period ? 'Calendario fijo: septiembre a junio.' : 'Indica el año de inicio para cargar los diez meses del curso.' }}
            </p>
            <div
              v-else-if="editable"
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
                  v-if="editable && !fixedCalendar"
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
        </fieldset>
      </template>
      <template #evaluations>
        <fieldset
          v-if="form.captureDates"
          :disabled="!editable || pending"
          class="mb-6 space-y-4"
        >
          <legend class="mb-2 font-medium">
            Calendario de captura
          </legend>
          <p class="text-sm text-muted">
            Diez formularios por alumno, con todas las asignaturas. Ajusta las fechas sugeridas antes de activar el plan; no bloquean la captura.
          </p>
          <UFormField
            v-for="entry in form.captureDates"
            :key="entry.key"
            :label="capturePeriods.find(item => item.key === entry.key)?.label"
            :description="'Período evaluado: ' + capturePeriods.find(item => item.key === entry.key)?.coverageStart + ' — ' + capturePeriods.find(item => item.key === entry.key)?.coverageEnd"
          >
            <UInput
              v-model="entry.date"
              type="date"
              class="w-full sm:w-auto"
            />
          </UFormField>
        </fieldset>
        <fieldset
          :disabled="!editable || pending"
          class="min-w-0 space-y-5"
        >
          <div class="space-y-2">
            <h3 class="font-medium">
              Asignaturas y evaluaciones
            </h3>
            <div
              v-if="editable"
              class="space-y-2 rounded-lg border border-default p-3"
            >
              <div
                v-if="catalogError"
                class="flex flex-wrap items-center gap-2 text-sm"
              >
                <span>No se pudo cargar el catálogo de asignaturas.</span>
                <UButton
                  color="neutral"
                  variant="outline"
                  size="sm"
                  label="Reintentar"
                  @click="catalog?.refresh()"
                />
              </div>
              <template v-else>
                <div class="flex flex-wrap items-end gap-2">
                  <UFormField
                    label="Asignaturas candidatas"
                    class="min-w-0 flex-1"
                    help="Selecciona una o varias. Sus formatos sugeridos se copian al borrador."
                  >
                    <USelectMenu
                      v-model="selection"
                      :items="candidateItems"
                      value-key="value"
                      class="w-full"
                      multiple
                      placeholder="Busca en el catálogo"
                      :loading="catalogPending"
                      :disabled="catalogPending || !candidateItems.length || form.subjects.length >= 20"
                    />
                  </UFormField>
                  <UButton
                    icon="i-lucide-plus"
                    label="Añadir al plan"
                    :disabled="!selection.length || selection.length > 20 - form.subjects.length"
                    @click="addSelectedSubjects"
                  />
                </div>
                <p
                  v-if="!catalogPending && !candidateItems.length"
                  class="text-sm text-muted"
                >
                  No quedan asignaturas disponibles para añadir.
                </p>
                <p
                  v-if="selection.length > 20 - form.subjects.length"
                  class="text-sm text-error"
                >
                  El plan admite hasta 20 asignaturas.
                </p>
              </template>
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
                      {{ form.captureDates ? 'Una en cada mes sin parcial ni cierre' : 'Una por mes' }} ({{ row.systematics.reduce((sum, count) => sum + count, 0) }} en total).
                    </p>
                    <details
                      v-else
                      class="text-sm"
                    >
                      <summary class="cursor-pointer">
                        {{ !editable ? 'Ver evaluaciones por mes' : 'Revisar meses incompletos' }}
                      </summary>
                      <UFormField
                        v-for="(label, i) in form.months"
                        :key="label"
                        :label="label"
                        class="mt-2"
                      >
                        <USelect
                          v-model="row.systematics[i]"
                          :items="!editable ? [row.systematics[i] ?? 0] : form.captureDates ? [expectedMonthly[i] ?? 0] : [0, 1]"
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
                      :items="!editable ? [row.partials] : [0, requiredPartials]"
                      :aria-label="row.label + ': número de evaluaciones parciales'"
                      class="w-full"
                    />
                  </UFormField>
                  <p
                    v-if="!editable || fixedAssessmentFormat(row.label)"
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
                        v-if="!editable || fixedAssessmentFormat(row.label)"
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
                v-if="editable"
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
          <p
            v-if="!form.subjects.length"
            class="text-sm text-muted"
          >
            Añade una asignatura para configurar sus evaluaciones.
          </p>
        </fieldset>
      </template>
      <template #seminars>
        <fieldset
          :disabled="!editable || pending"
          class="min-w-0 space-y-5"
        >
          <section
            v-if="(form.finalSeminars?.length ?? 0) || (editable && seminarOptions.length >= 2)"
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
                  v-if="editable"
                  color="neutral"
                  variant="ghost"
                  @click="removeSeminar(i)"
                >
                  Quitar grupo
                </UButton>
              </li>
            </ul>
            <div
              v-if="editable && seminarOptions.length >= 2"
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
          <p
            v-else
            class="text-sm text-muted"
          >
            {{ !editable ? 'Este plan no tiene seminarios conjuntos.' : 'Añade al menos dos asignaturas de cierre flexible en Evaluaciones para crear un seminario conjunto.' }}
          </p>
        </fieldset>
      </template>
    </CustomTabs>
    <div class="mx-4 my-5 rounded-lg border border-default p-4 sm:mx-6">
      <div class="space-y-3">
        <p
          aria-live="polite"
          class="text-muted"
        >
          Evaluaciones previstas: {{ count }}.
        </p>
        <details
          v-if="editable && incomplete.length"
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
          v-else-if="editable"
          class="text-muted"
        >
          {{ dirty ? 'Guarda antes de activar.' : 'El borrador cumple los mínimos.' }}
        </p>
        <div
          v-if="editable"
          class="flex flex-wrap gap-2"
        >
          <UButton
            :loading="pending"
            :disabled="!grade || !period || !form.months.length || !form.subjects.length"
            @click="save('save')"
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
          v-if="confirming && editable"
          class="space-y-2 rounded-lg border border-default p-3"
        >
          <p>Al activar se crea el catálogo de evaluaciones y este plan queda de solo lectura. No se publicará ningún ranking.</p>
          <div class="flex flex-wrap gap-2">
            <UButton
              :disabled="pending || dirty"
              @click="save('activate')"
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
    </div>
  </div>
</template>
