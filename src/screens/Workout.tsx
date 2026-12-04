import { useEffect, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import ExerciseBlock from '../components/ExerciseBlock'
import ExercisePicker from '../components/ExercisePicker'
import Header from '../components/Header'
import RestTimer, { type RestState } from '../components/RestTimer'
import { sessionTitle, useActiveWorkout, useExercises, useTemplates } from '../data/hooks'
import { deleteSession, finishWorkout, setsOfSession, updateSession } from '../data/repo'
import { useNow } from '../lib/useNow'

const REST_KEY = 'cadence.rest'

function Elapsed({ since }: { since: number }) {
  const now = useNow()
  const s = Math.max(0, Math.floor((now - since) / 1000))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const p = (n: number) => String(n).padStart(2, '0')
  return <span className="num">{h ? `${h}:${p(m)}` : m}:{p(s % 60)}</span>
}

export default function Workout() {
  const nav = useNavigate()
  const session = useActiveWorkout()
  const exercises = useExercises()
  const templates = useTemplates()
  const sets = useLiveQuery(() => (session ? setsOfSession(session.id) : []), [session?.id])
  const [picking, setPicking] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const [rest, setRestState] = useState<RestState | null>(() => {
    try { return JSON.parse(localStorage.getItem(REST_KEY) ?? 'null') } catch { return null }
  })
  const setRest = (r: RestState | null) => {
    setRestState(r)
    if (r) localStorage.setItem(REST_KEY, JSON.stringify(r))
    else localStorage.removeItem(REST_KEY)
  }

  // Exercice ouvert par défaut : le premier sans série, sinon le dernier.
  useEffect(() => {
    if (!session || openId || !sets) return
    const ids = session.exerciseIds
    setOpenId(ids.find((id) => !sets.some((s) => s.exerciseId === id)) ?? ids[ids.length - 1] ?? null)
  }, [session, sets, openId])

  if (session === null) return <Navigate to="/" replace />
  if (!session || !exercises || !sets) return null

  const byId = new Map(exercises.map((e) => [e.id, e]))
  const title = sessionTitle(session, templates) ?? 'Séance libre'

  const addEx = async (id: string) => {
    setPicking(false)
    await updateSession(session.id, { exerciseIds: [...session.exerciseIds, id] })
    setOpenId(id)
  }

  const finish = async () => {
    if (sets.length === 0 && !confirm('Aucune série enregistrée. Terminer quand même ?')) return
    setRest(null)
    await finishWorkout(session)
    nav(`/session/${session.id}`, { replace: true })
  }

  const cancel = async () => {
    if (!confirm('Supprimer cette séance et toutes ses séries ?')) return
    setRest(null)
    await deleteSession(session.id)
    nav('/', { replace: true })
  }

  return (
    <>
      <Header title={title} sub={<>Séance en cours · {session.startedAt && <Elapsed since={session.startedAt} />}</>} back />

      {session.exerciseIds.length === 0 && <div className="empty">Ajoutez un premier exercice pour commencer.</div>}

      {session.exerciseIds.map((id) => {
        const ex = byId.get(id)
        if (!ex) return null
        return (
          <ExerciseBlock
            key={id}
            sessionId={session.id}
            exercise={ex}
            sets={sets.filter((s) => s.exerciseId === id)}
            open={openId === id}
            onOpen={() => setOpenId(id)}
            onLogged={(sec) => setRest({ end: Date.now() + sec * 1000, total: sec })}
            onRemove={() => updateSession(session.id, { exerciseIds: session.exerciseIds.filter((x) => x !== id) })}
          />
        )
      })}

      <button className="btn block" style={{ marginTop: 12 }} onClick={() => setPicking(true)}>+ Ajouter un exercice</button>

      <div className="stack" style={{ marginTop: 28 }}>
        <button className="btn primary block" onClick={finish}>Terminer la séance</button>
        <button className="btn danger block" onClick={cancel}>Annuler la séance</button>
      </div>

      {rest && <div style={{ height: 80 }} />}
      {rest && <RestTimer rest={rest} onChange={setRest} />}
      {picking && <ExercisePicker exclude={session.exerciseIds} onPick={addEx} onClose={() => setPicking(false)} />}
    </>
  )
}
