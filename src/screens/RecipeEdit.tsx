import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useConfirm } from '../components/Confirm'
import FoodPicker from '../components/FoodPicker'
import { MacroLine, QtySheet } from '../components/FoodSheets'
import Header from '../components/Header'
import { NumberStepper } from '../components/NumberStepper'
import { useRecipes, type RecipeRow } from '../data/hooks'
import { deleteRecipe, saveRecipe, type RecipeInput } from '../data/repo'
import { isAdmin, saveShared } from '../data/sync'
import type { RecipeItem, RecipeType } from '../data/types'
import { formatNum, parseNum } from '../lib/format'
import type { FoodDraft } from '../lib/food'
import { guard } from '../lib/guard'
import { formatKcal } from '../lib/nutrition'
import { partOf, toCheck } from '../lib/recipes'

const TYPES: [RecipeType, string][] = [['main', 'Plat'], ['breakfast', 'Petit-déj'], ['other', 'Autre']]

/**
 * Création et modification. Les recettes d'Alex vont dans le catalogue commun ; un autre compte crée
 * des recettes personnelles, et sa « version » d'une recette commune est une copie.
 */
export default function RecipeEdit() {
  const { id = '' } = useParams()
  const recipes = useRecipes()
  if (!recipes) return <Header title="Recette" back />
  const r = id === 'new' ? null : recipes.find((x) => x.id === id)
  if (r === undefined) return <><Header title="Recette" back /><div className="empty">Cette recette n'existe plus.</div></>
  return <Form key={id} r={r} />
}

function Form({ r }: { r: RecipeRow | null }) {
  const nav = useNavigate()
  const ask = useConfirm()
  const [name, setName] = useState(r?.name ?? '')
  const [type, setType] = useState<RecipeType>(r?.type ?? 'main')
  const [minutes, setMinutes] = useState(r?.minutes ? formatNum(r.minutes) : '')
  const [servings, setServings] = useState(r?.servings ?? 2)
  const [items, setItems] = useState<RecipeItem[]>(r?.items ?? [])
  const [steps, setSteps] = useState(r?.steps.join('\n') ?? '')
  const [note, setNote] = useState(r?.note ?? '')
  const [picking, setPicking] = useState(false)
  const [qty, setQty] = useState<{ item: RecipeItem; index: number | null } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const shared = r ? r.shared && isAdmin() : isAdmin()
  const copy = !!r?.shared && !isAdmin()
  const m = partOf({ items, servings }, { people: 1, share: 100 })
  const checks = toCheck({ items })
  const valid = !!name.trim() && items.length > 0

  const input = (): RecipeInput => {
    const min = parseNum(minutes)
    return { name: name.trim(), type, minutes: min && min > 0 ? Math.round(min) : null, servings, items, steps: steps.split('\n').map((s) => s.trim()).filter(Boolean), note: note.trim() }
  }
  const run = async (fn: () => Promise<unknown>, after: () => void) => {
    setBusy(true)
    setError('')
    try { await fn(); after() } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }
  const save = () => run(async () => {
    // Écriture en ligne : jusqu'à 20 s (voir supabase.ts), donc sans la limite de 5 s des écritures locales
    if (shared) await saveShared(r?.id ?? null, input())
    else await guard(saveRecipe(copy ? null : (r?.id ?? null), input()), 'recette')
  }, () => (copy ? nav('/nutrition/recipes', { replace: true }) : nav(-1)))
  const remove = async () => {
    if (!r || !(await ask(shared ? 'Supprimer cette recette pour tous les comptes ?' : 'Supprimer cette recette ?', 'Supprimer'))) return
    await run(() => (shared ? saveShared(r.id, input(), true) : guard(deleteRecipe(r.id), 'recette')), () => nav('/nutrition/recipes', { replace: true }))
  }
  const put = (index: number | null, item: RecipeItem) => setItems((l) => (index == null ? [...l, item] : l.map((x, i) => (i === index ? item : x))))
  const pick = (f: FoodDraft) => {
    setPicking(false)
    setQty({ index: null, item: { foodId: f.id, name: f.name, brand: f.brand, unit: f.unit, per100: f.per100, portion: f.portion, qty: f.portion ?? 100, label: '' } })
  }

  return (
    <>
      <Header title={r ? (copy ? 'Ma version' : 'Modifier la recette') : 'Nouvelle recette'} back />
      {(shared || copy) && <p className="muted small" style={{ margin: '-10px 4px 14px' }}>{copy ? 'Enregistrée comme recette personnelle. Celle du catalogue ne change pas.' : 'Recette commune : visible par tous les comptes.'}</p>}
      <label className="field"><span>Nom</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></label>
      <div className="seg full" style={{ margin: '14px 0' }}>{TYPES.map(([k, l]) => <button key={k} className={type === k ? 'on' : ''} aria-pressed={type === k} onClick={() => setType(k)}>{l}</button>)}</div>
      <label className="field"><span>Temps (min)</span><input className="input num" inputMode="numeric" placeholder="30" value={minutes} onChange={(e) => setMinutes(e.target.value)} /></label>
      <div className="card" style={{ marginTop: 14 }}><NumberStepper label="Recette pour" hint="personnes" value={servings} min={1} max={20} onChange={setServings} /></div>

      <h2 className="section">Ingrédients</h2>
      {checks > 0 && (
        <div className="notice small row" style={{ margin: '0 0 10px' }}>
          <span className="grow">{checks} quantité{checks > 1 ? 's' : ''} estimée{checks > 1 ? 's' : ''}. Touche une ligne pour la corriger.</span>
          <button className="btn sm" onClick={() => setItems((l) => l.map(({ check: _, ...i }) => i))}>Tout confirmer</button>
        </div>
      )}
      <div className="set-group">
        {items.map((i, n) => (
          <button key={n} className="food-row" onClick={() => setQty({ item: i, index: n })}>
            <span className="grow"><b>{i.label || i.name}</b><small>{i.label && i.name}{i.check && <span style={{ color: 'var(--run)' }}> · estimé</span>}</small></span>
            <span className="num">{formatNum(i.qty)} {i.unit}</span>
          </button>
        ))}
        <button className="food-row" style={{ color: 'var(--accent)' }} onClick={() => setPicking(true)}>Ajouter un ingrédient</button>
      </div>
      {items.length > 0 && <div className="computed"><span className="muted small">Par personne · <MacroLine m={m} /></span><strong className="num">{formatKcal(m.kcal)} kcal</strong></div>}

      <h2 className="section">Préparation</h2>
      <label className="field"><span>Une étape par ligne</span><textarea className="input" rows={6} value={steps} onChange={(e) => setSteps(e.target.value)} /></label>
      <label className="field" style={{ marginTop: 14 }}><span>Note (facultatif)</span><input className="input" value={note} onChange={(e) => setNote(e.target.value)} /></label>

      {error && <p className="notice small" role="alert">{error}</p>}
      <button className="btn primary block" style={{ marginTop: 16 }} disabled={!valid || busy} onClick={save}>{busy ? 'Enregistrement…' : 'Enregistrer'}</button>
      {r && !copy && <button className="btn danger block" style={{ marginTop: 6 }} disabled={busy} onClick={remove}>Supprimer la recette</button>}

      {picking && <FoodPicker onPick={pick} onClose={() => setPicking(false)} />}
      {qty && (
        <QtySheet key={`${qty.index}`} food={qty.item} qty={qty.item.qty} submitLabel={qty.index == null ? 'Ajouter' : 'Confirmer'} onClose={() => setQty(null)}
          onSubmit={async (n) => {
            const { check: _, ...item } = qty.item
            // Le texte d'origine ne vaut plus si la quantité change
            put(qty.index, { ...item, qty: n, label: n === item.qty ? item.label : '' })
            setQty(null)
          }}>
          {qty.index != null && <button className="btn danger block" style={{ marginTop: 6 }} onClick={() => { setItems((l) => l.filter((_, i) => i !== qty.index)); setQty(null) }}>Retirer de la recette</button>}
        </QtySheet>
      )}
    </>
  )
}
