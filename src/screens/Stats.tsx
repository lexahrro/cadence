import { useState } from 'react'
import Header from '../components/Header'
import { useSessions } from '../data/hooks'
import { SPORT_LABEL, SPORTS, type Session } from '../data/types'
import { addDays, addMonths, dayKey, formatMonthShort, isoWeek, startOfWeek } from '../lib/dates'
import { formatNum } from '../lib/format'

type Mode = 'week' | 'month'

interface Bucket { label: string; from: string; to: string }

function buckets(mode: Mode, n: number): Bucket[] {
  const now = new Date()
  return Array.from({ length: n }, (_, i) => {
    const k = n - 1 - i
    if (mode === 'week') {
      const s = addDays(startOfWeek(now), -7 * k)
      return { label: `S${isoWeek(s)}`, from: dayKey(s), to: dayKey(addDays(s, 6)) }
    }
    const m = addMonths(now, -k)
    const end = addDays(addMonths(m, 1), -1)
    return { label: formatMonthShort(m), from: dayKey(m), to: dayKey(end) }
  })
}

const inRange = (s: Session, b: Bucket) => s.date >= b.from && s.date <= b.to

export default function Stats() {
  const all = useSessions()
  const [mode, setMode] = useState<Mode>('week')
  const sessions = (all ?? []).filter((s) => s.status === 'done')
  const bs = buckets(mode, mode === 'week' ? 8 : 6)
  const cur = bs[bs.length - 1]
  const prev = bs[bs.length - 2]
  const curList = sessions.filter((s) => inRange(s, cur))
  const prevList = sessions.filter((s) => inRange(s, prev))
  const series = bs.map((b) => SPORTS.map((sp) => sessions.filter((s) => s.sport === sp && inRange(s, b)).length))
  const max = Math.max(1, ...series.map((c) => c.reduce((a, b) => a + b, 0)))
  const km = curList.filter((s) => s.sport === 'run').reduce((a, s) => a + (s.distanceKm ?? 0), 0)
  const diff = curList.length - prevList.length
  const vert = curList.reduce((a, s) => a + (s.sport === 'ski' ? s.ski?.verticalM ?? 0 : 0), 0)

  return (
    <>
      <Header
        title="Stats"
        right={
          <div className="seg">
            <button className={mode === 'week' ? 'on' : ''} onClick={() => setMode('week')}>Semaine</button>
            <button className={mode === 'month' ? 'on' : ''} onClick={() => setMode('month')}>Mois</button>
          </div>
        }
      />

      <div className="card">
        <div className="muted small">{mode === 'week' ? 'Cette semaine' : 'Ce mois-ci'}</div>
        <div className="row" style={{ alignItems: 'baseline', gap: 10, marginTop: 4 }}>
          <span className="num" style={{ fontSize: 40, fontWeight: 650, letterSpacing: '-0.03em' }}>{curList.length}</span>
          <span className="muted">séance{curList.length > 1 ? 's' : ''}</span>
          <span className="grow" />
          <span className="small num" style={{ color: diff > 0 ? 'var(--accent)' : 'var(--muted)' }}>
            {diff > 0 ? '+' : ''}{diff} vs {mode === 'week' ? 'sem. dernière' : 'mois dernier'}
          </span>
        </div>
      </div>

      <div className="kpis four" style={{ marginTop: 10 }}>
        {SPORTS.map((sp) => (
          <div className="kpi" key={sp}>
            <div className="v">{curList.filter((s) => s.sport === sp).length}</div>
            <div className="l"><span className={`dot ${sp}`} />{SPORT_LABEL[sp]}</div>
          </div>
        ))}
      </div>
      {km > 0 && <div className="muted small num" style={{ marginTop: 8 }}>{formatNum(Math.round(km * 10) / 10)} km courus {mode === 'week' ? 'cette semaine' : 'ce mois-ci'}</div>}
      {vert > 0 && <div className="muted small num" style={{ marginTop: 4 }}>{Math.round(vert).toLocaleString('fr-FR')} m de dénivelé skié {mode === 'week' ? 'cette semaine' : 'ce mois-ci'}</div>}

      <h2 className="section">{mode === 'week' ? '8 dernières semaines' : '6 derniers mois'}</h2>
      <div className="card">
        <div className="bars">
          {bs.map((b, i) => {
            const total = series[i].reduce((a, c) => a + c, 0)
            return (
              <div className="bar-col" key={b.from}>
                <div className="tot">{total || ''}</div>
                <div className="bar-stack">
                  {SPORTS.map((sp, j) =>
                    series[i][j] ? <div key={sp} style={{ height: `${(series[i][j] / max) * 100}%`, background: `var(--${sp})` }} /> : null,
                  )}
                </div>
                <div className="lbl" style={i === bs.length - 1 ? { color: 'var(--text)' } : undefined}>{b.label}</div>
              </div>
            )
          })}
        </div>
        <div className="legend">
          {SPORTS.map((sp) => <span key={sp}><span className={`dot ${sp}`} />{SPORT_LABEL[sp]}</span>)}
        </div>
      </div>

      <h2 className="section">Total</h2>
      <div className="kpis four">
        {SPORTS.map((sp) => (
          <div className="kpi" key={sp}>
            <div className="v">{sessions.filter((s) => s.sport === sp).length}</div>
            <div className="l"><span className={`dot ${sp}`} />{SPORT_LABEL[sp]}</div>
          </div>
        ))}
      </div>
      <div className="muted small" style={{ marginTop: 8 }}>{sessions.length} séance{sessions.length > 1 ? 's' : ''} au total</div>
    </>
  )
}
