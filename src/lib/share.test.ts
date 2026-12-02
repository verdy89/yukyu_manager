import { describe, expect, it } from 'vitest'
import { decode, decodeDate, encode, encodeDate } from './share'
import type { AppData } from './types'

const data: AppData = {
  grants: [
    { id: 'x', grantDate: '2026-04-01', days: 20, expiryDate: '2028-04-01' },
    { id: 'y', grantDate: '2025-04-01', days: 18, expiryDate: '2027-03-31' },
  ],
  leaves: { '2026-06-08': 'paid', '2026-04-22': 'paid', '2026-12-28': 'other' },
}

const withoutIds = (d: AppData) => ({ ...d, grants: d.grants.map(({ id: _, ...g }) => g) })

describe('日付の符号化', () => {
  it('2000/1/1 からの日数を 36 進 3 文字で表す', () => {
    expect(encodeDate('2000-01-01')).toBe('000')
    expect(encodeDate('2000-02-06')).toBe('010')
    expect(decodeDate(encodeDate('2026-12-02'))).toBe('2026-12-02')
    expect(decodeDate('zzz')).toBe('2127-09-27')
  })

  it('不正な文字列は undefined', () => {
    expect(decodeDate('ab')).toBeUndefined()
    expect(decodeDate('AB1')).toBeUndefined()
  })
})

describe('share', () => {
  it('変換したクエリパラメータから復元できる（付与の順番も保つ）', () => {
    const { data: restored, errors } = decode('?' + encode(data))
    expect(errors).toEqual([])
    expect(withoutIds(restored)).toEqual(withoutIds(data))
  })

  it('無効になる日付が付与日の 2 年後なら省略する', () => {
    const q = new URLSearchParams(encode(data)).get('g')!
    const [first, second] = q.split('.')
    expect(first).toBe(`${encodeDate('2026-04-01')}20`)
    expect(second).toBe(`${encodeDate('2025-04-01')}18~${encodeDate('2027-03-31')}`)
  })

  it('データを含まない URL では空のデータ', () => {
    expect(decode('')).toEqual({ data: { grants: [], leaves: {} }, errors: [] })
    expect(decode('?utm_source=x')).toEqual({ data: { grants: [], leaves: {} }, errors: [] })
  })

  it('読み取れない部分は飛ばして errors に残す', () => {
    const ok = encodeDate('2026-04-22')
    const { data: r, errors } = decode(`?g=9ep0.xyz.9ep10&p=${ok}AB&o=${ok}`)
    expect(r.grants).toHaveLength(1)
    expect(r.leaves).toEqual({ '2026-04-22': 'paid' })
    expect(errors).toHaveLength(4)
  })
})
