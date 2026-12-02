import { useEffect, useMemo, useState } from 'react'
import { addDays, addYears, daysInMonth, formatJP, parseISO, toISO, today, weekday, type ISODate } from './lib/date'
import { holidayName, isNonWorkingDay } from './lib/holidays'
import { allocate, balanceAtEndOf, type AllocationResult } from './lib/allocation'
import { decode, encode } from './lib/share'
import type { AppData, Grant, LeaveKind } from './lib/types'

/** 年度の開始月 */
const FISCAL_START_MONTH = 4

type SetData = React.Dispatch<React.SetStateAction<AppData>>

function fiscalYearOf(date: ISODate): number {
  const { y, m } = parseISO(date)
  return m >= FISCAL_START_MONTH ? y : y - 1
}

const grantLabel = (g: Grant) => `${formatJP(g.grantDate)} 付与 ${g.days}日`

export default function App() {
  // 表示するデータはすべて URL のクエリパラメータから復元する（ブラウザには保存しない）
  const [initial] = useState(() => decode(location.search))
  const [data, setData] = useState<AppData>(initial.data)
  // 読み取れない部分があった場合、操作するまでは元の URL を残して直せるようにする
  const showUrlErrors = initial.errors.length > 0 && data === initial.data
  const [notice, setNotice] = useState('')
  const now = today()
  const [fy, setFy] = useState(() => fiscalYearOf(now))

  useEffect(() => {
    if (showUrlErrors) return
    // URL を常に最新の状態にしておき、アドレスバーの URL を共有するだけで復元できるようにする
    const query = encode(data)
    history.replaceState(null, '', query ? `?${query}` : location.pathname)
  }, [data, showUrlErrors])
  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(''), 3500)
    return () => clearTimeout(t)
  }, [notice])

  const result = useMemo(() => allocate(data.grants, data.leaves), [data.grants, data.leaves])

  const months = Array.from({ length: 12 }, (_, i) => {
    const m0 = FISCAL_START_MONTH - 1 + i
    return { year: fy + Math.floor(m0 / 12), month: (m0 % 12) + 1 }
  })
  const fyStart = toISO(fy, FISCAL_START_MONTH, 1)
  const fyEnd = addDays(toISO(fy + 1, FISCAL_START_MONTH, 1), -1)

  /** 同じ種類ならクリックで取り消し、違えば登録（上書き） */
  function toggle(date: ISODate, kind: LeaveKind) {
    if (kind === 'paid' && data.leaves[date] !== 'paid' && isNonWorkingDay(date)) {
      setNotice(`${formatJP(date)} は土日祝のため有給は入れられません`)
      return
    }
    setData((d) => {
      const leaves = { ...d.leaves }
      if (leaves[date] === kind) delete leaves[date]
      else leaves[date] = kind
      return { ...d, leaves }
    })
  }

  return (
    <div className="app">
      <header>
        <h1>有給マネージャー</h1>
      </header>

      {showUrlErrors && (
        <div className="url-error" role="alert">
          URL の一部を読み取れなかったため、その部分を除いて表示しています: {initial.errors.join('、')}
          <br />
          元の URL はそのまま残しています。画面を操作すると、読み取れなかった部分は URL から消えます。
        </div>
      )}

      <section className="card">
        <div className="cal-head">
          <div className="fy-nav">
            <button onClick={() => setFy(fy - 1)}>◀</button>
            <h2>{fy}年度</h2>
            <button onClick={() => setFy(fy + 1)}>▶</button>
            {fy !== fiscalYearOf(now) && (
              <button className="link" onClick={() => setFy(fiscalYearOf(now))}>
                今年度へ
              </button>
            )}
            <YearSummary data={data} result={result} fyStart={fyStart} fyEnd={fyEnd} now={now} />
          </div>
          <Legend />
        </div>
        {notice && <div className="notice">{notice}</div>}
        <div className="months">
          {months.map(({ year, month }) => (
            <Month key={`${year}-${month}`} year={year} month={month} data={data} result={result} now={now} onToggle={toggle} />
          ))}
        </div>
      </section>

      <GrantsPanel data={data} setData={setData} result={result} now={now} />
    </div>
  )
}

/** 付与日数の初期値: 最後に追加した付与の日数（なければ 10日） */
function defaultDays(grants: Grant[]): string {
  return String(grants.at(-1)?.days ?? 10)
}

function GrantsPanel({ data, setData, result, now }: { data: AppData; setData: SetData; result: AllocationResult; now: ISODate }) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [grantDate, setGrantDate] = useState(now)
  const [days, setDays] = useState(() => defaultDays(data.grants))
  const [expiryDate, setExpiryDate] = useState(addYears(now, 2))

  const grants = [...data.grants].sort((a, b) => a.expiryDate.localeCompare(b.expiryDate))
  const invalid = !(Number(days) > 0) || !grantDate || expiryDate <= grantDate

  function reset(grants: Grant[] = data.grants) {
    setEditingId(null)
    setGrantDate(now)
    setDays(defaultDays(grants))
    setExpiryDate(addYears(now, 2))
  }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (invalid) return
    const g: Grant = { id: editingId ?? crypto.randomUUID(), grantDate, days: Number(days), expiryDate }
    const next = editingId ? data.grants.map((x) => (x.id === editingId ? g : x)) : [...data.grants, g]
    setData((d) => ({ ...d, grants: next }))
    reset(next)
  }

  function edit(g: Grant) {
    setEditingId(g.id)
    setGrantDate(g.grantDate)
    setDays(String(g.days))
    setExpiryDate(g.expiryDate)
  }

  function remove(g: Grant) {
    const next = data.grants.filter((x) => x.id !== g.id)
    setData((d) => ({ ...d, grants: next }))
    if (editingId === g.id) reset(next)
  }

  return (
    <section className="card">
      <h2>有給の付与</h2>

      {grants.length === 0 ? (
        <p className="empty">まだ付与が登録されていません。下のフォームから付与日・日数・無効になる日付を登録してください。</p>
      ) : (
        <table className="grants">
          <thead>
            <tr>
              <th>付与日</th>
              <th>日数</th>
              <th>無効になる日付</th>
              <th>消化（予定含む）</th>
              <th>残り</th>
              <th>状態</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {grants.map((g) => {
              const u = result.grants.get(g.id)!
              const status =
                now < g.grantDate
                  ? { cls: 'future', text: '付与前' }
                  : now >= g.expiryDate
                    ? u.remaining > 0
                      ? { cls: 'lost', text: `${u.remaining}日 失効済み` }
                      : { cls: 'done', text: '無効' }
                    : u.remaining > 0
                      ? { cls: 'warn', text: `このままだと ${u.remaining}日 失効` }
                      : { cls: 'ok', text: '使い切り予定' }
              return (
                <tr key={g.id} className={editingId === g.id ? 'editing' : ''}>
                  <td>{formatJP(g.grantDate)}</td>
                  <td>{g.days}日</td>
                  <td>{formatJP(g.expiryDate)}</td>
                  <td>{u.used}日</td>
                  <td>
                    <strong>{u.remaining}日</strong>
                  </td>
                  <td>
                    <span className={`badge ${status.cls}`}>{status.text}</span>
                  </td>
                  <td className="actions">
                    <button className="link" onClick={() => edit(g)}>
                      編集
                    </button>
                    <button className="link danger" onClick={() => remove(g)}>
                      削除
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}

      <form className="grant-form" onSubmit={submit}>
        <label>
          付与日
          <input
            type="date"
            value={grantDate}
            required
            onChange={(e) => {
              setGrantDate(e.target.value)
              if (e.target.value) setExpiryDate(addYears(e.target.value, 2))
            }}
          />
        </label>
        <label>
          付与日数
          <input type="number" min="1" step="1" value={days} required onChange={(e) => setDays(e.target.value)} />
        </label>
        <label>
          無効になる日付
          <input type="date" value={expiryDate} required onChange={(e) => setExpiryDate(e.target.value)} />
        </label>
        <button type="submit" className="primary" disabled={invalid}>
          {editingId ? '更新' : '追加'}
        </button>
        {editingId && (
          <button type="button" onClick={() => reset()}>
            キャンセル
          </button>
        )}
      </form>
      <p className="hint">無効になる日付は付与日の2年後が入ります。この日の当日からは使えません。</p>
    </section>
  )
}

function YearSummary({
  data,
  result,
  fyStart,
  fyEnd,
  now,
}: {
  data: AppData
  result: AllocationResult
  fyStart: ISODate
  fyEnd: ISODate
  now: ISODate
}) {
  const shortages = Object.entries(data.leaves)
    .filter(([d, k]) => d >= fyStart && d <= fyEnd && k === 'paid' && !result.leaves.get(d)?.grantId)
    .map(([d]) => d)
    .sort()
  const nextFyStart = addDays(fyEnd, 1)
  // この年度中（年度末の翌日まで）に無効になる付与の、使われずに残る日数
  const expiring = data.grants
    .filter((g) => g.expiryDate > fyStart && g.expiryDate <= nextFyStart && g.expiryDate > now)
    .map((g) => ({ g, rest: result.grants.get(g.id)!.remaining }))
    .filter((x) => x.rest > 0)
  const lost = expiring.reduce((s, x) => s + x.rest, 0)
  // 年度末日（3/31）の終わり時点の残り。翌日に失効する分も含む
  const endBalance = balanceAtEndOf(data.grants, data.leaves, fyEnd)

  return (
    <div className="summary">
      <span>
        年度末時点の残り <strong>{endBalance}日</strong>
      </span>
      {lost > 0 && (
        <span className="warn-text" title={expiring.map(({ g, rest }) => `${formatJP(g.expiryDate)} に ${rest}日 失効（${grantLabel(g)}）`).join('\n')}>
          {lost}日失効します
        </span>
      )}
      {shortages.length > 0 && (
        <span className="alert" title={shortages.map(formatJP).join('\n')}>
          有給不足 {shortages.length}日
        </span>
      )}
    </div>
  )
}

function Month({
  year,
  month,
  data,
  result,
  now,
  onToggle,
}: {
  year: number
  month: number
  data: AppData
  result: AllocationResult
  now: ISODate
  onToggle: (d: ISODate, kind: LeaveKind) => void
}) {
  const blanks = weekday(toISO(year, month, 1))
  const grantsById = new Map(data.grants.map((g) => [g.id, g]))

  return (
    <div className="month">
      <h3>
        {year}年{month}月
      </h3>
      <div className="grid">
        {'日月火水木金土'.split('').map((w, i) => (
          <div key={w} className={`dow ${i === 0 ? 'sun' : i === 6 ? 'sat' : ''}`}>
            {w}
          </div>
        ))}
        {Array.from({ length: blanks }, (_, i) => (
          <div key={`b${i}`} />
        ))}
        {Array.from({ length: daysInMonth(year, month) }, (_, i) => {
          const date = toISO(year, month, i + 1)
          const w = weekday(date)
          const hol = holidayName(date)
          const kind = data.leaves[date]
          const alloc = result.leaves.get(date)
          const shortage = kind === 'paid' && !alloc?.grantId
          const classes = [
            'day',
            w === 0 || hol ? 'sun' : w === 6 ? 'sat' : '',
            kind ? `kind-${kind}` : '',
            shortage ? 'shortage' : '',
            date === now ? 'today' : '',
            date < now ? 'past' : '',
          ]
          const tips = [formatJP(date)]
          if (hol) tips.push(hol)
          if (kind === 'other') tips.push('有給以外の休み')
          if (alloc?.grantId) tips.push(`有給 ← ${grantLabel(grantsById.get(alloc.grantId)!)}`)
          if (shortage) tips.push('有給 （不足）')
          data.grants.filter((g) => g.grantDate === date).forEach((g) => tips.push(`付与: ${g.days}日`))
          data.grants.filter((g) => g.expiryDate === date).forEach((g) => tips.push(`この日から無効: ${grantLabel(g)}`))
          return (
            <button
              key={date}
              className={classes.filter(Boolean).join(' ')}
              title={tips.join('\n')}
              onClick={() => onToggle(date, 'paid')}
              onContextMenu={(e) => {
                e.preventDefault()
                onToggle(date, 'other')
              }}
            >
              {i + 1}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function Legend() {
  return (
    <div className="legend">
      <span>
        <i className="sw kind-paid" />
        有給
      </span>
      <span>
        <i className="sw kind-other" />
        有給以外の休み
      </span>
      <span>
        <i className="sw shortage" />
        有給不足
      </span>
      <span
        className="hint"
        title="もう一度押すと取り消します。日付にマウスを乗せると、祝日名やどの付与から消化したかを表示します。"
      >
        クリック: 有給 / 右クリック: 有給以外の休み
      </span>
    </div>
  )
}
