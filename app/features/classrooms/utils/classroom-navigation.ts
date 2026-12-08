export function isClassroomsPath(path: string) {
  return path === '/classrooms' || path.startsWith('/classrooms/')
}

export function classroomPath(id: string) {
  return '/classrooms/' + encodeURIComponent(id)
}

export function classroomNeighbors(ids: readonly string[], current: string, available: ReadonlySet<string>) {
  const order = [...new Set(ids)].filter(id => available.has(id))
  const index = order.indexOf(current)
  return {
    previous: index > 0 ? order[index - 1] : undefined,
    next: index >= 0 ? order[index + 1] : undefined
  }
}
