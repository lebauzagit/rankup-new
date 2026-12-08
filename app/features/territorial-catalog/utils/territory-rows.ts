type Municipality = { id: string, name: string, region_name: string }
type School = { id: string, name: string, municipality_id: string, school_code: string, linked_classroom_count?: number }
type Classroom = { id: string, school_id: string | null, school_name: string }

export function buildTerritorialRows<M extends Municipality, S extends School, C extends Classroom>(
  municipalities: readonly M[], schools: readonly S[], classrooms: readonly C[]
) {
  const municipalityById = new Map(municipalities.map(row => [row.id, row]))
  const classroomCounts = new Map<string, number>()
  const schoolCounts = new Map<string, number>()
  for (const room of classrooms) {
    if (room.school_id) classroomCounts.set(room.school_id, (classroomCounts.get(room.school_id) ?? 0) + 1)
  }
  const schoolRows = schools.map((school) => {
    schoolCounts.set(school.municipality_id, (schoolCounts.get(school.municipality_id) ?? 0) + 1)
    const location = municipalityById.get(school.municipality_id)
    return {
      ...school, municipality: location?.name ?? 'Sin municipio', province: location?.region_name ?? 'Sin provincia',
      classroomCount: school.linked_classroom_count ?? classroomCounts.get(school.id) ?? 0
    }
  })
  const schoolById = new Map(schoolRows.map(row => [row.id, row]))
  return {
    schools: schoolRows,
    municipalities: municipalities.map(row => ({ ...row, schoolCount: schoolCounts.get(row.id) ?? 0 })),
    linked: classrooms.flatMap((room) => {
      if (!room.school_id) return []
      const school = schoolById.get(room.school_id)
      return [{
        ...room, schoolName: school?.name ?? room.school_name, schoolCode: school?.school_code ?? '—',
        municipality: school?.municipality ?? 'Sin municipio', province: school?.province ?? 'Sin provincia'
      }]
    }),
    unlinked: classrooms.filter(room => !room.school_id)
  }
}

export function schoolsMatchingClassroom<S extends School>(schools: readonly S[], classroom?: Classroom) {
  const name = classroom?.school_name.trim().toLowerCase()
  return name && !classroom?.school_id
    ? schools.filter(school => school.name.trim().toLowerCase() === name)
    : []
}
