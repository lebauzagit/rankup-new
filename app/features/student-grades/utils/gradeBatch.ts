export type GradeBatchItem = { examId: string, label: string, score?: string }

export function gradeBatchItem(exam: { id: string, exam_label: string }, score?: string): GradeBatchItem {
  return { examId: exam.id, label: exam.exam_label, score }
}

export function normalizeGradeScore(value: string, max: number) {
  const score = value.trim().replace(',', '.')
  return /^[0-9]{1,6}(?:[.][0-9]{1,2})?$/.test(score) && Number(score) <= max ? score : null
}

export async function runGradeBatch(
  items: GradeBatchItem[],
  save: (examId: string, score: string) => Promise<void>,
  submit?: (examId: string) => Promise<void>,
  onProgress?: () => void
) {
  const completed: GradeBatchItem[] = []
  const failed: { item: GradeBatchItem, stage: 'save' | 'submit', cause: unknown }[] = []
  for (const item of items) {
    let stage: 'save' | 'submit' = 'save'
    try {
      if (item.score !== undefined) await save(item.examId, item.score)
      if (submit) {
        stage = 'submit'
        await submit(item.examId)
      }
      completed.push(item)
    } catch (cause) {
      failed.push({ item, stage, cause })
    } finally {
      onProgress?.()
    }
  }
  return { completed, failed }
}
