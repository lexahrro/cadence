import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import ExercisePicker from '../components/ExercisePicker'
import Header from '../components/Header'
import { IconX } from '../components/Icons'
import { db } from '../data/db'
import { useExercises } from '../data/hooks'
import { deleteTemplate, saveTemplate } from '../data/repo'
import { blockLabel, flatIds, type Block } from '../data/types'
import { guard } from '../lib/guard'
import { useConfirm } from '../components/Confirm'

export default function TemplateEdit() {
  const { id } = useParams()
  const isNew = id === 'new'
  const nav = useNavigate()
  // Retour à l'écran précédent (liste des modèles) plutôt qu'empiler une nouvelle page : le bouton Retour ramène ensuite aux Réglages.
  const done = () => (history.length > 1 ? nav(-1) : nav('/templates', { replace: true }))
  const ask = useConfirm()
  const exercises = useExercises()
  const [name, setName] = useState('')
  const [ids, setIds] = useState<Block[]>([])
  const [picking, setPicking] = useState<'single' | 'multi' | null>(null)
  const [loaded, setLoaded] = useState(isNew)

  useEffect(() => {
    if (isNew) return
    db.templates.get(id!).then((t) => {
      if (t) { setName(t.name); setIds(t.blocks) }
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
      {ids.map((block, i) => (
        <div className="list-item" key={block.join('+')}>
          <span className="muted small num" style={{ width: 16 }}>{i + 1}</span>
          <span className="grow" style={{ minWidth: 0 }}>
            {block.length > 1 && <span className="small" style={{ color: 'var(--accent)', fontWeight: 600, display: 'block' }}>{blockLabel(block.length)}</span>}
            <span className="ellipsis" style={{ display: 'block' }}>{block.map((x) => names.get(x) ?? '—').join(' + ')}</span>
          </span>
          <button className="icon-btn" style={{ background: 'transparent' }} disabled={i === 0} onClick={() => move(i, -1)} aria-label="Monter">↑</button>
          <button className="icon-btn" style={{ background: 'transparent' }} disabled={i === ids.length - 1} onClick={() => move(i, 1)} aria-label="Descendre">↓</button>
          <button className="icon-btn" style={{ background: 'transparent' }} onClick={() => setIds(ids.filter((x) => x !== block))} aria-label="Retirer"><IconX /></button>
        </div>
      ))}
      <div className="grid2" style={{ marginTop: 10 }}>
        <button className="btn" onClick={() => setPicking('single')}>+ Exercice</button>
        <button className="btn" onClick={() => setPicking('multi')}>+ Bi-set</button>
      </div>

      <div className="stack" style={{ marginTop: 28 }}>
        <button className="btn primary block" disabled={!name.trim()} onClick={async () => {
          await guard(saveTemplate({ id: isNew ? undefined : id, name: name.trim(), blocks: ids }), 'enregistrer modèle')
          done()
        }}>Enregistrer</button>
        {!isNew && (
          <button className="btn danger block" onClick={async () => {
            if (!(await ask('Supprimer ce modèle ?', 'Supprimer'))) return
            await guard(deleteTemplate(id!), 'supprimer modèle')
            done()
          }}>Supprimer le modèle</button>
        )}
      </div>

      {picking && <ExercisePicker multi={picking === 'multi'} exclude={flatIds(ids)} onPick={(b) => { setIds([...ids, b]); setPicking(null) }} onClose={() => setPicking(null)} />}
    </>
  )
}
