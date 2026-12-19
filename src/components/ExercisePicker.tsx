import { useState, type MouseEvent } from 'react'
import { useExercises } from '../data/hooks'
import { addExercise, exerciseKey } from '../data/repo'
import { blockLabel, CATEGORIES, type Category } from '../data/types'
import Sheet from './Sheet'
import { guard } from '../lib/guard'

/**
 * Choisir un exercice existant ou en créer un à la volée.
 * En mode multi (bi-set / circuit), on coche au moins 2 exercices puis on valide.
 */
export default function ExercisePicker({ exclude = [], multi = false, onPick, onClose }: {
  exclude?: string[]
  multi?: boolean
  onPick: (ids: string[]) => void
  onClose: () => void
}) {
  const exercises = useExercises()
  const [q, setQ] = useState('')
  const [sel, setSel] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [cat, setCat] = useState<Category | null>(null)
  const query = exerciseKey(q)
  const exact = exercises?.find((e) => exerciseKey(e.name) === query)
  const list = (exercises ?? []).filter((e) =>
    !exclude.includes(e.id) && (!cat || e.category === cat || (!!query && exerciseKey(e.name) === query)) && (!query || exerciseKey(e.name).includes(query)))
  const names = new Map((exercises ?? []).map((e) => [e.id, e.name]))

  // Empêche le champ de recherche de perdre le focus au tap : sinon le clavier se ferme,
  // la feuille se déplace et le tap n'atteint pas le bouton (il fallait taper deux fois).
  const keepFocus = (e: MouseEvent) => e.preventDefault()

  const choose = (id: string, typed = q) => {
    if (!multi) return onPick([id])
    setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))
    // Ne vide la recherche que si elle n'a pas changé entre-temps
    setQ((cur) => (cur === typed ? '' : cur))
  }
  const create = async () => {
    if (busy) return
    setBusy(true)
    const typed = q
    try { choose((await guard(addExercise(typed, cat ?? undefined), 'création exercice')).id, typed) } finally { setBusy(false) }
  }

  return (
    <Sheet className="tall" title={multi ? 'Nouveau bi-set / circuit' : 'Ajouter un exercice'} onClose={onClose}>
      {multi && (
        <div className="muted small" style={{ marginBottom: 10 }}>
          {sel.length ? sel.map((id, i) => `${String.fromCharCode(65 + i)}. ${names.get(id)}`).join('  ·  ') : 'Choisissez les exercices dans l’ordre d’enchaînement.'}
        </div>
      )}
      <form onSubmit={(ev) => {
        ev.preventDefault()
        if (!query) return
        if (exact) choose(exact.id)
        else if (list.length === 1) choose(list[0].id)
        else create()
      }}>
        <input className="input" autoFocus placeholder="Rechercher ou créer…" value={q} onChange={(e) => setQ(e.target.value)} style={{ marginBottom: 10 }} />
      </form>
      <div className="filter-chips">
        {[null, ...CATEGORIES].map((c) => (
          <button key={c ?? 'all'} className={`cat-pill ${cat === c ? 'on' : ''}`} aria-pressed={cat === c}
            onMouseDown={keepFocus} onClick={() => setCat(c)}>{c ?? 'Tous'}</button>
        ))}
      </div>
      {query && !exact && (
        <button className="pick" onMouseDown={keepFocus} onClick={create} disabled={busy} style={{ color: 'var(--accent)' }}>+ Créer « {q.trim()} »</button>
      )}
      {list.map((e) => {
        const i = sel.indexOf(e.id)
        return (
          <button key={e.id} className={`pick ${i >= 0 ? 'on' : ''}`} onMouseDown={keepFocus} onClick={() => choose(e.id)}>
            <span className="row between">
              <span>{i >= 0 && <strong style={{ color: 'var(--accent)' }}>{String.fromCharCode(65 + i)}. </strong>}{e.name}</span>
              {!cat && e.category && <span className="muted small">{e.category}</span>}
            </span>
          </button>
        )
      })}
      {!query && list.length === 0 && (
        <div className="muted small" style={{ padding: 8 }}>
          {cat ? `Aucun exercice dans ${cat}. Tapez un nom pour le créer : il sera rangé ici.` : 'Tapez le nom d\'un exercice pour le créer.'}
        </div>
      )}
      {multi && (
        <div style={{ position: 'sticky', bottom: 0, paddingTop: 12, background: 'var(--bg)' }}>
          <button className="btn primary block" onMouseDown={keepFocus} disabled={sel.length < 2} onClick={() => onPick(sel)}>
            {sel.length < 2 ? 'Choisir au moins 2 exercices' : `Créer le ${blockLabel(sel.length).toLowerCase()}`}
          </button>
        </div>
      )}
    </Sheet>
  )
}
