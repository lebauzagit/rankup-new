import type { Ref } from 'vue'

export function useReviewerDirectory(schoolId: Readonly<Ref<string | undefined>>) {
  const key = computed(() => 'rankup-reviewer-directory:' + (schoolId.value ?? 'none'))
  return useAsyncData(key, (_app, { signal }) => {
    const school = schoolId.value
    return school
      ? $fetch('/api/catalog/reviewer-directory', { query: { school }, signal })
      : Promise.resolve({ schoolId: '', reviewers: [], more: false })
  }, { server: false })
}
