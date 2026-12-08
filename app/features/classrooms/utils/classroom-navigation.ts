export function isClassroomsPath(path: string) {
  return path === '/classrooms' || path.startsWith('/classrooms/')
}

export function classroomPath(id: string) {
  return '/classrooms/' + encodeURIComponent(id)
}

export { adjacentListItems as classroomNeighbors } from '../../../../shared/utils/list-navigation.ts'
