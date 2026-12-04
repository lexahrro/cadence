import { useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { SetLine } from '../components/ExerciseBlock'
import Header from '../components/Header'
import SessionForm from '../components/SessionForm'
import Sheet from '../components/Sheet'
import { db } from '../data/db'
import { sessionTitle, useExercises, useTemplates } from '../data/hooks'
import { deleteSession, deleteSet, saveTemplate, setsOfSession, updateSession } from '../data/repo'
import { SPORT_LABEL, type Session } from '../data/types'
import { formatLong } from '../lib/dates'
import { durationToInput, formatDuration, formatNum, parseDuration } from '../lib/format'

export default function SessionView() {
  const { id } = useParams()
  const nav = useNavigate()
  const session = useLiveQuery(async () => (await db.sessions.get(id!)) ?? null, [id])
  const templates = useTemplates()

  if (session === null || session?.deletedAt) return <Navigate to="/" replace />
  if (session?.status === 'active') return <Navigate to="/workout" replace />
  if (!session) return null

  const remove = async () => {
    if (!confirm('Supprimer cette séance ?')) return
    await deleteSession(session.id)
    nav(-1)
  }

  if (session.sport !== 'workout') {
    return (
      <>
        <Header title={SPORT_LABEL[session.sport]} sub={formatLong(session.date)} back />
        <SessionForm
          sport={session.sport}
          initial={session}
          submitLabel="Enregistrer les modifications"
          onSubmit={async (v) => { await updateSession(session.id, v); nav(-1) }}
        />
        <button className="btn danger block" style={{ marginTop: 8 }} onClick={remove}>Supprimer la séance</button>
      </>
    )
  }

  return (
    <>
      <Header title={sessionTitle(session, templates) ?? 'Muscu'} sub={formatLong(session.date)} back />
      <WorkoutDetail session={session} />
      <button className="btn danger block" style={{ marginTop: 8 }} onClick={remove}>Supprimer la séance</button>
    </>
  )
}

function WorkoutDetail({ session }: { session: Session }) {
  const exercises = useExercises()
  const sets = useLiveQuery(() => setsOfSession(session.id), [session.id])
  const [saving, setSaving] = useState(false)
  const [name, setName] = useState('')
  const [date, setDate] = useState(session.date)
  const [duration, setDuration] = useState(durationToInput(session.durationMin))
  const [note, setNote] = useState(session.note)
  const [saved, setSaved] = useState(false)

  if (!exercises || !sets) return null
  const byId = new Map(exercises.map((e) => [e.id, e]))
  const ids = [...new Set([...session.exerciseIds, ...sets.map((s) => s.exerciseId)])]
  const volume = sets.reduce((a, s) => a + s.reps * s.weight, 0)

  const dirty = date !== session.date || note !== session.note || parseDuration(duration) !== session.durationMin

  return (
    <>
      <div className="kpis">
        <div className="kpi"><div className="v">{formatDuration(session.durationMin)}</div><div className="l">durée</div></div>
        <div className="kpi"><div className="v">{sets.length}</div><div className="l">séries</div></div>
        <div className="kpi"><div className="v">{volume >= 1000 ? `${formatNum(Math.round(volume / 100) / 10)} t` : `${formatNum(volume)} kg`}</div><div className="l">volume</div></div>
      </div>

      {ids.map((id) => {
        const list = sets.filter((s) => s.exerciseId === id)
        return (
          <div className="ex-card" key={id} style={{ marginTop: 12 }}>
            <div className="ex-head"><h3>{byId.get(id)?.name ?? 'Exercice supprimé'}</h3></div>
            {list.length === 0 && <div className="muted small">Aucune série</div>}
            {list.map((s, i) => <SetLine key={s.id} s={s} i={i} onDelete={() => confirm('Supprimer cette série ?') && deleteSet(s.id)} />)}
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
          await updateSession(session.id, { date, note: note.trim(), durationMin: parseDuration(duration) })
        }}>Enregistrer les modifications</button>
      )}

      {ids.length > 0 && (
        <button className="btn block" style={{ marginTop: 12 }} disabled={saved} onClick={() => setSaving(true)}>
          {saved ? 'Modèle enregistré' : 'Enregistrer comme modèle'}
        </button>
      )}

      {saving && (
        <Sheet title="Nouveau modèle" onClose={() => setSaving(false)}>
          <form onSubmit={async (e) => {
            e.preventDefault()
            if (!name.trim()) return
            await saveTemplate({ name: name.trim(), exerciseIds: ids })
            setSaving(false)
            setSaved(true)
          }}>
            <input className="input" autoFocus placeholder="Nom du modèle (ex. Push)" value={name} onChange={(e) => setName(e.target.value)} />
            <div className="muted small" style={{ margin: '10px 2px 16px' }}>{ids.map((id) => byId.get(id)?.name).filter(Boolean).join(' · ')}</div>
            <button className="btn primary block" disabled={!name.trim()}>Enregistrer</button>
          </form>
        </Sheet>
      )}
    </>
  )
}
