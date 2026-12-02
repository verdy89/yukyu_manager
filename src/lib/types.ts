import type { ISODate } from './date'

/** 有給の付与 */
export interface Grant {
  id: string
  /** 付与日（この日から使える） */
  grantDate: ISODate
  /** 付与日数 */
  days: number
  /** 無効になる日付（この日以降は使えない） */
  expiryDate: ISODate
}

/**
 * 休みの種類
 * - paid: 有給
 * - other: 有給を消化しない休み（年末年始休暇・振替休日など）
 */
export type LeaveKind = 'paid' | 'other'

export interface AppData {
  grants: Grant[]
  leaves: Record<ISODate, LeaveKind>
}
