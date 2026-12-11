import type { CatalogPlan } from '~~/shared/types/catalog'
import { subjectCatalogKey } from '../../../../shared/types/subject-catalog.ts'
import type { SubjectCatalogRecord } from '~~/shared/types/subject-catalog'
import { expectedSystematics } from '../../../../shared/utils/capture-calendar.ts'

export function appendCatalogSubjects(plan: CatalogPlan, choices: readonly SubjectCatalogRecord[], partials: number) {
  const keys = new Set(plan.subjects.map(subject => subjectCatalogKey(subject.label)))
  const added: CatalogPlan['subjects'] = []
  for (const choice of choices) {
    const key = subjectCatalogKey(choice.label)
    if (!choice.active || keys.has(key) || plan.subjects.length + added.length >= 20) continue
    keys.add(key)
    added.push({
      label: choice.label,
      partialFormat: choice.partialFormat,
      finalFormat: choice.finalFormat,
      systematics: expectedSystematics(plan.months, Boolean(plan.captureDates)),
      partials,
      final: true
    })
  }
  return added
}
