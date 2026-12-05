import { useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import ExerciseBlock from '../components/ExerciseBlock'
import SupersetBlock from '../components/SupersetBlock'
import { blockKey as keyOf, flatIds, type Block, type Exercise } from '../data/types'
import ExercisePicker from '../components/ExercisePicker'
import Header from '../components/Header'
import RestTimer, { type RestState } from '../components/RestTimer'
import { sessionTitle, useActiveWorkout, useExercises, useTemplates } from '../data/hooks'
import { blockOpened, blockSetLogged, deleteSession, finishWorkout, setsOfSession, updateSession } from '../data/repo'
import { useNow } from '../lib/useNow'
import { guard } from '../lib/guard'
import { useConfirm } from '../components/Confirm'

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
  const ask = useConfirm()
  const session = useActiveWorkout()
  const exercises = useExercises()
  const templates = useTemplates()
  const sets = useLiveQuery(() => (session ? setsOfSession(session.id) : []), [session?.id])
  const leaving = useRef(false)
  const [picking, setPicking] = useState<'single' | 'multi' | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const [rest, setRestState] = useState<RestState | null>(() => {
    try { return JSON.parse(localStorage.getItem(REST_KEY) ?? 'null') } catch { return null }
  })
  const setRest = (r: RestState | null) => {
    setRestState(r)
    if (r) localStorage.setItem(REST_KEY, JSON.stringify(r))
    else localStorage.removeItem(REST_KEY)
  }

  // Bloc ouvert par défaut : le premier sans série, sinon le dernier.
  useEffect(() => {
    if (!session || openId || !sets) return
    const bs = session.blocks
    const target = bs.find((b) => !sets.some((s) => b.includes(s.exerciseId))) ?? bs[bs.length - 1]
    setOpenId(target ? keyOf(target) : null)
  }, [session, sets, openId])

  // leaving : évite la redirection vers l'accueil pendant qu'on termine/annule la séance
  if (leaving.current) return null
  if (session === null) return <Navigate to="/" replace />
  if (!session || !exercises || !sets) return null

  const byId = new Map(exercises.map((e) => [e.id, e]))
  const title = sessionTitle(session, templates) ?? 'Séance libre'

  const addBlock = async (block: Block) => {
    setPicking(null)
    await guard(updateSession(session.id, { blocks: [...session.blocks, block] }), 'ajout exercice')
    guard(blockOpened(session.id, keyOf(block)), 'chrono')
    setOpenId(keyOf(block))
  }
  const move = (i: number, d: number) => {
    const n = [...session.blocks]
    ;[n[i], n[i + d]] = [n[i + d], n[i]]
    guard(updateSession(session.id, { blocks: n }), 'réordonner')
  }
  const logged = (sec: number) => setRest({ end: Date.now() + sec * 1000, total: sec })

  const finish = async () => {
    if (sets.length === 0 && !(await ask('Aucune série enregistrée. Terminer quand même ?', 'Terminer'))) return
    setRest(null)
    leaving.current = true
    await guard(finishWorkout(session), 'terminer')
    nav(`/session/${session.id}`, { replace: true })
  }

  const cancel = async () => {
    if (!(await ask('Supprimer cette séance et toutes ses séries ?', 'Supprimer'))) return
    setRest(null)
    leaving.current = true
    await guard(deleteSession(session.id), 'annuler')
    nav('/', { replace: true })
  }

  return (
    <>
      <Header title={title} sub={<>Séance en cours · {session.startedAt && <Elapsed since={session.startedAt} />}</>} back />

      {session.blocks.length === 0 && <div className="empty">Ajoutez un exercice ou un bi-set pour commencer.</div>}

      {session.blocks.map((block, i) => {
        const key = keyOf(block)
        const exs = block.map((id) => byId.get(id)).filter((e): e is Exercise => !!e)
        if (!exs.length) return null
        const common = {
          sessionId: session.id,
          open: openId === key,
          timer: session.blockTimers?.[key],
          // Passer à un autre bloc arrête le chrono du précédent
          onOpen: () => { if (openId !== key) guard(blockOpened(session.id, key), 'chrono'); setOpenId(key) },
          onLogged: (sec: number) => { logged(sec); guard(blockSetLogged(session.id, key), 'chrono') },
          onRemove: () => updateSession(session.id, { blocks: session.blocks.filter((b) => keyOf(b) !== key) }),
          // Réordonner ne touche pas aux chronos (indexés par clé de bloc, pas par position)
          reorder: session.blocks.length > 1 ? {
            up: i > 0 ? () => move(i, -1) : undefined,
            down: i < session.blocks.length - 1 ? () => move(i, 1) : undefined,
          } : undefined,
        }
        return exs.length === 1 ? (
          <ExerciseBlock key={key} exercise={exs[0]} sets={sets.filter((s) => s.exerciseId === exs[0].id)} {...common} />
        ) : (
          <SupersetBlock key={key} exercises={exs} sets={sets.filter((s) => block.includes(s.exerciseId))} {...common} />
        )
      })}

      <div className="grid2" style={{ marginTop: 12 }}>
        <button className="btn" onClick={() => setPicking('single')}>+ Exercice</button>
        <button className="btn" onClick={() => setPicking('multi')}>+ Bi-set</button>
      </div>

      <div className="stack" style={{ marginTop: 28 }}>
        <button className="btn primary block" onClick={finish}>Terminer la séance</button>
        <button className="btn danger block" onClick={cancel}>Annuler la séance</button>
      </div>

      {rest && <div style={{ height: 80 }} />}
      {rest && <RestTimer rest={rest} onChange={setRest} />}
      {picking && <ExercisePicker multi={picking === 'multi'} exclude={flatIds(session.blocks)} onPick={addBlock} onClose={() => setPicking(null)} />}
    </>
  )
}
