import type { ClassroomCatalog } from '../repositories/classrooms'
import { fetchClassroomSchools, reloadClassrooms, updateClassroom } from '../repositories/classrooms'
import { putClassroomFirst } from '../utils/classroom-list'

export function useCreateClassroom(data: ClassroomCatalog['data']) {
  const createOpen = ref(false)
  const lastCreatedId = ref<string>()

  const options = computed(() => (data.value?.plans ?? []).map(plan => ({
    label: plan.grade_label + ' · ' + plan.period_key,
    value: JSON.stringify([plan.grade_label, plan.period_key]),
    plan
  })))
  const planKey = ref('')
  const schoolId = ref<string>()
  const schoolOptions = ref<{ label: string, value: string, name: string }[]>([])
  const selectedSchool = computed(() => schoolOptions.value.find(school => school.value === schoolId.value))
  const schoolStatus = ref<'idle' | 'loading' | 'ready' | 'error'>('idle')

  async function loadSchools() {
    schoolStatus.value = 'loading'
    try {
      const { schools, municipalities } = await fetchClassroomSchools()
      const locations = new Map(municipalities.map(place => [place.id, place.name + ', ' + place.region_name]))
      schoolOptions.value = schools.map(school => ({
        label: [school.name, school.school_code, locations.get(school.municipality_id)].filter(Boolean).join(' · '),
        value: school.id,
        name: school.name
      }))
      if (!selectedSchool.value) schoolId.value = undefined
      schoolStatus.value = 'ready'
    } catch {
      schoolStatus.value = 'error'
    }
  }

  watch(createOpen, (open) => {
    if (open) void loadSchools()
  })
  const label = ref('')
  const selected = computed(() => options.value.find(item => item.value === planKey.value)?.plan)
  const toast = useToast()
  const busy = ref(false)

  async function create() {
    if (busy.value || !data.value || !selected.value || schoolStatus.value !== 'ready' || !selectedSchool.value || !label.value.trim()) return
    const plan = selected.value
    const school = selectedSchool.value
    const roomLabel = label.value.trim()
    busy.value = true
    try {
      const result = await updateClassroom({
        action: 'create',
        grade: plan.grade_label,
        period: plan.period_key,
        schoolId: school.value,
        label: roomLabel
      })
      const saved = {
        id: result.id,
        school_name: school.name,
        classroom_label: roomLabel,
        grade_label: plan.grade_label,
        period_key: plan.period_key,
        accepting_requests: false,
        reviewer_count: 0, reviewers: []
      }
      data.value = { ...data.value, classrooms: putClassroomFirst(data.value.classrooms, saved) }
      planKey.value = ''
      schoolId.value = undefined
      label.value = ''
      lastCreatedId.value = result.id
      createOpen.value = false
      toast.add({ title: 'Aula creada. La matrícula queda cerrada hasta que la abras.', color: 'success' })

      const updated = await reloadClassrooms().catch(() => null)
      if (updated) {
        const confirmed = updated.classrooms.find(room => room.id === saved.id) ?? saved
        data.value = { ...updated, classrooms: putClassroomFirst(updated.classrooms, confirmed) }
      }
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode
      if (status === 404) {
        toast.add({ title: 'Esa escuela ya no está disponible. Elige otra.', color: 'error' })
        await loadSchools()
        return
      }
      const title = status === 409
        ? 'Ya existe un aula con ese nombre en esa escuela, grado y período.'
        : status === 422
          ? 'Elige un plan activado.'
          : status === 403
            ? 'Tu cuenta no tiene permiso para crear aulas.'
            : status === 400
              ? 'Revisa los datos antes de guardar.'
              : 'No se pudo crear el aula. Intenta de nuevo.'
      toast.add({ title, color: 'error' })
    } finally {
      busy.value = false
    }
  }

  return { busy, create, createOpen, label, lastCreatedId, options, planKey, schoolId, schoolOptions, schoolStatus, selectedSchool, loadSchools, selected }
}
