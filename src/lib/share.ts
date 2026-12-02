import { addYears, toISO, type ISODate } from './date'
import type { AppData, Grant, LeaveKind } from './types'

/**
 * アプリの状態を URL のクエリパラメータと相互変換する。
 * 表示するデータはすべて URL から作るので、URL を共有・ブックマークするだけで内容を復元できる。
 *
 * 日付は 2000/1/1 からの日数を 36 進数（0-9a-z）の固定 3 文字で表す（2127/9/27 まで表せる）。
 * 固定長なので区切り文字なしで連結できる。
 *
 *   ?g=9by18.9ep20     付与。「付与日(3文字) + 日数(10進)」を . 区切りで追加した順に並べる。
 *                      無効になる日付が付与日の 2 年後でなければ「~無効になる日付(3文字)」を後ろに付ける
 *   &p=9ev9gc...       有給の日付を連結したもの
 *   &o=9is9jk...       有給以外の休みの日付を連結したもの
 */

const EPOCH = Date.UTC(2000, 0, 1)
const DAY_MS = 86_400_000
const DATE_LEN = 3
const MAX_DAY = 36 ** DATE_LEN - 1

export function encodeDate(date: ISODate): string {
  const [y, m, d] = date.split('-').map(Number)
  const n = Math.round((Date.UTC(y, m - 1, d) - EPOCH) / DAY_MS)
  return n.toString(36).padStart(DATE_LEN, '0')
}

export function decodeDate(s: string): ISODate | undefined {
  if (!/^[0-9a-z]{3}$/.test(s)) return undefined
  const n = parseInt(s, 36)
  return n <= MAX_DAY ? toISO(2000, 1, 1 + n) : undefined
}

export function encode(data: AppData): string {
  const params = new URLSearchParams()
  if (data.grants.length) {
    params.set(
      'g',
      data.grants
        .map((g) => {
          const custom = g.expiryDate !== addYears(g.grantDate, 2) ? `~${encodeDate(g.expiryDate)}` : ''
          return `${encodeDate(g.grantDate)}${g.days}${custom}`
        })
        .join('.'),
    )
  }
  for (const [key, kind] of LEAVE_PARAMS) {
    const dates = Object.keys(data.leaves)
      .filter((d) => data.leaves[d] === kind)
      .sort()
    if (dates.length) params.set(key, dates.map(encodeDate).join(''))
  }
  return params.toString()
}

const LEAVE_PARAMS = [
  ['p', 'paid'],
  ['o', 'other'],
] as const

export interface DecodeResult {
  data: AppData
  /** 読み取れなかった部分の説明。空なら URL はすべて正しく読めた */
  errors: string[]
}

/** クエリパラメータからデータを復元する。読み取れない部分は飛ばし、errors に理由を残す */
export function decode(search: string): DecodeResult {
  const params = new URLSearchParams(search)
  const errors: string[] = []

  const grants: Grant[] = []
  for (const token of (params.get('g') ?? '').split('.').filter(Boolean)) {
    const m = /^([0-9a-z]{3})(\d+)(?:~([0-9a-z]{3}))?$/.exec(token)
    const grantDate = m && decodeDate(m[1])
    const days = m ? Number(m[2]) : 0
    const expiryDate = grantDate && (m[3] ? decodeDate(m[3]) : addYears(grantDate, 2))
    if (!grantDate || !expiryDate || !(days > 0) || expiryDate <= grantDate) {
      errors.push(`付与「${token}」`)
      continue
    }
    grants.push({ id: crypto.randomUUID(), grantDate, days, expiryDate })
  }

  const leaves: Record<ISODate, LeaveKind> = {}
  for (const [key, kind] of LEAVE_PARAMS) {
    const value = params.get(key) ?? ''
    for (let i = 0; i < value.length; i += DATE_LEN) {
      const chunk = value.slice(i, i + DATE_LEN)
      const date = decodeDate(chunk)
      if (!date) {
        errors.push(`${kind === 'paid' ? '有給' : '有給以外の休み'}の日付「${chunk}」`)
      } else if (leaves[date]) {
        errors.push(`有給と有給以外の休みの両方にある日付（${date}）`)
      } else {
        leaves[date] = kind
      }
    }
  }

  return { data: { grants, leaves }, errors }
}
