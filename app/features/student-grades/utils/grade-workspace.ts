import type { GradeBatchResult, GradeEdit, GradeWorkspace } from '../../../../shared/features/student-grades/types'

export function normalizeGrade(value: string, maximum: number): string | null {
  const score = value.trim().replace(',', '.')
  return /^[0-9]{1,6}(?:[.][0-9]{1,2})?$/.test(score) && Number(score) <= maximum ? score : null
}

// Only acknowledge the exact edit sent. A newer keystroke is never discarded.
export function reconcileGradeBatch(
  workspace: GradeWorkspace,
  result: GradeBatchResult,
  edits: Record<string, GradeEdit | undefined>,
  sent: Record<string, number | undefined>
): GradeWorkspace {
  for (const item of result.items) {
    const key = result.enrollmentId + ':' + item.exam_id
    if (sent[item.exam_id] !== undefined && edits[key]?.revision === sent[item.exam_id]) edits[key] = undefined
  }
  if (workspace.activeId !== result.enrollmentId) return workspace
  const drafts = new Map(workspace.drafts.map(item => [item.exam_id, item]))
  const submissions = new Map(workspace.submissions.map(item => [item.exam_id, item]))
  for (const item of result.items) {
    drafts.set(item.exam_id, { exam_id: item.exam_id, score: item.score })
    if (item.submission) submissions.set(item.exam_id, item.submission)
  }
  return { ...workspace, drafts: [...drafts.values()], submissions: [...submissions.values()] }
}
