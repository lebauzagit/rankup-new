import type { GradeReviewItem } from '../types/certification'

interface EnrollmentGroup {
  id: string
  enrollment: GradeReviewItem['enrollment']
  items: GradeReviewItem[]
}

interface StudentGroup {
  key: string
  name: string | null
  count: number
  enrollments: Map<string, EnrollmentGroup>
}

export function groupGradeReviews(items: readonly GradeReviewItem[]) {
  const students = new Map<string, StudentGroup>()
  const seen = new Set<string>()
  for (const item of items) {
    if (seen.has(item.id)) continue
    seen.add(item.id)
    let student = students.get(item.studentKey)
    if (!student) {
      student = { key: item.studentKey, name: null, count: 0, enrollments: new Map() }
      students.set(item.studentKey, student)
    }
    student.name ??= item.enrollment.student_name
    student.count++
    let enrollment = student.enrollments.get(item.enrollment_id)
    if (!enrollment) {
      enrollment = { id: item.enrollment_id, enrollment: item.enrollment, items: [] }
      student.enrollments.set(item.enrollment_id, enrollment)
    }
    enrollment.items.push(item)
  }
  return Array.from(students.values(), student => ({
    ...student,
    enrollments: Array.from(student.enrollments.values())
  }))
}
