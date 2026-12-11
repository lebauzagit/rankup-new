export function mergeCycleSelection(current: readonly string[], visible: readonly string[], selected: ReadonlySet<string>): string[] {
  const visibleIds = new Set(visible)
  return [...new Set([...current.filter(id => !visibleIds.has(id)), ...selected])]
}
