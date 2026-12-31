import { useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { SetLine } from '../components/ExerciseBlock'
import Header from '../components/Header'
import SessionForm from '../components/SessionForm'
import Sheet from '../components/Sheet'
import { db } from '../data/db'
import { sessionTitle, useActiveWorkout, useAllExercises, useTemplates } from '../data/hooks'
import { deleteSession, deleteSet, deleteSets, resumeWorkout, saveTemplate, setsOfSession, updateSession } from '../data/repo'
import { blockKey, blockLabel, describeBlocks, flatIds, SPORT_LABEL, type Block, type Exercise, type Session, type WorkoutSet } from '../data/types'
import { RoundLine, toRounds } from '../components/SupersetBlock'
import { formatLong } from '../lib/dates'
import { durationToInput, formatDuration, formatNum, formatVertical, parseHoursMin } from '../lib/format'
import { guard } from '../lib/guard'
import { useConfirm } from '../components/Confirm'
import BlockClock from '../components/BlockClock'

export default function SessionView() {
  const { id } = useParams()
  const nav = useNavigate()
  const ask = useConfirm()
  const session = useLiveQuery(async () => (await db.sessions.get(id!)) ?? null, [id])
  const templates = useTemplates()
  const active = useActiveWorkout()

  if (session === null || session?.deletedAt) return <Navigate to="/" replace />
  if (session?.status === 'active') return <Navigate to="/workout" replace />
  if (!session) return null

  const remove = async () => {
    if (!(await ask('Supprimer cette séance ?', 'Supprimer'))) return
    await guard(deleteSession(session.id), 'supprimer')
    nav(-1)
  }

  if (session.sport !== 'workout') {
    return (
      <>
        <Header title={SPORT_LABEL[session.sport] ?? 'Séance'} sub={formatLong(session.date)} back />
        {session.sport === 'ski' && <SkiKpis s={session} />}
        <SessionForm
          sport={session.sport}
          initial={session}
          submitLabel="Enregistrer les modifications"
          onSubmit={async (v) => { await guard(updateSession(session.id, v), 'modifier'); nav(-1) }}
        />
        <button className="btn danger block" style={{ marginTop: 8 }} onClick={remove}>Supprimer la séance</button>
      </>
    )
  }

  return (
    <>
      <Header title={sessionTitle(session, templates) ?? 'Muscu'} sub={formatLong(session.date)} back />
      <WorkoutDetail session={session} />
      <button className="btn block" style={{ marginTop: 12 }} disabled={active !== null} onClick={async () => {
        if (await guard(resumeWorkout(session.id), 'reprendre')) nav('/workout', { replace: true })
      }}>Reprendre la séance</button>
      {active && <p className="muted small" style={{ margin: '8px 2px 0' }}>Une autre séance est en cours : terminez-la avant de reprendre celle-ci.</p>}
      <button className="btn danger block" style={{ marginTop: 8 }} onClick={remove}>Supprimer la séance</button>
    </>
  )
}

function SkiKpis({ s }: { s: Session }) {
  const k = s.ski
  const items: [string, string][] = [
    ['durée', formatDuration(s.durationMin)],
    ['descentes', k?.runs != null ? String(k.runs) : '—'],
    ['dénivelé', k?.verticalM != null ? formatVertical(k.verticalM) : '—'],
    ['distance', s.distanceKm != null ? `${formatNum(Math.round(s.distanceKm * 10) / 10)} km` : '—'],
    ['vitesse max', k?.topSpeedKmh != null ? `${formatNum(Math.round(k.topSpeedKmh))} km/h` : '—'],
  ]
  return (
    <div className="kpis" style={{ marginBottom: 14 }}>
      {items.map(([l, v]) => <div className="kpi" key={l}><div className="v" style={{ fontSize: 20 }}>{v}</div><div className="l">{l}</div></div>)}
    </div>
  )
}

function WorkoutDetail({ session }: { session: Session }) {
  const exercises = useAllExercises()
  const ask = useConfirm()
  const sets = useLiveQuery(() => setsOfSession(session.id), [session.id])
  const [saving, setSaving] = useState(false)
  const [name, setName] = useState('')
  const [date, setDate] = useState(session.date)
  const [duration, setDuration] = useState(durationToInput(session.durationMin))
  const [note, setNote] = useState(session.note)
  const [saved, setSaved] = useState(false)

  if (!exercises || !sets) return null
  const byId = new Map(exercises.map((e) => [e.id, e]))
  // Blocs de la séance + exercices orphelins (séries sans bloc)
  const inBlocks = new Set(flatIds(session.blocks))
  const blocks: Block[] = [...session.blocks, ...[...new Set(sets.map((s) => s.exerciseId))].filter((id) => !inBlocks.has(id)).map((id) => [id])]
  const names = new Map(exercises.map((e) => [e.id, e.name]))
  const volume = sets.reduce((a, s) => a + s.reps * s.weight, 0)

  const dirty = date !== session.date || note !== session.note || parseHoursMin(duration) !== session.durationMin

  return (
    <>
      <div className="kpis">
        <div className="kpi"><div className="v">{formatDuration(session.durationMin)}</div><div className="l">durée</div></div>
        <div className="kpi"><div className="v">{sets.length}</div><div className="l">séries</div></div>
        {volume > 0 ? (
          <div className="kpi"><div className="v">{volume >= 1000 ? `${formatNum(Math.round(volume / 100) / 10)} t` : `${formatNum(volume)} kg`}</div><div className="l">volume</div></div>
        ) : (
          <div className="kpi"><div className="v">{sets.reduce((a, s) => a + s.reps, 0)}</div><div className="l">reps</div></div>
        )}
      </div>

      {blocks.map((block) => {
        const exs = block.map((id) => byId.get(id) ?? ({ id, name: 'Exercice supprimé' } as Exercise))
        const list = sets.filter((s) => block.includes(s.exerciseId))
        const timer = session.blockTimers?.[blockKey(block)]
        if (exs.length > 1) {
          return (
            <div className="ex-card" key={block.join('+')} style={{ marginTop: 12 }}>
              <div className="small" style={{ color: 'var(--accent)', fontWeight: 600 }}>{blockLabel(exs.length)}</div>
              <div className="ex-head"><h3>{exs.map((e) => e.name).join(' + ')}</h3><BlockClock timer={timer} /></div>
              {list.length === 0 && <div className="muted small">Aucun tour</div>}
              {toRounds(exs, list).map((r, i) => (
                <RoundLine key={i} round={r} i={i} exercises={exs} onDelete={async () => (await ask('Supprimer ce tour ?', 'Supprimer')) && deleteSets(r.filter((x): x is WorkoutSet => !!x).map((x) => x.id))} />
              ))}
            </div>
          )
        }
        return (
          <div className="ex-card" key={block[0]} style={{ marginTop: 12 }}>
            <div className="ex-head"><h3>{exs[0].name}</h3><BlockClock timer={timer} /></div>
            {list.length === 0 && <div className="muted small">Aucune série</div>}
            {list.map((s, i) => <SetLine key={s.id} s={s} i={i} bodyweight={exs[0].bodyweight} onDelete={async () => (await ask('Supprimer cette série ?', 'Supprimer')) && deleteSet(s.id)} />)}
          </div>
        )
      })}

      <h2 className="section">Détails</h2>
      <div className="grid2">
        <label className="field"><span>Date</span><input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <label className="field"><span>Durée (min ou h:mm)</span><input className="input num" inputMode="numeric" value={duration} onChange={(e) => setDuration(e.target.value)} /></label>
      </div>
      <label className="field" style={{ marginTop: 14 }}><span>Note</span><textarea className="input" value={note} onChange={(e) => setNote(e.target.value)} /></label>
      {dirty && (
        <button className="btn primary block" style={{ marginTop: 12 }} onClick={async () => {
          await updateSession(session.id, { date, note: note.trim(), durationMin: parseHoursMin(duration) })
        }}>Enregistrer les modifications</button>
      )}

      {blocks.length > 0 && (
        <button className="btn block" style={{ marginTop: 12 }} disabled={saved} onClick={() => setSaving(true)}>
          {saved ? 'Modèle enregistré' : 'Enregistrer comme modèle'}
        </button>
      )}

      {saving && (
        <Sheet title="Nouveau modèle" onClose={() => setSaving(false)}>
          <form onSubmit={async (e) => {
            e.preventDefault()
            if (!name.trim()) return
            await guard(saveTemplate({ name: name.trim(), blocks }), 'enregistrer modèle')
            setSaving(false)
            setSaved(true)
          }}>
            <input className="input" autoFocus placeholder="Nom du modèle (ex. Push)" value={name} onChange={(e) => setName(e.target.value)} />
            <div className="muted small" style={{ margin: '10px 2px 16px' }}>{describeBlocks(blocks, names)}</div>
            <button className="btn primary block" disabled={!name.trim()}>Enregistrer</button>
          </form>
        </Sheet>
      )}
    </>
  )
}
