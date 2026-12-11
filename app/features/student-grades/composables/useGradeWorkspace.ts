import type { GradeEdit, GradeWorkspace } from '../../../../shared/features/student-grades/types'
import { normalizeGrade, reconcileGradeBatch } from '../utils/grade-workspace'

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
  const selected = ref<string[]>([])
  const subject = ref('all')
  const cycleId = ref<string>()
  const stateFilter = ref('all')
  const page = ref(1)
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
  const subjects = computed(() => [...new Set(cycleExams.value.map(exam => exam.subject_label))])
  const matching = computed(() => cycleExams.value.filter(exam =>
    (subject.value === 'all' || exam.subject_label === subject.value)
    && (stateFilter.value === 'all' || (stateFilter.value === 'todo' ? editable(exam.id) : state(exam.id) === stateFilter.value))
  ))
  const visible = computed(() => matching.value.slice((page.value - 1) * 50, page.value * 50))
  const dirty = computed(() => cycleExams.value.filter(exam => editable(exam.id) && edits[key(exam.id)] !== undefined))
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
    selected.value = []
    cycleId.value = undefined
    subject.value = 'all'
    page.value = 1
    stale.value = false
  })
  watch([cycleChoice, subject, stateFilter], () => {
    page.value = 1
  })
  watch(cycleChoice, () => {
    selected.value = []
  })
  const value = (id: string) => edits[key(id)]?.value ?? drafts.value.get(id)?.toString() ?? ''
  function edit(id: string, value: string) {
    edits[key(id)] = { value, revision: ++revision }
    errors[key(id)] = undefined
  }
  function toggle(id: string, checked: boolean) {
    if (checked && !selected.value.includes(id) && selected.value.length < 100) selected.value.push(id)
    if (!checked) selected.value = selected.value.filter(item => item !== id)
  }
  function selectVisible() {
    selected.value = [...new Set([...selected.value, ...visible.value.filter(exam => editable(exam.id)).map(exam => exam.id)])].slice(0, 100)
  }
  async function mutate(submit: boolean) {
    const workspace = data.value
    if (!workspace?.activeId || workspace.historical || busy.value || stale.value || status.value === 'pending') return
    const exams = submit ? cycleExams.value.filter(exam => selected.value.includes(exam.id) && editable(exam.id)) : dirty.value.slice(0, 100)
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
      return
    }
    busy.value = true
    sending.value = submit
    try {
      const result = await $fetch('/api/grades/batch', { method: 'POST', body: { enrollmentId: workspace.activeId, submit, items } })
      if (data.value) data.value = reconcileGradeBatch(data.value, result, edits, sent)
      if (submit) selected.value = selected.value.filter(id => !items.some(item => item.examId === id))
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
  return { data, status, error, enrollmentChoice, cycleChoice, cycle, cycleExams, subjects, subject, stateFilter, page,
    visible, matching, summary, selected, dirty, busy, sending, stale, errors, key, state, editable,
    submissions, value, edit, toggle, selectVisible, mutate, reload }
}
