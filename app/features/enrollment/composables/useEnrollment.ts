import type { EnrollmentClassroom } from '~~/shared/types/enrollment'
import type { EnrollmentAction, EnrollmentDecision } from '../repositories/enrollment'
import { saveEnrollmentAction, useEnrollmentData } from '../repositories/enrollment'

export function useEnrollment() {
  const { data, error, status, refresh } = useEnrollmentData()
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
  const choice = ref<EnrollmentDecision>()
  const modalOpen = ref(false)
  const resolvedIds = ref(new Set<string>())
  const reviewQueue = computed(() => (data.value?.queue ?? []).filter(row => !resolvedIds.value.has(row.id)))
  const selectedReview = computed(() => data.value?.queue.find(row => row.id === choice.value?.enrollmentId))

  const school = ref<string>()
  const grade = ref<string>()
  const openClassrooms = computed(() => data.value?.classrooms ?? [])
  const schoolKey = (item: EnrollmentClassroom) => item.school_id ?? 'legacy:' + item.school_name
  const schools = computed(() => Array.from(new Map(openClassrooms.value.map(item => [
    schoolKey(item),
    { value: schoolKey(item), label: [item.school_name, item.school_location].filter(Boolean).join(' · ') }
  ])).values()))
  const schoolClassrooms = computed(() => openClassrooms.value.filter(item => schoolKey(item) === school.value))
  const grades = computed(() => Array.from(new Set(schoolClassrooms.value.map(item => item.grade_label))))
  const classroomOptions = computed(() => schoolClassrooms.value.filter(item => item.grade_label === grade.value).map(item => ({
    value: item.id,
    label: [item.classroom_label, yearOrPeriod(item.period_key)].join(' · ')
  })))
  const selectedClassroom = computed(() => schoolClassrooms.value.find(item => item.id === selected.value && item.grade_label === grade.value))
  const activeLink = computed(() => {
    const target = selectedClassroom.value
    if (!target) return undefined
    return data.value?.own.find(item => item.status === 'approved' && sameScope(item.period_key, target.period_key))
  })
  const pendingLink = computed(() => {
    const target = selectedClassroom.value
    if (!target) return undefined
    return data.value?.own.find(item => item.status === 'pending' && sameScope(item.period_key, target.period_key))
  })

  const latestPendingRequest = computed(() => data.value?.own.find(item => item.status === 'pending'))
  const canOpenRequest = computed(() => {
    if (!latestPendingRequest.value) return true
    const own = data.value?.own ?? []
    return openClassrooms.value.some(classroom =>
      !own.some(item => item.status === 'pending' && sameScope(item.period_key, classroom.period_key))
    )
  })

  function yearOrPeriod(period: string) {
    const year = data.value?.annualPeriods[period]
    return year ? `Curso ${year}–${year + 1}` : `Período: ${period}`
  }

  function sameScope(a: string, b: string) {
    const year = data.value?.annualPeriods[a]
    return year ? year === data.value?.annualPeriods[b] : a === b
  }

  watch(school, () => {
    grade.value = undefined
    selected.value = undefined
  })
  watch(grade, () => {
    selected.value = undefined
  })

  function review(enrollmentId: string, decision: 'approved' | 'rejected') {
    const transfer = reviewQueue.value.find(row => row.id === enrollmentId)?.is_transfer
    choice.value = { action: 'decide', enrollmentId, decision, confirmTransfer: transfer && decision === 'approved' }
    modalOpen.value = true
  }

  async function submit(body: EnrollmentAction) {
    if (busy.value) return false
    busy.value = true
    try {
      await saveEnrollmentAction(body)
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
          : body.action === 'withdraw' ? 'Solicitud retirada.' : body.decision === 'rejected' ? 'Solicitud rechazada.' : body.confirmTransfer ? 'Traslado aprobado.' : 'Vinculación aprobada.'
      toast.add({ color: 'success', title })
      await refresh()
      return true
    } catch (cause) {
      modalOpen.value = false
      const failure = cause as { statusCode?: number, data?: { data?: { reason?: string } } }
      const code = failure.statusCode
      if (failure.data?.data?.reason === 'classroom-links') {
        toast.add({ color: 'error', title: 'Las aulas no están configuradas para esta solicitud. Consulta con tu escuela.' })
        await refresh()
        return false
      }
      const title = code === 409
        ? body.action === 'add-name'
          ? 'Esta solicitud ya no admite agregar el nombre.'
          : body.action === 'withdraw'
            ? 'La solicitud ya no está pendiente. Verás su estado actualizado.'
            : body.action === 'decide'
              ? 'La vinculación o el traslado cambió. Revisa la solicitud antes de decidir.'
              : 'Ya estás en esta aula, ya solicitaste este destino o tienes una solicitud pendiente.'
        : code === 403 || code === 404
          ? 'El aula o la solicitud ya no está disponible para esta acción.'
          : 'No se pudo guardar el cambio. Intenta de nuevo.'
      toast.add({ color: 'error', title })
      if (code === 404 || code === 409) await refresh()
      return false
    } finally {
      busy.value = false
    }
  }

  return {
    data, error, status, refresh, selected, studentName, legacyNames, legacyName, busy,
    choice, modalOpen, reviewQueue, selectedReview, school, grade, schools, grades,
    classroomOptions, selectedClassroom, activeLink, pendingLink, latestPendingRequest, canOpenRequest, yearOrPeriod, review, submit
  }
}
