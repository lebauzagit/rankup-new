import type { GradeEdit, GradeWorkspace } from '../../../../shared/features/student-grades/types'
import { normalizeGrade, reconcileGradeBatch } from '../utils/grade-workspace.ts'
import { groupCaptureForms } from '../utils/capture-forms.ts'

export function useGradeWorkspace() {
  const enrollment = ref<string>()
  const { data, status, error, refresh } = useFetch<GradeWorkspace>('/api/grades', {
    server: false, query: computed(() => enrollment.value ? { enrollment: enrollment.value } : {})
  })
  const toast = useToast()
  const edits = reactive<Record<string, GradeEdit | undefined>>({})
  const errors = reactive<Record<string, string | undefined>>({})
  const busy = ref(false)
  const sending = ref(false)
  const stale = ref(false)
  const formIds = reactive<Record<string, string | undefined>>({})
  const cycleId = ref<string>()
  let revision = 0
  const key = (id: string) => (data.value?.activeId ?? '') + ':' + id
  const drafts = computed(() => new Map((data.value?.drafts ?? []).map(item => [item.exam_id, item.score])))
  const submissions = computed(() => new Map((data.value?.submissions ?? []).map(item => [item.exam_id, item])))
  const state = (id: string) => submissions.value.get(id)?.status ?? (drafts.value.has(id) ? 'draft' : 'missing')
  const editable = (id: string) => !data.value?.historical && !['pending', 'certified'].includes(state(id))
  const cycleChoice = computed({
    get: () => cycleId.value ?? [...(data.value?.cycles ?? [])].reverse().find(item => item.closed_at)?.id ?? data.value?.cycles[0]?.id ?? 'all',
    set: (value: string) => { cycleId.value = value }
  })
  const cycle = computed(() => data.value?.cycles.find(item => item.id === cycleChoice.value))
  const cycleExams = computed(() => (data.value?.exams ?? []).filter(exam => !cycle.value || cycle.value.exam_ids.includes(exam.id)))
  const forms = computed(() => groupCaptureForms(data.value?.exams ?? [], data.value?.enrollments.find(item => item.id === data.value?.activeId)?.period_key ?? ''))
  const formChoice = computed({
    get: () => formIds[data.value?.activeId ?? ''] ?? forms.value.find(form => form.exams.some(exam => editable(exam.id)))?.id ?? forms.value[0]?.id,
    set: (id: string | undefined) => { if (data.value?.activeId) formIds[data.value.activeId] = id }
  })
  const activeForm = computed(() => forms.value.find(form => form.id === formChoice.value))
  const formExams = computed(() => activeForm.value?.exams ?? [])
  const editableExams = computed(() => formExams.value.filter(exam => editable(exam.id)))
  const dirty = computed(() => editableExams.value.filter(exam => edits[key(exam.id)] !== undefined))
  const formSummary = computed(() => ({ total: formExams.value.length,
    certified: formExams.value.filter(exam => state(exam.id) === 'certified').length,
    pending: formExams.value.filter(exam => state(exam.id) === 'pending').length,
    completed: formExams.value.filter(exam => !editable(exam.id) || normalizeGrade(value(exam.id), exam.max_score) !== null).length
  }))
  const summary = computed(() => ({
    total: cycleExams.value.length,
    certified: cycleExams.value.filter(exam => state(exam.id) === 'certified').length,
    pending: cycleExams.value.filter(exam => state(exam.id) === 'pending').length,
    returned: cycleExams.value.filter(exam => state(exam.id) === 'returned').length
  }))
  const enrollmentChoice = computed({
    get: () => enrollment.value ?? data.value?.activeId ?? undefined,
    set: (value: string | undefined) => {
      if (value !== (enrollment.value ?? data.value?.activeId ?? undefined)) enrollment.value = value
    }
  })
  watch(() => data.value?.activeId, () => {
    cycleId.value = undefined
    stale.value = false
  })
  const value = (id: string) => edits[key(id)]?.value ?? drafts.value.get(id)?.toString() ?? submissions.value.get(id)?.score.toString() ?? ''
  function edit(id: string, value: string) {
    edits[key(id)] = { value, revision: ++revision }
    errors[key(id)] = undefined
  }
  const requiredExams = computed(() => editableExams.value.filter(exam => cycle.value?.official && cycle.value.exam_ids.includes(exam.id)))
  async function mutate(submit: boolean, officialOnly = false) {
    const workspace = data.value
    if (!workspace?.activeId || workspace.historical || busy.value || stale.value || error.value || status.value === 'pending') return
    const exams = officialOnly ? requiredExams.value : submit ? editableExams.value : dirty.value
    if (!exams.length) return
    if (exams.length > 100) {
      toast.add({ title: 'El formulario supera el límite de 100 evaluaciones. Contacta con la administración.', color: 'error' })
      return
    }
    const items: { examId: string, score: string }[] = []
    const sent: Record<string, number | undefined> = {}
    for (const exam of exams) {
      const score = normalizeGrade(value(exam.id), exam.max_score)
      if (score === null) errors[key(exam.id)] = 'Escribe una nota entre 0 y ' + exam.max_score + ', con hasta dos decimales.'
      else items.push({ examId: exam.id, score })
      sent[exam.id] = edits[key(exam.id)]?.revision
    }
    if (!items.length || items.length !== exams.length) {
      toast.add({ title: 'Revisa los campos señalados. No se procesó ninguna nota.', color: 'error' })
      return exams.find(exam => errors[key(exam.id)])?.id
    }
    formChoice.value = activeForm.value?.id
    busy.value = true
    sending.value = submit
    try {
      const result = await $fetch('/api/grades/batch', { method: 'POST', body: { enrollmentId: workspace.activeId, submit, items } })
      if (data.value) data.value = reconcileGradeBatch(data.value, result, edits, sent)
      toast.add({ title: items.length + (submit ? ' notas enviadas a revisión.' : ' borradores guardados.'), color: 'success' })
    } catch (cause) {
      const code = (cause as { statusCode?: number }).statusCode
      if (code === 409) stale.value = true
      toast.add({ title: code === 409 ? 'Cambió el estado de una nota. Actualiza antes de continuar.' : 'No se confirmó la operación. Tus entradas se conservan; puedes reintentar.', color: 'error' })
    } finally {
      busy.value = false
      sending.value = false
    }
  }
  async function reload() {
    if (busy.value) return
    await refresh()
    if (!error.value) stale.value = false
  }
  return { data, status, error, enrollmentChoice, cycleChoice, cycle, summary, forms, formChoice, activeForm,
    formExams, editableExams, formSummary, dirty, busy, sending, stale, errors, key, state, editable,
    submissions, value, edit, mutate, reload, requiredExams }
}
