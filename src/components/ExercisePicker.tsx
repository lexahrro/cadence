import { useState } from 'react'
import { useExercises } from '../data/hooks'
import { addExercise } from '../data/repo'
import Sheet from './Sheet'

/** Choisir un exercice existant ou en créer un nouveau à la volée. */
export default function ExercisePicker({ exclude = [], onPick, onClose }: { exclude?: string[]; onPick: (id: string) => void; onClose: () => void }) {
  const exercises = useExercises()
  const [q, setQ] = useState('')
  const query = q.trim().toLowerCase()
  const list = (exercises ?? []).filter((e) => !exclude.includes(e.id) && e.name.toLowerCase().includes(query))
  const exact = exercises?.some((e) => e.name.toLowerCase() === query)

  const create = async () => {
    const e = await addExercise(q)
    onPick(e.id)
  }

  return (
    <Sheet title="Ajouter un exercice" onClose={onClose}>
      <form onSubmit={(ev) => { ev.preventDefault(); if (query) (list.length === 1 && !exact ? onPick(list[0].id) : exact ? onPick(exercises!.find((e) => e.name.toLowerCase() === query)!.id) : create()) }}>
        <input className="input" autoFocus placeholder="Rechercher ou créer…" value={q} onChange={(e) => setQ(e.target.value)} style={{ marginBottom: 10 }} />
      </form>
      {query && !exact && (
        <button className="pick" onClick={create} style={{ color: 'var(--accent)' }}>+ Créer « {q.trim()} »</button>
      )}
      {list.map((e) => (
        <button key={e.id} className="pick" onClick={() => onPick(e.id)}>{e.name}</button>
      ))}
      {!query && list.length === 0 && <div className="muted small" style={{ padding: 8 }}>Tapez le nom d'un exercice pour le créer.</div>}
    </Sheet>
  )
}
