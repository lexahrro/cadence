import { useEffect, useState } from 'react'
import MoveButtons, { type Reorder } from './MoveButtons'
import { addSet, deleteSet, lastSetOf, setBodyweight, updateSet } from '../data/repo'
import type { BlockTimer, Exercise, WorkoutSet } from '../data/types'
import BlockClock from './BlockClock'
import { formatLoad, formatNum, formatRest } from '../lib/format'
import { IconCheck, IconX } from './Icons'
import Stepper from './Stepper'

export const RESTS = [60, 90, 120, 180]
export const RPES = [6, 7, 8, 9, 10]

export interface Entry { reps: number; weight: number; restSec: number; rpe: number | null }
export const DEFAULT: Entry = { reps: 10, weight: 0, restSec: 90, rpe: null }
export const toEntry = (s: WorkoutSet): Entry => ({ reps: s.reps, weight: s.weight, restSec: s.restSec, rpe: s.rpe })

export function SetLine({ s, i, bodyweight, onTap, onDelete, editing }: { s: WorkoutSet; i: number; bodyweight?: boolean; onTap?: () => void; onDelete?: () => void; editing?: boolean }) {
  return (
    <div className="set-row" style={editing ? { color: 'var(--accent)' } : undefined}>
      <span className="i">{i + 1}</span>
      <div onClick={onTap} style={{ cursor: onTap ? 'pointer' : undefined }}>
        <strong>{s.reps}</strong> × <strong>{formatLoad(s.weight, bodyweight)}</strong>
        <span className="meta"> · repos {formatRest(s.restSec)}{s.rpe != null && ` · RPE ${formatNum(s.rpe)}`}</span>
      </div>
      {onDelete && <button aria-label="Supprimer la série" onClick={onDelete}><IconX /></button>}
    </div>
  )
}

export default function ExerciseBlock({
  sessionId, exercise, sets, open, onOpen, onLogged, onRemove, timer, reorder,
}: {
  sessionId: string
  exercise: Exercise
  sets: WorkoutSet[]
  open: boolean
  onOpen: () => void
  onLogged: (restSec: number) => void
  onRemove: () => void
  timer?: BlockTimer
  reorder?: Reorder
}) {
  const [entry, setEntry] = useState<Entry | null>(null)
  const [editId, setEditId] = useState<string | null>(null)

  // Préremplissage : dernière série de cette séance, sinon dernière série connue de l'exercice.
  useEffect(() => {
    if (entry) return
    const last = sets[sets.length - 1]
    if (last) setEntry(toEntry(last))
    else lastSetOf(exercise.id).then((s) => setEntry(s ? toEntry(s) : DEFAULT))
  }, [sets, entry, exercise.id])

  const e = entry ?? DEFAULT
  const patch = (p: Partial<Entry>) => setEntry({ ...e, ...p })

  const validate = async () => {
    if (editId) {
      await updateSet(editId, e)
      setEditId(null)
      const last = sets[sets.length - 1]
      if (last && last.id !== editId) setEntry(toEntry(last))
      return
    }
    await addSet({ sessionId, exerciseId: exercise.id, ...e, doneAt: Date.now() })
    onLogged(e.restSec)
  }

  return (
    <div className="ex-card">
      <div className="ex-head">
        <h3 onClick={onOpen} style={{ cursor: 'pointer' }}>{exercise.name}</h3>
        <div className="ex-side">
          {reorder && <MoveButtons {...reorder} />}
          {sets.length === 0 ? (
            <button className="btn sm ghost" onClick={onRemove}>Retirer</button>
          ) : (
            <div style={{ textAlign: 'right', flex: 'none' }}>
              <BlockClock timer={timer} />
              <span className="muted small num">{sets.length} série{sets.length > 1 ? 's' : ''}</span>
            </div>
          )}
        </div>
      </div>

      {sets.map((s, i) => (
        <SetLine
          key={s.id}
          s={s}
          i={i}
          bodyweight={exercise.bodyweight}
          editing={editId === s.id}
          onTap={() => { onOpen(); setEditId(s.id); setEntry(toEntry(s)) }}
          onDelete={() => { if (editId === s.id) setEditId(null); deleteSet(s.id) }}
        />
      ))}

      {open ? (
        <div className="entry">
          <div className="steppers">
            <Stepper value={e.reps} step={1} unit="reps" onChange={(reps) => patch({ reps })} />
            <Stepper value={e.weight} step={exercise.bodyweight ? 5 : 2.5} unit={exercise.bodyweight ? 'lest kg' : 'kg'} onChange={(weight) => patch({ weight })} />
          </div>
          <div className="opts">
            <button className={`chip ${exercise.bodyweight ? 'on' : ''}`} onClick={() => setBodyweight(exercise.id, !exercise.bodyweight)}>Poids de corps</button>
          </div>
          <div className="opts">
            <span className="muted small" style={{ width: 44 }}>Repos</span>
            {RESTS.map((r) => (
              <button key={r} className={`chip ${e.restSec === r ? 'on' : ''}`} onClick={() => patch({ restSec: r })}>{formatRest(r)}</button>
            ))}
            {!RESTS.includes(e.restSec) && <button className="chip on">{formatRest(e.restSec)}</button>}
          </div>
          <div className="opts">
            <span className="muted small" style={{ width: 44 }}>RPE</span>
            {RPES.map((r) => (
              <button key={r} className={`chip ${e.rpe === r ? 'on' : ''}`} onClick={() => patch({ rpe: e.rpe === r ? null : r })}>{r}</button>
            ))}
          </div>
          <div className="row validate">
            {editId && <button className="btn" onClick={() => { setEditId(null); setEntry(null) }}>Annuler</button>}
            <button className="btn primary grow" onClick={validate}>
              <IconCheck /> {editId ? 'Modifier la série' : `Valider la série ${sets.length + 1}`}
            </button>
          </div>
        </div>
      ) : (
        <button className="btn sm block" style={{ marginTop: 10 }} onClick={onOpen}>+ Série</button>
      )}
    </div>
  )
}
