export function adjacentListItems(ids: readonly string[], current: string, available: ReadonlySet<string>) {
  const order = [...new Set(ids)].filter(id => available.has(id))
  const index = order.indexOf(current)
  return {
    previous: index > 0 ? order[index - 1] : undefined,
    next: index >= 0 ? order[index + 1] : undefined
  }
}
