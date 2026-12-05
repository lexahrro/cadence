import { useEffect, useState } from 'react'
import MoveButtons, { type Reorder } from './MoveButtons'
import { addRound, deleteSets, lastSetOf, setBodyweight } from '../data/repo'
import { blockLabel, type BlockTimer, type Exercise, type WorkoutSet } from '../data/types'
import BlockClock from './BlockClock'
import { formatLoad, formatNum, formatRest } from '../lib/format'
import { DEFAULT, RESTS, RPES, toEntry, type Entry } from './ExerciseBlock'
import { IconCheck, IconX } from './Icons'
import Stepper from './Stepper'

const letter = (i: number) => String.fromCharCode(65 + i)

/** Séries d'un bloc regroupées par tour : le tour n = la n-ième série de chaque exercice. */
export function toRounds(exercises: Exercise[], sets: WorkoutSet[]) {
  const per = exercises.map((ex) => sets.filter((s) => s.exerciseId === ex.id))
  const n = Math.max(0, ...per.map((l) => l.length))
  return Array.from({ length: n }, (_, r) => per.map((l) => l[r] as WorkoutSet | undefined))
}

export function RoundLine({ round, i, exercises, onDelete }: { round: (WorkoutSet | undefined)[]; i: number; exercises: Exercise[]; onDelete?: () => void }) {
  const first = round.find(Boolean)
  return (
    <div className="set-row" style={{ alignItems: 'start' }}>
      <span className="i" style={{ paddingTop: 2 }}>{i + 1}</span>
      <div>
        {round.map((s, j) => (
          <div key={j}>
            <span className="muted small">{letter(j)} </span>
            {s ? <><strong>{s.reps}</strong> × {formatLoad(s.weight, exercises[j].bodyweight)}</> : <span className="muted">—</span>}
            <span className="meta"> · {exercises[j].name}</span>
          </div>
        ))}
        {first && <div className="meta">repos {formatRest(first.restSec)}{first.rpe != null && ` · RPE ${formatNum(first.rpe)}`}</div>}
      </div>
      {onDelete && <button aria-label="Supprimer le tour" onClick={onDelete}><IconX /></button>}
    </div>
  )
}

export default function SupersetBlock({ sessionId, exercises, sets, open, onOpen, onLogged, onRemove, timer, reorder }: {
  sessionId: string
  exercises: Exercise[]
  sets: WorkoutSet[]
  open: boolean
  onOpen: () => void
  onLogged: (restSec: number) => void
  onRemove: () => void
  timer?: BlockTimer
  reorder?: Reorder
}) {
  const [entries, setEntries] = useState<Entry[] | null>(null)
  const [restSec, setRestSec] = useState(90)
  const [rpe, setRpe] = useState<number | null>(null)
  const rounds = toRounds(exercises, sets)
  const ids = exercises.map((e) => e.id).join()

  // Préremplissage par exercice : dernière série de la séance, sinon historique.
  useEffect(() => {
    if (entries) return
    Promise.all(
      exercises.map(async (ex) => {
        const inSession = sets.filter((s) => s.exerciseId === ex.id).at(-1)
        return inSession ?? (await lastSetOf(ex.id))
      }),
    ).then((last) => {
      setEntries(last.map((s) => (s ? toEntry(s) : DEFAULT)))
      const ref = last.find(Boolean)
      if (ref) { setRestSec(ref.restSec); setRpe(ref.rpe) }
    })
  }, [ids, entries])

  const es = entries ?? exercises.map(() => DEFAULT)
  const patch = (i: number, p: Partial<Entry>) => setEntries(es.map((e, j) => (j === i ? { ...e, ...p } : e)))

  const validate = async () => {
    await addRound(sessionId, exercises.map((ex, i) => ({ exerciseId: ex.id, reps: es[i].reps, weight: es[i].weight, restSec, rpe })))
    onLogged(restSec)
  }

  return (
    <div className="ex-card">
      <div className="ex-head">
        <div onClick={onOpen} style={{ cursor: 'pointer', minWidth: 0 }}>
          <div className="small" style={{ color: 'var(--accent)', fontWeight: 600 }}>{blockLabel(exercises.length)}</div>
          <h3 className="ellipsis">{exercises.map((e) => e.name).join(' + ')}</h3>
        </div>
        <div className="ex-side">
          {reorder && <MoveButtons {...reorder} />}
          {rounds.length === 0 ? (
            <button className="btn sm ghost" onClick={onRemove}>Retirer</button>
          ) : (
            <div style={{ textAlign: 'right', flex: 'none' }}>
              <BlockClock timer={timer} />
              <span className="muted small num">{rounds.length} tour{rounds.length > 1 ? 's' : ''}</span>
            </div>
          )}
        </div>
      </div>

      {rounds.map((r, i) => (
        <RoundLine key={i} round={r} i={i} exercises={exercises} onDelete={() => deleteSets(r.filter((s): s is WorkoutSet => !!s).map((s) => s.id))} />
      ))}

      {open ? (
        <div className="entry">
          {exercises.map((ex, i) => (
            <div key={ex.id} style={{ marginTop: i ? 12 : 0 }}>
              <div className="row between" style={{ marginBottom: 6 }}>
                <span className="small ellipsis"><span className="muted">{letter(i)}.</span> {ex.name}</span>
                <button className={`chip ${ex.bodyweight ? 'on' : ''}`} style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => setBodyweight(ex.id, !ex.bodyweight)}>PDC</button>
              </div>
              <div className="steppers">
                <Stepper value={es[i].reps} step={1} unit="reps" onChange={(reps) => patch(i, { reps })} />
                <Stepper value={es[i].weight} step={ex.bodyweight ? 5 : 2.5} unit={ex.bodyweight ? 'lest kg' : 'kg'} onChange={(weight) => patch(i, { weight })} />
              </div>
            </div>
          ))}
          <div className="opts" style={{ marginTop: 12 }}>
            <span className="muted small" style={{ width: 44 }}>Repos</span>
            {RESTS.map((r) => (
              <button key={r} className={`chip ${restSec === r ? 'on' : ''}`} onClick={() => setRestSec(r)}>{formatRest(r)}</button>
            ))}
            {!RESTS.includes(restSec) && <button className="chip on">{formatRest(restSec)}</button>}
          </div>
          <div className="opts">
            <span className="muted small" style={{ width: 44 }}>RPE</span>
            {RPES.map((r) => (
              <button key={r} className={`chip ${rpe === r ? 'on' : ''}`} onClick={() => setRpe(rpe === r ? null : r)}>{r}</button>
            ))}
          </div>
          <button className="btn primary block validate" onClick={validate}>
            <IconCheck /> Valider le tour {rounds.length + 1}
          </button>
        </div>
      ) : (
        <button className="btn sm block" style={{ marginTop: 10 }} onClick={onOpen}>+ Tour</button>
      )}
    </div>
  )
}
