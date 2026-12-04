import { useState } from 'react'
import Header from '../components/Header'
import SessionItem from '../components/SessionItem'
import { sessionTitle, useSessions, useSetCounts, useTemplates } from '../data/hooks'
import { SPORT_LABEL, type Session, type Sport } from '../data/types'
import { addDays, addMonths, dayKey, formatLong, formatMonth, monthKey, startOfWeek, todayKey } from '../lib/dates'

const DOW = ['L', 'M', 'M', 'J', 'V', 'S', 'D']
const SPORTS: Sport[] = ['workout', 'run', 'tennis']

export default function Calendar() {
  const sessions = useSessions()
  const templates = useTemplates()
  const counts = useSetCounts()
  const [month, setMonth] = useState(() => addMonths(new Date(), 0))
  const [sel, setSel] = useState<string | null>(todayKey())

  const byDay = new Map<string, Session[]>()
  for (const s of sessions ?? []) {
    if (!byDay.has(s.date)) byDay.set(s.date, [])
    byDay.get(s.date)!.push(s)
  }

  const first = startOfWeek(month)
  const days = Array.from({ length: 42 }, (_, i) => addDays(first, i))
  const weeks = days[35].getMonth() !== month.getMonth() ? days.slice(0, 35) : days
  const mk = monthKey(month)
  const inMonth = (sessions ?? []).filter((s) => s.date.startsWith(mk))
  const today = todayKey()
  const selList = sel ? byDay.get(sel) ?? [] : []

  return (
    <>
      <Header
        title={formatMonth(month)}
        sub={`${inMonth.length} séance${inMonth.length > 1 ? 's' : ''}`}
        right={
          <div className="row" style={{ gap: 6 }}>
            <button className="icon-btn" aria-label="Mois précédent" onClick={() => setMonth(addMonths(month, -1))}>‹</button>
            <button className="icon-btn" aria-label="Mois suivant" onClick={() => setMonth(addMonths(month, 1))}>›</button>
          </div>
        }
      />

      <div className="card">
        <div className="cal">
          {DOW.map((d, i) => <div className="dow" key={i}>{d}</div>)}
          {weeks.map((d) => {
            const k = dayKey(d)
            const list = byDay.get(k) ?? []
            const sports = SPORTS.filter((sp) => list.some((s) => s.sport === sp))
            const cls = ['day', d.getMonth() !== month.getMonth() && 'other', list.length && 'has', k === today && 'today', k === sel && 'sel'].filter(Boolean).join(' ')
            return (
              <button key={k} className={cls} onClick={() => setSel(k)}>
                {d.getDate()}
                <span className="dots">{sports.map((sp) => <span key={sp} className={`dot ${sp}`} />)}</span>
              </button>
            )
          })}
        </div>
        <div className="legend">
          {SPORTS.map((sp) => (
            <span key={sp}><span className={`dot ${sp}`} />{SPORT_LABEL[sp]} <span className="num">{inMonth.filter((s) => s.sport === sp).length}</span></span>
          ))}
        </div>
      </div>

      {sel && (
        <>
          <h2 className="section">{formatLong(sel)}</h2>
          {selList.length === 0 && <div className="empty">Repos.</div>}
          {selList.map((s) => <SessionItem key={s.id} s={s} showDate={false} title={sessionTitle(s, templates)} setCount={counts?.get(s.id) ?? 0} />)}
        </>
      )}
    </>
  )
}
