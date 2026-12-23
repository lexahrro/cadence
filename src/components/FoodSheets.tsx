import { useState, type ReactNode } from 'react'
import type { FoodBase, FoodItem, Macros } from '../data/types'
import { formatNum, parseNum } from '../lib/format'
import { kcalFromMacros, looksWrong, macrosOf, type FoodDraft } from '../lib/food'
import { formatKcal } from '../lib/nutrition'
import Sheet from './Sheet'

const g = (n: number) => `${Math.round(n)} g`
export const MacroLine = ({ m }: { m: Macros }) => (
  <span className="num">P {g(m.p)} · G {g(m.c)} · L {g(m.f)}</span>
)

/** Choix de la quantité, en g/ml ou en portions. Sert à l'ajout et à la modification. */
export function QtySheet({ food, qty, submitLabel, onSubmit, onClose, children }: {
  food: FoodBase
  /** Quantité proposée (g ou ml) */
  qty: number | null
  submitLabel: string
  onSubmit: (qty: number) => Promise<void>
  onClose: () => void
  children?: ReactNode
}) {
  const start = qty ?? food.portion ?? 100
  const [byPortion, setByPortion] = useState(!!food.portion && Math.abs(((start / food.portion) * 2) % 1) < 0.01)
  const [text, setText] = useState(formatNum(byPortion ? start / food.portion! : start))
  const [busy, setBusy] = useState(false)
  const n = parseNum(text)
  const amount = n == null ? null : byPortion ? n * food.portion! : n
  const valid = amount != null && amount > 0 && amount <= 5000
  const m = macrosOf({ per100: food.per100, qty: valid ? amount : 0 })

  const switchTo = (p: boolean) => {
    if (p === byPortion) return
    setByPortion(p)
    if (amount != null) setText(formatNum(Math.round((p ? amount / food.portion! : amount) * 100) / 100))
  }
  const step = byPortion ? 0.5 : 10
  const bump = (d: number) => setText(formatNum(Math.max(step, Math.round(((n ?? 0) + d) * 100) / 100)))

  return (
    <Sheet title={food.name} onClose={onClose}>
      <form onSubmit={async (e) => {
        e.preventDefault()
        if (!valid) return
        setBusy(true)
        try { await onSubmit(Math.round(amount * 10) / 10) } finally { setBusy(false) }
      }}>
        <p className="muted small" style={{ margin: '-8px 0 14px' }}>
          {food.brand && `${food.brand} · `}{formatKcal(food.per100.kcal)} kcal pour 100 {food.unit}
        </p>
        {food.portion && (
          <div className="seg full" style={{ marginBottom: 10 }}>
            <button type="button" className={byPortion ? '' : 'on'} onClick={() => switchTo(false)}>{food.unit === 'g' ? 'Grammes' : 'Millilitres'}</button>
            <button type="button" className={byPortion ? 'on' : ''} onClick={() => switchTo(true)}>Portions ({formatNum(food.portion)} {food.unit})</button>
          </div>
        )}
        <div className="stepper">
          <button type="button" aria-label="moins" onClick={() => bump(-step)}>−</button>
          <div className="mid">
            <input inputMode="decimal" aria-label="Quantité" value={text} onFocus={(e) => e.target.select()} onChange={(e) => setText(e.target.value)} />
            <div className="u">{byPortion ? 'portion(s)' : food.unit}</div>
          </div>
          <button type="button" aria-label="plus" onClick={() => bump(step)}>+</button>
        </div>
        <div className="computed">
          <span className="muted small"><MacroLine m={m} /></span>
          <strong className="num">{formatKcal(m.kcal)} kcal</strong>
        </div>
        <button className="btn primary block" style={{ marginTop: 14 }} disabled={!valid || busy}>{submitLabel}</button>
      </form>
      {children}
    </Sheet>
  )
}

/** Création d'un aliment, ou correction d'un produit absent, incomplet ou erroné. */
export function FoodForm({ initial, empty = [], notice, onSave, onDelete, onClose }: {
  initial: FoodDraft
  /** Valeurs inconnues : champs laissés vides plutôt qu'à 0 */
  empty?: (keyof Macros)[]
  notice?: string
  onSave: (f: FoodDraft) => Promise<void>
  onDelete?: () => void
  onClose: () => void
}) {
  const init = (k: keyof Macros) => (empty.includes(k) ? '' : formatNum(initial.per100[k]))
  const [name, setName] = useState(initial.name)
  const [brand, setBrand] = useState(initial.brand)
  const [unit, setUnit] = useState(initial.unit)
  const [v, setV] = useState({ kcal: init('kcal'), p: init('p'), c: init('c'), f: init('f') })
  const [portion, setPortion] = useState(initial.portion ? formatNum(initial.portion) : '')
  const [busy, setBusy] = useState(false)

  const nums = { kcal: parseNum(v.kcal), p: parseNum(v.p), c: parseNum(v.c), f: parseNum(v.f) }
  const ok = Object.values(nums).every((n) => n != null && n >= 0) && nums.kcal! <= 950 && nums.p! + nums.c! + nums.f! <= 110
  const portionN = portion.trim() ? parseNum(portion) : null
  const portionOk = !portion.trim() || (portionN != null && portionN > 0 && portionN <= 2000)
  const per100 = ok ? (nums as Macros) : null
  const valid = !!name.trim() && !!per100 && portionOk

  const field = (k: keyof Macros, label: string) => (
    <label className="field">
      <span>{label}</span>
      <input className="input num" inputMode="decimal" value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />
    </label>
  )
  return (
    <Sheet title={initial.name ? 'Modifier l’aliment' : 'Nouvel aliment'} onClose={onClose}>
      {notice && <p className="notice small" style={{ margin: '0 0 14px' }}>{notice}</p>}
      <form onSubmit={async (e) => {
        e.preventDefault()
        if (!valid) return
        setBusy(true)
        try { await onSave({ ...initial, source: 'me', name: name.trim(), brand: brand.trim(), unit, per100, portion: portionN }) } finally { setBusy(false) }
      }}>
        <label className="field"><span>Nom</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="field" style={{ marginTop: 14 }}><span>Marque (facultatif)</span><input className="input" value={brand} onChange={(e) => setBrand(e.target.value)} /></label>
        <div className="row between" style={{ margin: '16px 0 8px' }}>
          <span className="field-label" style={{ margin: 0 }}>Valeurs pour 100 {unit}</span>
          <div className="seg">
            {(['g', 'ml'] as const).map((u) => <button key={u} type="button" className={unit === u ? 'on' : ''} onClick={() => setUnit(u)}>{u}</button>)}
          </div>
        </div>
        <div className="grid2">{field('kcal', 'Calories (kcal)')}{field('p', 'Protéines (g)')}</div>
        <div className="grid2" style={{ marginTop: 10 }}>{field('c', 'Glucides (g)')}{field('f', 'Lipides (g)')}</div>
        {per100 && looksWrong(per100) && <p className="notice small">Calories et macros ne concordent pas (environ {formatKcal(kcalFromMacros(per100))} kcal d'après les macros). Vérifie l'étiquette.</p>}
        <label className="field" style={{ marginTop: 14 }}>
          <span>Une portion en {unit} (facultatif)</span>
          <input className="input num" inputMode="decimal" placeholder="30" value={portion} onChange={(e) => setPortion(e.target.value)} />
        </label>
        <button className="btn primary block" style={{ marginTop: 16 }} disabled={!valid || busy}>Enregistrer</button>
      </form>
      {onDelete && <button className="btn danger block" style={{ marginTop: 6 }} onClick={onDelete}>Supprimer de mes aliments</button>}
    </Sheet>
  )
}

/** Liste d'aliments avec total, avant de les ajouter d'un coup (repas enregistré, copie). */
export function ItemsSheet({ title, items, onAdd, onClose, children }: { title: string; items: FoodItem[]; onAdd: () => Promise<void>; onClose: () => void; children?: ReactNode }) {
  const [busy, setBusy] = useState(false)
  return (
    <Sheet title={title} onClose={onClose}>
      <div className="set-group">
        {items.map((i, k) => (
          <div key={k} className="food-row"><span className="grow"><b className="ellipsis">{i.name}</b><small>{formatNum(i.qty)} {i.unit}</small></span><span className="num">{formatKcal(macrosOf(i).kcal)}</span></div>
        ))}
      </div>
      <button className="btn primary block" style={{ marginTop: 14 }} disabled={busy} onClick={async () => { setBusy(true); try { await onAdd() } finally { setBusy(false) } }}>
        Ajouter {items.length > 1 ? `les ${items.length} aliments` : 'l’aliment'}
      </button>
      {children}
    </Sheet>
  )
}
