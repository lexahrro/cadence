import { useEffect, useMemo, useState } from 'react'
import { useFoods } from '../data/hooks'
import { saveFood } from '../data/repo'
import { loadCiqual, norm, searchFoods, type FoodDraft } from '../lib/food'
import { guard } from '../lib/guard'
import { formatKcal } from '../lib/nutrition'
import { FoodForm } from './FoodSheets'
import Sheet from './Sheet'

/** Choix d'un aliment (ceux du compte, puis Ciqual) pour une recette ; permet d'en créer un. */
export default function FoodPicker({ onPick, onClose }: { onPick: (f: FoodDraft) => void; onClose: () => void }) {
  const foods = useFoods()
  const [ciqual, setCiqual] = useState<Awaited<ReturnType<typeof loadCiqual>>>([])
  const [q, setQ] = useState('')
  const [error, setError] = useState('')
  const [blank, setBlank] = useState<FoodDraft | null>(null)
  useEffect(() => {
    let on = true
    loadCiqual().then((l) => on && setCiqual(l), () => on && setError('Table Ciqual indisponible : reconnecte-toi au réseau.'))
    return () => { on = false }
  }, [])
  const list = useMemo(() => {
    const mine = (foods ?? []).map((f) => ({ food: f as FoodDraft, key: norm(`${f.name} ${f.brand}`) }))
    const ids = new Set(mine.map((m) => m.food.id))
    return q.trim().length > 1 ? [...searchFoods(mine, q, 8), ...searchFoods(ciqual.filter((c) => !ids.has(c.food.id)), q, 30)] : []
  }, [foods, ciqual, q])

  if (blank)
    return <FoodForm initial={blank} empty={['kcal', 'p', 'c', 'f']} onClose={() => setBlank(null)} onSave={async (f) => { await guard(saveFood(f), 'aliment'); onPick(f) }} />
  return (
    <Sheet title="Ajouter un ingrédient" onClose={onClose} className="tall">
      <input className="input" type="search" autoFocus aria-label="Rechercher un aliment" placeholder="Rechercher un aliment" value={q} onChange={(e) => setQ(e.target.value)} />
      {error && <p className="notice small">{error}</p>}
      {list.length > 0 && (
        <div className="set-group" style={{ marginTop: 12 }}>
          {list.map(({ food: f }) => (
            <button key={f.id} className="food-row" onClick={() => onPick(f)}>
              <span className="grow"><b className="ellipsis">{f.name}</b><small className="ellipsis">{f.brand && `${f.brand} · `}pour 100 {f.unit}</small></span>
              <span className="num">{formatKcal(f.per100.kcal)}</span>
            </button>
          ))}
        </div>
      )}
      <button className="btn ghost block" style={{ marginTop: 12 }} onClick={() => setBlank({ id: `me:${crypto.randomUUID()}`, source: 'me', name: q.trim(), brand: '', unit: 'g', per100: { kcal: 0, p: 0, c: 0, f: 0 }, portion: null })}>Créer un aliment</button>
    </Sheet>
  )
}
