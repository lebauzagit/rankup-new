export const academicGradeOptions = Array.from({ length: 6 }, (_, index) => {
  const value = String(index + 7)
  return { value, label: value + '.º' }
})

// Keep in sync with the database helper in the academic grade migration.
const gradePattern = /^(?:grado\s+)?(1[0-2]|[1-9])\s*(?:\.\s*)?(?:[º°ª]|ro|ra|er|ero|era|do|da|to|ta|vo|va|no|na|mo|ma|o|a)?(?:\s+grado)?$/iu

export function academicGradeCode(raw: string): string | undefined {
  return gradePattern.exec(raw.trim())?.[1]
}

export function academicGradeLabel(raw: string): string {
  const code = academicGradeCode(raw)
  return code ? code + '.º' : raw
}

export function newAcademicPlanGradeCode(raw: string) {
  const code = academicGradeCode(raw)
  return academicGradeOptions.some(option => option.value === code) ? code : undefined
}
