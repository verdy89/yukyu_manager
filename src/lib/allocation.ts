import type { ISODate } from './date'
import type { Grant, LeaveKind } from './types'

export interface LeaveAllocation {
  date: ISODate
  /** 消化元の付与（使える付与がなければ undefined = 有給不足） */
  grantId?: string
}

export interface GrantUsage {
  grant: Grant
  used: number
  remaining: number
}

export interface AllocationResult {
  leaves: Map<ISODate, LeaveAllocation>
  grants: Map<string, GrantUsage>
}

/** その日に使える付与か（付与日 <= date < 無効になる日付） */
export function isUsableOn(grant: Grant, date: ISODate): boolean {
  return grant.grantDate <= date && date < grant.expiryDate
}

/**
 * 有給予定を日付順に処理し、その日に使える付与のうち無効になる日付が早いものから消化する。
 * （日付順に「期限が最も早いもの」から割り当てるのが、失効を最小にする割り当てになる）
 */
export function allocate(grants: Grant[], leaves: Record<ISODate, LeaveKind>): AllocationResult {
  const remaining = new Map(grants.map((g) => [g.id, g.days]))
  const byExpiry = [...grants].sort(
    (a, b) => a.expiryDate.localeCompare(b.expiryDate) || a.grantDate.localeCompare(b.grantDate),
  )

  const result = new Map<ISODate, LeaveAllocation>()
  const dates = Object.keys(leaves)
    .filter((d) => leaves[d] === 'paid')
    .sort()

  for (const date of dates) {
    const g = byExpiry.find((g) => isUsableOn(g, date) && remaining.get(g.id)! >= 1)
    if (g) remaining.set(g.id, remaining.get(g.id)! - 1)
    result.set(date, { date, grantId: g?.id })
  }

  return {
    leaves: result,
    grants: new Map(
      grants.map((g) => [g.id, { grant: g, used: g.days - remaining.get(g.id)!, remaining: remaining.get(g.id)! }]),
    ),
  }
}


/** 指定日の終わり時点の残日数（その日までの予定・実績を差し引き、その日に使える付与の残りを合計した値） */
export function balanceAtEndOf(grants: Grant[], leaves: Record<ISODate, LeaveKind>, date: ISODate): number {
  const upTo = Object.fromEntries(Object.entries(leaves).filter(([d]) => d <= date))
  const { grants: usage } = allocate(grants, upTo)
  return [...usage.values()].filter((u) => isUsableOn(u.grant, date)).reduce((s, u) => s + u.remaining, 0)
}
