import { useState } from 'react'
import type { Session, SkiStats } from '../data/types'
import { todayKey } from '../lib/dates'
import { durationToInput, formatNum, formatPace, parseDuration, parseHoursMin, parseNum } from '../lib/format'

export interface FormValues { date: string; durationMin: number | null; distanceKm: number | null; note: string; startedAt?: number | null; ski?: SkiStats }

/**
 * Formulaire course / tennis / ski (création et modification), et muscu saisie après coup
 * (date, heure, durée, note : sans exercices).
 */
export default function SessionForm({ sport, initial, initialDate, submitLabel, onSubmit }: {
  sport: 'run' | 'tennis' | 'workout' | 'ski'
  initial?: Session
  /** Date proposée à la création (ex. jour choisi dans le calendrier) */
  initialDate?: string
  submitLabel: string
  onSubmit: (v: FormValues) => void
}) {
  const [date, setDate] = useState(initial?.date ?? initialDate ?? todayKey())
  const [time, setTime] = useState('')
  const [duration, setDuration] = useState(durationToInput(initial?.durationMin ?? null))
  const [distance, setDistance] = useState(initial?.distanceKm != null ? formatNum(initial.distanceKm) : '')
  const [note, setNote] = useState(initial?.note ?? '')
  const sk = initial?.ski
  const [resort, setResort] = useState(sk?.resort ?? '')
  const [runs, setRuns] = useState(sk?.runs != null ? String(sk.runs) : '')
  const [vertical, setVertical] = useState(sk?.verticalM != null ? String(sk.verticalM) : '')
  const [topSpeed, setTopSpeed] = useState(sk?.topSpeedKmh != null ? formatNum(sk.topSpeedKmh) : '')

  const durationMin = sport === 'run' ? parseDuration(duration) : parseHoursMin(duration)
  const distanceKm = parseNum(distance)
  const valid = !!date && (sport !== 'run' || (distanceKm != null && distanceKm > 0 && durationMin != null && durationMin > 0))

  const submit = () => {
    const v: FormValues = { date, durationMin, distanceKm: sport === 'run' || sport === 'ski' ? distanceKm : null, note: note.trim() }
    if (sport === 'workout') v.startedAt = startOf(date, time)
    if (sport === 'ski') {
      const int = (x: string) => { const n = parseNum(x); return n == null ? null : Math.round(n) }
      v.ski = { resort: resort.trim(), runs: int(runs), verticalM: int(vertical), topSpeedKmh: parseNum(topSpeed) }
    }
    onSubmit(v)
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); if (valid) submit() }}>
      {sport === 'workout' ? (
        <div className="grid2">
          <label className="field">
            <span>Date</span>
            <input className="input" type="date" value={date} max={todayKey()} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label className="field">
            <span>Heure (facultatif)</span>
            <input className="input num" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </label>
        </div>
      ) : (
        <label className="field">
          <span>Date</span>
          <input className="input" type="date" value={date} max={todayKey()} onChange={(e) => setDate(e.target.value)} />
        </label>
      )}

      {sport === 'run' ? (
        <div className="grid2" style={{ marginTop: 14 }}>
          <label className="field">
            <span>Distance (km)</span>
            <input className="input num" inputMode="decimal" placeholder="10" value={distance} onChange={(e) => setDistance(e.target.value)} />
          </label>
          <label className="field">
            <span>Durée (h:mm:ss)</span>
            <input className="input num" inputMode="numeric" placeholder="52:30" value={duration} onChange={(e) => setDuration(e.target.value)} />
          </label>
        </div>
      ) : (
        <label className="field" style={sport === 'workout' ? { marginTop: 14 } : undefined}>
          <span>Durée (minutes ou h:mm)</span>
          <input className="input num" inputMode="numeric" placeholder="90" value={duration} onChange={(e) => setDuration(e.target.value)} />
        </label>
      )}

      {sport === 'ski' && (
        <>
          <label className="field" style={{ marginTop: 14 }}>
            <span>Station</span>
            <input className="input" placeholder="Paradiski" value={resort} onChange={(e) => setResort(e.target.value)} />
          </label>
          <div className="grid2" style={{ marginTop: 14 }}>
            <label className="field">
              <span>Descentes</span>
              <input className="input num" inputMode="numeric" placeholder="15" value={runs} onChange={(e) => setRuns(e.target.value)} />
            </label>
            <label className="field">
              <span>Dénivelé (m)</span>
              <input className="input num" inputMode="numeric" placeholder="6000" value={vertical} onChange={(e) => setVertical(e.target.value)} />
            </label>
          </div>
          <div className="grid2" style={{ marginTop: 14 }}>
            <label className="field">
              <span>Distance (km)</span>
              <input className="input num" inputMode="decimal" placeholder="35" value={distance} onChange={(e) => setDistance(e.target.value)} />
            </label>
            <label className="field">
              <span>Vitesse max (km/h)</span>
              <input className="input num" inputMode="decimal" placeholder="85" value={topSpeed} onChange={(e) => setTopSpeed(e.target.value)} />
            </label>
          </div>
        </>
      )}

      {sport === 'run' && (
        <div className="computed">
          <span className="muted">Allure</span>
          <strong className="num">{formatPace(distanceKm, durationMin)}</strong>
        </div>
      )}

      <label className="field" style={{ marginTop: 14 }}>
        <span>{sport === 'tennis' || sport === 'ski' ? 'Ressenti' : 'Note'}</span>
        <textarea className="input" placeholder={sport === 'tennis' || sport === 'ski' ? 'Comment ça s’est passé…' : sport === 'workout' ? 'Ce que tu as travaillé…' : 'Parcours, sensations…'} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>

      <button className="btn primary block" style={{ marginTop: 20 }} disabled={!valid}>{submitLabel}</button>
    </form>
  )
}

/** Horodatage local de début (date + heure), ou null sans heure. */
function startOf(date: string, time: string): number | null {
  if (!date || !/^\d{1,2}:\d{2}$/.test(time)) return null
  const [y, m, d] = date.split('-').map(Number)
  const [hh, mm] = time.split(':').map(Number)
  return new Date(y, m - 1, d, hh, mm).getTime()
}
