export function mergeRankingBoards<T extends { id: string }>(recent: T[], existing: T[]): T[] {
  const boards = new Map(recent.map(board => [board.id, board]))
  for (const board of existing) {
    if (!boards.has(board.id)) boards.set(board.id, board)
  }
  return [...boards.values()]
}
