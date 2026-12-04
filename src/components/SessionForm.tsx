import { useState } from 'react'
import type { Session } from '../data/types'
import { todayKey } from '../lib/dates'
import { durationToInput, formatNum, formatPace, parseDuration, parseNum } from '../lib/format'

export interface FormValues { date: string; durationMin: number | null; distanceKm: number | null; note: string }

/** Formulaire course / tennis (création et modification). */
export default function SessionForm({ sport, initial, submitLabel, onSubmit }: {
  sport: 'run' | 'tennis'
  initial?: Session
  submitLabel: string
  onSubmit: (v: FormValues) => void
}) {
  const [date, setDate] = useState(initial?.date ?? todayKey())
  const [duration, setDuration] = useState(durationToInput(initial?.durationMin ?? null))
  const [distance, setDistance] = useState(initial?.distanceKm != null ? formatNum(initial.distanceKm) : '')
  const [note, setNote] = useState(initial?.note ?? '')

  const durationMin = parseDuration(duration)
  const distanceKm = parseNum(distance)
  const valid = !!date && (sport === 'tennis' || (distanceKm != null && distanceKm > 0 && durationMin != null && durationMin > 0))

  return (
    <form onSubmit={(e) => { e.preventDefault(); if (valid) onSubmit({ date, durationMin, distanceKm: sport === 'run' ? distanceKm : null, note: note.trim() }) }}>
      <label className="field">
        <span>Date</span>
        <input className="input" type="date" value={date} max={todayKey()} onChange={(e) => setDate(e.target.value)} />
      </label>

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
        <label className="field">
          <span>Durée (minutes ou h:mm)</span>
          <input className="input num" inputMode="numeric" placeholder="90" value={duration} onChange={(e) => setDuration(e.target.value)} />
        </label>
      )}

      {sport === 'run' && (
        <div className="computed">
          <span className="muted">Allure</span>
          <strong className="num">{formatPace(distanceKm, durationMin)}</strong>
        </div>
      )}

      <label className="field" style={{ marginTop: 14 }}>
        <span>{sport === 'tennis' ? 'Ressenti' : 'Note'}</span>
        <textarea className="input" placeholder={sport === 'tennis' ? 'Comment ça s’est passé…' : 'Parcours, sensations…'} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>

      <button className="btn primary block" style={{ marginTop: 20 }} disabled={!valid}>{submitLabel}</button>
    </form>
  )
}
