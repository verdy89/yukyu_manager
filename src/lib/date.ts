/** 日付は 'YYYY-MM-DD' 形式の文字列で扱う（文字列比較で前後関係が判定できる） */
export type ISODate = string

const pad = (n: number) => String(n).padStart(2, '0')

export function toISO(year: number, month: number, day: number): ISODate {
  // month は 1-12。範囲外の日付も Date で正規化する
  const d = new Date(year, month - 1, day)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function parseISO(s: ISODate): { y: number; m: number; d: number } {
  const [y, m, d] = s.split('-').map(Number)
  return { y, m, d }
}

export function addDays(s: ISODate, days: number): ISODate {
  const { y, m, d } = parseISO(s)
  return toISO(y, m, d + days)
}

export function addYears(s: ISODate, years: number): ISODate {
  const { y, m, d } = parseISO(s)
  return toISO(y + years, m, d)
}

/** 0=日曜 ... 6=土曜 */
export function weekday(s: ISODate): number {
  const { y, m, d } = parseISO(s)
  return new Date(y, m - 1, d).getDay()
}

export function today(): ISODate {
  const n = new Date()
  return toISO(n.getFullYear(), n.getMonth() + 1, n.getDate())
}

export function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate()
}

export function formatJP(s: ISODate): string {
  const { y, m, d } = parseISO(s)
  return `${y}/${m}/${d}(${'日月火水木金土'[weekday(s)]})`
}
