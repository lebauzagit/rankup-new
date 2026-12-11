// A delayed GET must finish before a participation mutation can start, and a
// mutation must finish before another board/cycle is requested.
export function rankingInteractionLocked(mutating: boolean, status: string): boolean {
  return mutating || status === 'pending' || status === 'idle'
}
