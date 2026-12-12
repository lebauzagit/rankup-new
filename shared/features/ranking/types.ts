export interface RankingCycle {
  official?: boolean
  mode?: 'period' | 'cumulative'
  id: string
  board_id: string
  label: string
  sequence: number
  exam_ids: string[]
  closed_at: string | null
  published_at: string | null
  classroom_ids?: string[]
  school_label?: string
}

export interface CyclePreview {
  id: string
  eligible: number
  minimum: number
  closed: boolean
  published: boolean
  published_at?: string | null
}
