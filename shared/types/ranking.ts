export interface RankingBoard {
  id: string
  school_label: string
  grade_label: string
  period_key: string
  minimum_participants: number
  is_demo: boolean
  active_cycle_id?: string | null
}

export interface RankingRow {
  position: number
  alias: string
  score: number
}

export interface RankingPreference {
  alias: string
  opted_in: boolean
}

export interface RankingEnrollment {
  id: string
  period_key: string
  classroom: {
    school_name: string
    grade_label: string
    classroom_label: string
  }
  preference: RankingPreference | null
}
