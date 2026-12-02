import { addDays, daysInMonth, toISO, weekday, type ISODate } from './date'

/**
 * 日本の祝日を年ごとに計算する。
 * 今年の祝日の決まり方（固定日・ハッピーマンデー・春分/秋分・振替休日・国民の休日）を
 * そのまま翌年以降に当てはめるので、運営によるデータ追加を待たずに何年先でも表示できる。
 * 春分・秋分の計算式は 1980〜2099 年で有効。
 */

/** month 月の第 n 月曜日 */
function nthMonday(year: number, month: number, n: number): number {
  const firstDow = new Date(year, month - 1, 1).getDay()
  const firstMonday = 1 + ((8 - firstDow) % 7)
  return firstMonday + (n - 1) * 7
}

function vernalEquinox(year: number): number {
  return Math.floor(20.8431 + 0.242194 * (year - 1980) - Math.floor((year - 1980) / 4))
}

function autumnalEquinox(year: number): number {
  return Math.floor(23.2488 + 0.242194 * (year - 1980) - Math.floor((year - 1980) / 4))
}

const cache = new Map<number, Map<ISODate, string>>()

export function holidaysOf(year: number): Map<ISODate, string> {
  const cached = cache.get(year)
  if (cached) return cached

  const base: [number, number, string][] = [
    [1, 1, '元日'],
    [1, nthMonday(year, 1, 2), '成人の日'],
    [2, 11, '建国記念の日'],
    [2, 23, '天皇誕生日'],
    [3, vernalEquinox(year), '春分の日'],
    [4, 29, '昭和の日'],
    [5, 3, '憲法記念日'],
    [5, 4, 'みどりの日'],
    [5, 5, 'こどもの日'],
    [7, nthMonday(year, 7, 3), '海の日'],
    [8, 11, '山の日'],
    [9, nthMonday(year, 9, 3), '敬老の日'],
    [9, autumnalEquinox(year), '秋分の日'],
    [10, nthMonday(year, 10, 2), 'スポーツの日'],
    [11, 3, '文化の日'],
    [11, 23, '勤労感謝の日'],
  ]

  const map = new Map<ISODate, string>()
  for (const [m, d, name] of base) map.set(toISO(year, m, d), name)

  // 国民の休日: 前日と翌日が祝日の平日（日曜以外）
  for (let m = 1; m <= 12; m++) {
    for (let d = 1; d <= daysInMonth(year, m); d++) {
      const date = toISO(year, m, d)
      if (map.has(date) || weekday(date) === 0) continue
      if (map.has(addDays(date, -1)) && map.has(addDays(date, 1))) map.set(date, '国民の休日')
    }
  }

  // 振替休日: 日曜の祝日のあと、最初の祝日でない日
  for (const [date, name] of [...map]) {
    if (weekday(date) !== 0 || name === '振替休日') continue
    let next = addDays(date, 1)
    while (map.has(next)) next = addDays(next, 1)
    map.set(next, '振替休日')
  }

  cache.set(year, map)
  return map
}

export function holidayName(date: ISODate): string | undefined {
  return holidaysOf(Number(date.slice(0, 4))).get(date)
}

/** 土日祝なら true */
export function isNonWorkingDay(date: ISODate): boolean {
  const w = weekday(date)
  return w === 0 || w === 6 || holidayName(date) !== undefined
}
