import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useConfirm } from '../components/Confirm'
import { FoodForm, ItemsSheet, QtySheet } from '../components/FoodSheets'
import Header from '../components/Header'
import { IconBarcode, IconChev } from '../components/Icons'
import Scanner from '../components/Scanner'
import { useFoods, useRecentEntries, useSavedMeals } from '../data/hooks'
import { addEntries, deleteFood, deleteMeal, getFood, saveFood } from '../data/repo'
import { MEAL_LABEL, MEALS, type FoodEntry, type FoodItem, type Macros, type Meal, type SavedMeal } from '../data/types'
import { relativeDay, todayKey } from '../lib/dates'
import { loadCiqual, looksWrong, mealNow, norm, offProduct, offSearch, searchFoods, sumMacros, type FoodDraft, type OffProduct } from '../lib/food'
import { guard } from '../lib/guard'
import { formatKcal } from '../lib/nutrition'

type Pending =
  | { k: 'qty'; food: FoodDraft }
  | { k: 'form'; food: FoodDraft; empty?: (keyof Macros)[]; notice?: string; known?: boolean }
  | { k: 'items'; title: string; items: FoodItem[]; saved?: SavedMeal }

const blankFood = (name = '', code?: string): FoodDraft => ({
  id: code ? `bc:${code}` : `me:${crypto.randomUUID()}`,
  source: 'me', name, brand: '', unit: 'g', per100: { kcal: 0, p: 0, c: 0, f: 0 }, portion: null,
})
const ALL: (keyof Macros)[] = ['kcal', 'p', 'c', 'f']
const FROM_LABEL = 'Vérifie ces valeurs sur l’étiquette : elles viennent d’une base collaborative.'

/** Ajout au journal : recherche, scan, récents, repas enregistrés, copie d'un repas. On peut en ajouter plusieurs. */
export default function FoodAdd() {
  const nav = useNavigate()
  const ask = useConfirm()
  const [params] = useSearchParams()
  const date = /^\d{4}-\d{2}-\d{2}$/.test(params.get('date') ?? '') ? params.get('date')! : todayKey()
  const meal: Meal = MEALS.find((m) => m === params.get('meal')) ?? mealNow()

  const foods = useFoods()
  const recent = useRecentEntries()
  const saved = useSavedMeals()
  const [ciqual, setCiqual] = useState<Awaited<ReturnType<typeof loadCiqual>>>([])
  const [q, setQ] = useState('')
  const [off, setOff] = useState<{ q: string; list?: OffProduct[]; error?: string } | null>(null)
  const [scanning, setScanning] = useState(false)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState<Pending | null>(null)
  const [added, setAdded] = useState(0)

  useEffect(() => {
    let on = true
    loadCiqual().then((l) => on && setCiqual(l), () => on && setError('Table Ciqual indisponible : reconnecte-toi au réseau puis rouvre cet écran.'))
    return () => { on = false }
  }, [])

  // Aliments du compte et Ciqual ensemble ; un aliment déjà utilisé remplace sa version d'origine.
  const index = useMemo(() => {
    const mine = (foods ?? []).map((f) => ({ food: f as FoodDraft, key: norm(`${f.name} ${f.brand}`) }))
    const ids = new Set(mine.map((m) => m.food.id))
    return { mine, cq: ciqual.filter((c) => !ids.has(c.food.id)) }
  }, [foods, ciqual])
  const query = q.trim()
  const mine = useMemo(() => searchFoods(index.mine, query, 10), [index, query])
  const cq = useMemo(() => searchFoods(index.cq, query), [index, query])

  // Dernière quantité utilisée par aliment, et aliments récents
  const { lastQty, recents, copies } = useMemo(() => {
    const lastQty = new Map<string, number>()
    const groups = new Map<string, FoodEntry[]>()
    for (const e of recent ?? []) {
      if (!lastQty.has(e.foodId)) lastQty.set(e.foodId, e.qty)
      const k = `${e.date}|${e.meal}`
      if (e.date !== date || e.meal !== meal) groups.set(k, [e, ...(groups.get(k) ?? [])])
    }
    const byId = new Map((foods ?? []).map((f) => [f.id, f]))
    const recents = [...lastQty.keys()].flatMap((id) => byId.get(id) ?? []).slice(0, 15) as FoodDraft[]
    // Copie : les derniers mêmes repas (hier matin → ce matin)
    const copies = [...groups.values()].filter((g) => g[0].meal === meal).slice(0, 3)
    return { lastQty, recents, copies }
  }, [recent, foods, date, meal])

  const pickOff = (p: OffProduct) => {
    if (p.missing.length || !p.food.name) setPending({ k: 'form', food: p.food, empty: p.missing, notice: 'Fiche incomplète sur Open Food Facts. Complète-la d’après l’étiquette.' })
    else if (looksWrong(p.food.per100)) setPending({ k: 'form', food: p.food, notice: FROM_LABEL })
    else setPending({ k: 'qty', food: p.food })
  }

  const onCode = async (code: string) => {
    setScanning(false)
    setError('')
    // Un code UPC (12 chiffres) est enregistré sur 13 chiffres par Open Food Facts
    const ean = code.length === 12 ? `0${code}` : code
    const known = await getFood(`bc:${ean}`)
    if (known) return setPending({ k: 'qty', food: known })
    setBusy('Recherche du produit…')
    try {
      const p = await offProduct(ean)
      if (!p) return setPending({ k: 'form', food: blankFood('', ean), empty: ALL, notice: 'Produit absent d’Open Food Facts. Crée-le d’après l’étiquette : le code-barres sera reconnu la prochaine fois.' })
      pickOff({ ...p, food: { ...p.food, id: `bc:${ean}` } })
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy('')
    }
  }

  const searchOff = async () => {
    setOff({ q: query })
    try {
      const list = await offSearch(query)
      setOff((cur) => (cur?.q === query ? { q: query, list } : cur))
    } catch (e) {
      setOff((cur) => (cur?.q === query ? { q: query, error: (e as Error).message } : cur))
    }
  }

  const add = async (items: FoodItem[]) => {
    await guard(addEntries(date, meal, items), 'journal')
    setAdded((n) => n + items.length)
    setPending(null)
    setQ('')
    setOff(null)
  }
  const known = (id: string) => !!foods?.some((f) => f.id === id)
  const row = (f: FoodDraft, onClick: () => void) => (
    <button key={f.id} className="food-row" onClick={onClick}>
      <span className="grow"><b className="ellipsis">{f.name || 'Produit sans nom'}</b><small className="ellipsis">{f.brand && `${f.brand} · `}pour 100 {f.unit}</small></span>
      <span className="num">{formatKcal(f.per100.kcal)}</span>
    </button>
  )
  const pickFood = (f: FoodDraft) => setPending({ k: 'qty', food: f })
  const offShown = off && off.q === query

  return (
    <>
      <Header title={MEAL_LABEL[meal]} sub={relativeDay(date)} back
        right={added > 0 && <button className="btn primary sm" onClick={() => nav(-1)}>Terminer ({added})</button>} />

      <div className="row" style={{ gap: 8 }}>
        <input className="input grow" type="search" enterKeyHint="search" aria-label="Rechercher un aliment" placeholder="Rechercher un aliment" value={q}
          onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && query.length > 1) void searchOff() }} />
        <button className="btn" style={{ padding: '0 14px' }} aria-label="Scanner un code-barres" onClick={() => { setError(''); setScanning(true) }}><IconBarcode /></button>
      </div>
      {busy && <p className="muted small">{busy}</p>}
      {error && <p className="notice small">{error}</p>}
      {added > 0 && <p className="small" role="status" style={{ color: 'var(--accent)', margin: '10px 0 0' }}>{added} aliment{added > 1 ? 's' : ''} ajouté{added > 1 ? 's' : ''}.</p>}

      {query.length > 1 ? (
        <>
          {mine.length > 0 && <><h2 className="section">Mes aliments</h2><div className="set-group">{mine.map((m) => row(m.food, () => pickFood(m.food)))}</div></>}
          {cq.length > 0 && <><h2 className="section">Aliments courants</h2><div className="set-group">{cq.map((m) => row(m.food, () => pickFood(m.food)))}</div></>}
          <h2 className="section">Produits emballés</h2>
          {offShown && off.list && (off.list.length
            ? <div className="set-group">{off.list.map((p) => row(p.food, async () => { const mineToo = await getFood(p.food.id); if (mineToo) pickFood(mineToo); else pickOff(p) }))}</div>
            : <div className="empty">Aucun produit trouvé.</div>)}
          {offShown && off.error && <p className="notice small" style={{ marginBottom: 10 }}>{off.error}</p>}
          {(!offShown || off.error || !off.list) && (
            <button className="btn block" disabled={!!offShown && !off.error} onClick={searchOff}>{offShown && !off.error ? 'Recherche…' : `Chercher « ${query} » en ligne`}</button>
          )}
        </>
      ) : (
        <>
          {copies.length > 0 && (
            <><h2 className="section">Copier un repas</h2><div className="set-group">
              {copies.map((g) => (
                <button key={g[0].date} className="food-row" onClick={() => setPending({ k: 'items', title: `${MEAL_LABEL[meal]} · ${relativeDay(g[0].date)}`, items: g })}>
                  <span className="grow"><b className="ellipsis">{relativeDay(g[0].date)}</b><small className="ellipsis">{g.map((e) => e.name).join(', ')}</small></span>
                  <span className="num">{formatKcal(sumMacros(g).kcal)}</span>
                </button>
              ))}
            </div></>
          )}
          {!!saved?.length && (
            <><h2 className="section">Mes repas</h2><div className="set-group">
              {saved.map((m) => (
                <button key={m.id} className="food-row" onClick={() => setPending({ k: 'items', title: m.name, items: m.items, saved: m })}>
                  <span className="grow"><b className="ellipsis">{m.name}</b><small className="ellipsis">{m.items.map((i) => i.name).join(', ')}</small></span>
                  <span className="num">{formatKcal(sumMacros(m.items).kcal)}</span>
                </button>
              ))}
            </div></>
          )}
          {recents.length > 0 && <><h2 className="section">Récents</h2><div className="set-group">{recents.map((f) => row(f, () => pickFood(f)))}</div></>}
        </>
      )}
      <button className="list-item" style={{ marginTop: 14 }} onClick={() => setPending({ k: 'form', food: blankFood(query), empty: ALL })}>
        <span className="grow">Créer un aliment</span><IconChev />
      </button>
      <p className="muted" style={{ fontSize: 12, marginTop: 16 }}>
        Données : <a href="https://ciqual.anses.fr/" target="_blank" rel="noreferrer"><u>Anses, table Ciqual 2025</u></a> et <a href="https://fr.openfoodfacts.org/" target="_blank" rel="noreferrer"><u>Open Food Facts</u></a> (licence ODbL).
      </p>

      {scanning && <Scanner onCode={onCode} onClose={() => setScanning(false)} />}
      {pending?.k === 'qty' && (
        <QtySheet key={pending.food.id} food={pending.food} qty={lastQty.get(pending.food.id) ?? null} submitLabel="Ajouter" onClose={() => setPending(null)}
          onSubmit={async (qty) => {
            const f = pending.food
            await guard(saveFood(f), 'aliment')
            await add([{ foodId: f.id, name: f.name, brand: f.brand, unit: f.unit, per100: f.per100, portion: f.portion, qty }])
          }}>
          <button className="btn ghost block" style={{ marginTop: 6 }} onClick={() => setPending({ k: 'form', food: pending.food, known: known(pending.food.id) })}>Corriger cet aliment</button>
        </QtySheet>
      )}
      {pending?.k === 'form' && (
        <FoodForm key={pending.food.id} initial={pending.food} empty={pending.empty} notice={pending.notice ?? (pending.known ? 'La correction vaut pour les prochains ajouts ; le journal passé ne change pas.' : undefined)} onClose={() => setPending(null)}
          onSave={async (f) => { await guard(saveFood(f), 'aliment'); setPending({ k: 'qty', food: f }) }}
          onDelete={pending.known ? async () => {
            if (!(await ask('Supprimer cet aliment ? Le journal passé ne change pas.', 'Supprimer'))) return
            await guard(deleteFood(pending.food.id), 'aliment')
            setPending(null)
          } : undefined} />
      )}
      {pending?.k === 'items' && (
        <ItemsSheet title={pending.title} items={pending.items} onClose={() => setPending(null)} onAdd={() => add(pending.items)}>
          {pending.saved && <button className="btn danger block" style={{ marginTop: 6 }} onClick={async () => {
            if (!(await ask('Supprimer ce repas enregistré ?', 'Supprimer'))) return
            await guard(deleteMeal(pending.saved!.id), 'repas')
            setPending(null)
          }}>Supprimer ce repas</button>}
        </ItemsSheet>
      )}
    </>
  )
}
