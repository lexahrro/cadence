import { useState } from 'react'
import Header from '../../components/Header'
import Sheet from '../../components/Sheet'
import { useExercises } from '../../data/hooks'
import { deleteExercise, exerciseUsage, renameExercise, setBodyweight, setExerciseCategory } from '../../data/repo'
import { CATEGORIES, type Exercise } from '../../data/types'
import { IconChev } from '../../components/Icons'
import { useConfirm } from '../../components/Confirm'

export default function SettingsExercises() {
  const exercises = useExercises()
  const [openId, setOpenId] = useState<string | null>(null)
  const open = exercises?.find((e) => e.id === openId)

  const groups = [null, ...CATEGORIES]
    .map((cat) => ({ cat, items: (exercises ?? []).filter((e) => (e.category ?? null) === cat) }))
    .filter((g) => g.items.length)

  return (
    <>
      <Header title="Exercices" back />
      {exercises?.length === 0 && <div className="empty">Les exercices créés pendant les séances apparaîtront ici.</div>}
      {groups.map(({ cat, items }) => (
        <section key={cat ?? 'none'}>
          <h2 className={`section ex-section ${cat ? '' : 'none'}`}>
            <span>{cat ?? 'Sans catégorie'}</span><span>{items.length}</span>
          </h2>
          <div className={`set-group ${cat ? '' : 'uncat'}`}>
            {items.map((e) => (
              <button key={e.id} className="ex-item" onClick={() => setOpenId(e.id)}>
                <span className="grow ellipsis">{e.name}</span>
                {e.bodyweight && <span className="tag">PDC</span>}
                <IconChev />
              </button>
            ))}
          </div>
        </section>
      ))}
      {!!exercises?.length && <p className="muted small" style={{ marginTop: 18 }}>Touchez un exercice pour le renommer, changer sa catégorie ou le supprimer.</p>}
      {open && <ExerciseSheet key={open.id} ex={open} onClose={() => setOpenId(null)} />}
    </>
  )
}

function ExerciseSheet({ ex, onClose }: { ex: Exercise; onClose: () => void }) {
  const ask = useConfirm()
  const [name, setName] = useState(ex.name)
  const [err, setErr] = useState('')

  const saveName = async () => {
    const v = name.trim()
    if (!v || v === ex.name) return setName(ex.name)
    if (await renameExercise(ex.id, v)) setErr('')
    else {
      setErr(`« ${v} » existe déjà.`)
      setName(ex.name)
    }
  }

  return (
    <Sheet title="Exercice" onClose={onClose}>
      <label className="field">
        <span>Nom</span>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} onBlur={saveName}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
      </label>
      {err && <div className="small" style={{ marginTop: 6, color: 'var(--danger)' }}>{err}</div>}

      <div className="field-label">Catégorie</div>
      <div className="cat-grid">
        {CATEGORIES.map((c) => {
          const on = ex.category === c
          return (
            <button key={c} className={`cat-pill ${on ? 'on' : ''}`} aria-pressed={on}
              onClick={() => setExerciseCategory(ex.id, on ? null : c)}>{c}</button>
          )
        })}
      </div>

      <button className="toggle-row" aria-pressed={!!ex.bodyweight} onClick={() => setBodyweight(ex.id, !ex.bodyweight)}>
        <span className="grow">Poids de corps<span className="muted small" style={{ display: 'block', marginTop: 2 }}>La charge saisie est un lest</span></span>
        <span className={`switch ${ex.bodyweight ? 'on' : ''}`} />
      </button>

      <button className="btn danger block" style={{ marginTop: 10 }} onClick={async () => {
        const n = await exerciseUsage(ex.id)
        const txt = n ? `Supprimer « ${ex.name} » ? Ses ${n} série${n > 1 ? 's' : ''} restent dans l'historique.` : `Supprimer « ${ex.name} » ?`
        if (await ask(txt, 'Supprimer')) {
          await deleteExercise(ex.id)
          onClose()
        }
      }}>Supprimer l'exercice</button>
      <button className="btn primary block" style={{ marginTop: 8 }} onClick={onClose}>OK</button>
    </Sheet>
  )
}
