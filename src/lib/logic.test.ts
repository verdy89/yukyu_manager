import { describe, expect, it } from 'vitest'
import { holidaysOf } from './holidays'
import { allocate, balanceAtEndOf } from './allocation'
import type { Grant } from './types'

describe('holidaysOf', () => {
  it('2026 年の祝日が内閣府の公表どおり', () => {
    const h = holidaysOf(2026)
    expect([...h.keys()].sort()).toEqual([
      '2026-01-01', '2026-01-12', '2026-02-11', '2026-02-23', '2026-03-20',
      '2026-04-29', '2026-05-03', '2026-05-04', '2026-05-05', '2026-05-06',
      '2026-07-20', '2026-08-11', '2026-09-21', '2026-09-22', '2026-09-23',
      '2026-10-12', '2026-11-03', '2026-11-23',
    ])
    expect(h.get('2026-05-06')).toBe('振替休日')
    expect(h.get('2026-09-22')).toBe('国民の休日')
  })

  it('2027 年の祝日（翌年以降も計算できる）', () => {
    const h = holidaysOf(2027)
    expect([...h.keys()].sort()).toEqual([
      '2027-01-01', '2027-01-11', '2027-02-11', '2027-02-23', '2027-03-21', '2027-03-22',
      '2027-04-29', '2027-05-03', '2027-05-04', '2027-05-05',
      '2027-07-19', '2027-08-11', '2027-09-20', '2027-09-23',
      '2027-10-11', '2027-11-03', '2027-11-23',
    ])
    expect(h.get('2027-03-22')).toBe('振替休日')
  })
})

describe('allocate', () => {
  const old: Grant = { id: 'old', grantDate: '2025-04-01', days: 2, expiryDate: '2027-04-01' }
  const neu: Grant = { id: 'new', grantDate: '2026-04-01', days: 20, expiryDate: '2028-04-01' }

  it('無効になる日付が早い付与から消化する', () => {
    const r = allocate([neu, old], {
      '2026-05-01': 'paid',
      '2026-05-07': 'paid',
      '2026-05-08': 'paid',
    })
    expect(r.grants.get('old')!.remaining).toBe(0)
    expect(r.grants.get('new')!.used).toBe(1)
    expect(r.leaves.get('2026-05-07')!.grantId).toBe('old')
    expect(r.leaves.get('2026-05-08')!.grantId).toBe('new')
  })

  it('付与日前・無効日以降には使えず、不足として扱う', () => {
    const r = allocate([old, neu], {
      '2025-03-31': 'paid',
      '2027-04-01': 'paid',
    })
    expect(r.leaves.get('2025-03-31')!.grantId).toBeUndefined()
    expect(r.leaves.get('2027-04-01')!.grantId).toBe('new')
    expect(r.grants.get('old')!.remaining).toBe(2)
  })

  it('有給を消化しない休みは残日数に影響しない', () => {
    const r = allocate([old], { '2026-12-30': 'other' })
    expect(r.grants.get('old')!.remaining).toBe(2)
    expect(r.leaves.size).toBe(0)
  })


  it('balanceAtEndOf は当日の予定まで差し引き、翌日に失効する分も含む', () => {
    const leaves = { '2027-03-31': 'paid' as const }
    expect(balanceAtEndOf([old, neu], leaves, '2027-03-31')).toBe(21)
  })
})
