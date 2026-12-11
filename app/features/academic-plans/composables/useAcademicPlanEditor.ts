import { catalogKeySchema, catalogMonthPattern, catalogPlanSchema, fixedAssessmentFormat } from '~~/shared/types/catalog'
import type { AssessmentFormat, CatalogPlan, CatalogRecord } from '~~/shared/types/catalog'
import { academicCourseFromKey, academicCourseFromYear } from '~~/shared/utils/academic-course'
import { annualCapturePeriods, expectedSystematics } from '~~/shared/utils/capture-calendar'
import type { SubjectCatalogRecord } from '~~/shared/types/subject-catalog'
import { appendCatalogSubjects } from '../utils/subject-selection'
import { updateAcademicPlan } from '../repositories/academic-plans'

export function useAcademicPlanEditor(record?: CatalogRecord) {
  const grade = ref('')
  const period = ref('')
  const courseYear = ref('')
  const fixedCalendar = computed(() => revision.value === 0 || Boolean(academicCourseFromKey(period.value)))
  const revision = ref(0)
  const activated = ref(false)
  const form = ref<CatalogPlan>({ months: [], subjects: [] })
  const month = ref('')
  const seminarName = ref('')
  const seminarSubjects = ref<string[]>([])
  const toast = useToast()
  const pending = ref(false)
  const confirming = ref(false)
  const groupFor = (name: string) => form.value.finalSeminars?.find(group => group.subjects.includes(name))
  const seminarOptions = computed(() => form.value.subjects.filter(row => !fixedAssessmentFormat(row.label) && !groupFor(row.label)).map(row => row.label))
  const lastSaved = ref('')
  const fingerprint = computed(() => JSON.stringify({ grade: grade.value, period: period.value, courseYear: courseYear.value, plan: form.value }))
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
  const requiredPartials = computed(() => fixedCalendar.value ? 2 : Math.max(1, Math.ceil(form.value.months.length / 6)))
  const capturePeriods = computed(() => annualCapturePeriods(form.value.months))
  const expectedMonthly = computed(() => expectedSystematics(form.value.months, Boolean(form.value.captureDates)))
  const monthlyComplete = (row: CatalogPlan['subjects'][number]) =>
    form.value.months.every((_, i) => row.systematics[i] === expectedMonthly.value[i])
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
        if ((row.systematics[i] ?? 0) !== expectedMonthly.value[i]) items.push(row.label + ', ' + label + ': revisa las sistemáticas previstas en el calendario.')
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
          ...(record.plan.captureDates ? { captureDates: record.plan.captureDates.map(item => ({ ...item })) } : {}),
          subjects: record.plan.subjects.map(row => ({ ...row, systematics: [...row.systematics] })),
          ...(record.plan.finalSeminars ? { finalSeminars: record.plan.finalSeminars.map(group => ({ ...group, subjects: [...group.subjects] })) } : {})
        })
      : { months: [], subjects: [] }
    lastSaved.value = fingerprint.value
    month.value = ''
    confirming.value = false
    seminarName.value = ''
    seminarSubjects.value = []
  }

  function setCourseYear(value: string | number | null | undefined) {
    if (revision.value > 0) return
    courseYear.value = String(value ?? '')
    const course = academicCourseFromYear(courseYear.value)
    const months = course?.months ?? []
    period.value = course?.key ?? ''
    form.value.months = months
    form.value.captureDates = annualCapturePeriods(months).map(item => ({ key: item.key, date: item.captureDate }))
    for (const row of form.value.subjects) {
      if (months.length) {
        row.systematics = expectedSystematics(months, true)
      }
    }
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

  function addSubjects(candidates: SubjectCatalogRecord[]) {
    form.value.subjects.push(...appendCatalogSubjects(form.value, candidates, requiredPartials.value))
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
      toast.add({ title: 'Selecciona un grado y un curso académico válidos.', color: 'error' })
      return
    }
    if (!plan.success) {
      toast.add({ title: 'Revisa los meses, las asignaturas y las cantidades antes de guardar.', color: 'error' })
      return
    }
    pending.value = true
    try {
      const { record } = await updateAcademicPlan(action === 'save'
        ? { ...key.data, action, plan: plan.data }
        : { ...key.data, action })
      selectPlan(record)
      toast.add({ title: action === 'save' ? 'Borrador guardado.' : 'Plan activado. No se publicó ningún ranking.', color: 'success' })
      return record
    } catch (e) {
      const failure = e as { statusCode?: number, data?: { data?: { reason?: string } } }
      toast.add({ title: failure.statusCode === 409
        ? failure.data?.data?.reason === 'revision'
          ? 'Otra sesión cambió el borrador. Recarga la lista y vuelve a abrirlo antes de editar.'
          : 'Ya existe un plan, un catálogo o un aula para ese grado y período. Abre el borrador existente o elige otro período.'
        : failure.statusCode === 422
          ? 'Aún faltan evaluaciones para activar este plan.'
          : failure.statusCode === 403
            ? 'Tu cuenta ya no tiene permiso para administrar planes.'
            : 'No se pudo completar la operación. Intenta de nuevo.', color: 'error' })
    } finally {
      pending.value = false
    }
  }

  selectPlan(record)
  return {
    grade, period, courseYear, fixedCalendar, setCourseYear, revision, activated, form, month,
    seminarName, seminarSubjects, pending, confirming, groupFor,
    seminarOptions, dirty, count, formatItems, requiredPartials,
    monthlyComplete, displayedFormat, formatLabel, incomplete, capturePeriods, expectedMonthly,
    addMonth, addSubjects, addSeminar, removeSeminar, removeMonth,
    removeSubject, submit
  }
}
