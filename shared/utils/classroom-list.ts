export function putClassroomFirst<T extends { id: string }>(classrooms: readonly T[], saved: T): T[] {
  return [saved, ...classrooms.filter(room => room.id !== saved.id)]
}
