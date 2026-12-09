export type HomeRole = 'admin' | 'reviewer' | 'student' | 'unassigned'

export function resolveHomeRole(academic: unknown, admin: boolean): HomeRole {
  if (admin) return 'admin'
  return academic === 'student' || academic === 'reviewer' ? academic : 'unassigned'
}

export function homeAccessPaths(role?: HomeRole): readonly string[] {
  switch (role) {
    case 'admin':
      return ['/dashboard', '/catalog', '/classrooms', '/reviewers', '/account-invitations', '/school-rankings', '/territorial-catalog', '/municipal-ranking']
    case 'reviewer':
      return ['/dashboard', '/enrollment', '/grades']
    case 'student':
      return ['/dashboard', '/enrollment', '/grades', '/ranking']
    default:
      return ['/dashboard']
  }
}

export function summarizeClassrooms(rooms: { accepting_requests: boolean, reviewer_count: number }[]) {
  return {
    classrooms: rooms.length,
    open: rooms.filter(room => room.accepting_requests).length,
    withoutReviewer: rooms.filter(room => room.reviewer_count === 0).length,
    limited: rooms.length >= 100
  }
}

export function progressPercent(current: number, total: number) {
  return total > 0 ? Math.max(0, Math.min(100, Math.round(current / total * 100))) : 0
}
