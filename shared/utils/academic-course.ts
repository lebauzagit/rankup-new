export function academicCourseFromYear(raw: string) {
  if (!/^[1-9][0-9]{3}$/.test(raw)) return
  const year = Number(raw)
  if (year > 9998) return
  const next = String(year + 1)
  const months = [
    ...['09', '10', '11', '12'].map(month => raw + '-' + month),
    ...['01', '02', '03', '04', '05', '06'].map(month => next + '-' + month)
  ]
  return { key: 'curso-' + raw + '-' + next, label: raw + '–' + next, months }
}

export function academicCourseFromKey(key: string) {
  const match = /^curso-([1-9][0-9]{3})-[1-9][0-9]{3}$/.exec(key)
  const course = match?.[1] ? academicCourseFromYear(match[1]) : undefined
  if (course?.key === key) return course
}

export function matchesAcademicCourseMonths(key: string, months: readonly string[]) {
  const course = academicCourseFromKey(key)
  return Boolean(course && months.length === course.months.length && months.every((month, index) => month === course.months[index]))
}

export function academicPeriodLabel(key: string) {
  return academicCourseFromKey(key)?.label ?? key
}
