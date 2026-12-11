export function useHelpSearch() {
  const { open } = useContentSearch()
  const { data, status, execute } = useLazyAsyncData('search', () => queryCollectionSearchSections('docs'), {
    server: false,
    immediate: false
  })

  if (import.meta.client) {
    watch(open, (visible) => {
      if (visible && (status.value === 'idle' || status.value === 'error')) void execute()
    }, { immediate: true })
  }
  return data
}
