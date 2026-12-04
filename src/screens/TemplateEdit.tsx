import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import ExercisePicker from '../components/ExercisePicker'
import Header from '../components/Header'
import { IconX } from '../components/Icons'
import { db } from '../data/db'
import { useExercises } from '../data/hooks'
import { deleteTemplate, saveTemplate } from '../data/repo'

export default function TemplateEdit() {
  const { id } = useParams()
  const isNew = id === 'new'
  const nav = useNavigate()
  const exercises = useExercises()
  const [name, setName] = useState('')
  const [ids, setIds] = useState<string[]>([])
  const [picking, setPicking] = useState(false)
  const [loaded, setLoaded] = useState(isNew)

  useEffect(() => {
    if (isNew) return
    db.templates.get(id!).then((t) => {
      if (t) { setName(t.name); setIds(t.exerciseIds) }
      setLoaded(true)
    })
  }, [id, isNew])

  if (!loaded || !exercises) return null
  const names = new Map(exercises.map((e) => [e.id, e.name]))
  const move = (i: number, d: number) => {
    const n = [...ids]
    ;[n[i], n[i + d]] = [n[i + d], n[i]]
    setIds(n)
  }

  return (
    <>
      <Header title={isNew ? 'Nouveau modèle' : 'Modifier le modèle'} back />
      <label className="field">
        <span>Nom</span>
        <input className="input" placeholder="ex. Push, Jambes…" value={name} onChange={(e) => setName(e.target.value)} />
      </label>

      <h2 className="section">Exercices</h2>
      {ids.length === 0 && <div className="empty">Aucun exercice.</div>}
      {ids.map((eid, i) => (
        <div className="list-item" key={eid}>
          <span className="muted small num" style={{ width: 16 }}>{i + 1}</span>
          <span className="grow ellipsis">{names.get(eid) ?? '—'}</span>
          <button className="icon-btn" style={{ background: 'transparent' }} disabled={i === 0} onClick={() => move(i, -1)} aria-label="Monter">↑</button>
          <button className="icon-btn" style={{ background: 'transparent' }} disabled={i === ids.length - 1} onClick={() => move(i, 1)} aria-label="Descendre">↓</button>
          <button className="icon-btn" style={{ background: 'transparent' }} onClick={() => setIds(ids.filter((x) => x !== eid))} aria-label="Retirer"><IconX /></button>
        </div>
      ))}
      <button className="btn block" style={{ marginTop: 10 }} onClick={() => setPicking(true)}>+ Ajouter un exercice</button>

      <div className="stack" style={{ marginTop: 28 }}>
        <button className="btn primary block" disabled={!name.trim()} onClick={async () => {
          await saveTemplate({ id: isNew ? undefined : id, name: name.trim(), exerciseIds: ids })
          nav('/templates', { replace: true })
        }}>Enregistrer</button>
        {!isNew && (
          <button className="btn danger block" onClick={async () => {
            if (!confirm('Supprimer ce modèle ?')) return
            await deleteTemplate(id!)
            nav('/templates', { replace: true })
          }}>Supprimer le modèle</button>
        )}
      </div>

      {picking && <ExercisePicker exclude={ids} onPick={(eid) => { setIds([...ids, eid]); setPicking(false) }} onClose={() => setPicking(false)} />}
    </>
  )
}
