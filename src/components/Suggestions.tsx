import { useEffect, useMemo, useState } from 'react'
import { useFoods, useNutrition, useRecentEntries, useSavedMeals } from '../data/hooks'
import { addEntries, saveFood, setSuggested } from '../data/repo'
import { MEAL_LABEL, MEALS, type FoodItem, type Macros, type Meal } from '../data/types'
import { formatNum } from '../lib/format'
import { loadCiqual, mealNow, type FoodDraft } from '../lib/food'
import { guard } from '../lib/guard'
import { formatKcal } from '../lib/nutrition'
import { suggest, type Suggestion, type SuggestResult } from '../lib/suggest'
import { ItemsSheet, QtySheet } from './FoodSheets'
import { IconChev } from './Icons'
import Sheet from './Sheet'

const NUTRIENT = { p: 'protéines', c: 'glucides', f: 'lipides' }
type Props = { date: string; target: Macros; eaten: Macros; /** eaten compte aussi des repas prévus */ planned?: boolean }

/** « Compléter ma journée » : replié par défaut, rien n'est chargé ni calculé avant l'ouverture. */
export default function Suggestions(props: Props) {
  const [open, setOpen] = useState(false)
  return (
    <section className="suggest">
      <button className="toggle" aria-expanded={open} onClick={() => setOpen(!open)}><span className="grow">Compléter ma journée</span><IconChev /></button>
      {open && <Content {...props} />}
    </section>
  )
}

function Content({ date, target, eaten, planned }: Props) {
  const profile = useNutrition()
  const foods = useFoods()
  const recent = useRecentEntries()
  const meals = useSavedMeals()
  const [ciqual, setCiqual] = useState<Map<string, FoodDraft> | null>(null)
  const [picked, setPicked] = useState<Suggestion | null>(null)
  const [meal, setMeal] = useState<Meal>(mealNow)
  const [showHidden, setShowHidden] = useState(false)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState('')

  useEffect(() => {
    let on = true
    // Table absente (jamais chargée et hors ligne) : on garde les aliments et repas de l'utilisateur.
    loadCiqual().then((l) => on && setCiqual(new Map(l.map((x) => [x.food.id, x.food]))), () => on && setCiqual(new Map()))
    return () => { on = false }
  }, [])

  const hidden = profile?.noSuggest ?? []
  const r = useMemo(
    () => profile && foods && recent && meals && ciqual
      ? suggest({ goal: profile.goal, target, eaten, foods, recent, meals, ciqual, hidden: new Set((profile.noSuggest ?? []).map((x) => x.id)) })
      : null,
    [profile, foods, recent, meals, ciqual, target, eaten],
  )
  if (!r) return <p className="why muted small">Calcul…</p>

  const add = async (s: Suggestion, items: FoodItem[], to: Meal) => {
    setBusy(true)
    try {
      if (s.food) await guard(saveFood(s.food), 'aliment')
      await guard(addEntries(date, to, items), 'journal')
      setDone(`${s.name} : ajouté (${MEAL_LABEL[to].toLowerCase()}).`)
      setPicked(null)
    } finally {
      setBusy(false)
    }
  }
  const open = (s: Suggestion) => { setMeal(mealNow()); setPicked(s) }
  const options = picked && (
    <>
      <div className="field-label">Ajouter à</div>
      <div className="filter-chips">
        {MEALS.map((m) => <button key={m} type="button" className={`cat-pill${meal === m ? ' on' : ''}`} onClick={() => setMeal(m)}>{MEAL_LABEL[m]}</button>)}
      </div>
      <button className="btn ghost block" onClick={async () => { await guard(setSuggested(picked, false), 'suggestions'); setPicked(null) }}>Ne plus proposer</button>
    </>
  )

  return (
    <>
      {done && <p className="why small" role="status" style={{ color: 'var(--accent)' }}>{done}</p>}
      <p className="why muted small">{planned && 'Repas prévus compris. '}{explain(r, target)}</p>
      {r.state === 'list' && r.list.map((s) => (
        <div key={s.id} className="line">
          <button className="food-row" onClick={() => open(s)}>
            <span className="grow" style={{ minWidth: 0 }}>
              <b className="ellipsis">{s.name}</b>
              <small className="num">{s.food ? `${formatNum(s.items[0].qty)} ${s.items[0].unit}${s.pieces ? ` (${s.pieces})` : ''}` : 'Repas enregistré'} · {formatKcal(s.total.kcal)} kcal</small>
            </span>
            <span className="num" style={{ whiteSpace: 'nowrap' }}>+{Math.round(s.total[r.focus])} g</span>
          </button>
          <button className="icon-btn" aria-label={`Ajouter : ${s.name}`} disabled={busy} onClick={() => add(s, s.items, mealNow())}>+</button>
        </div>
      ))}
      {hidden.length > 0 && <div className="foot"><button className="link-btn small" onClick={() => setShowHidden(true)}>Aliments masqués ({hidden.length})</button></div>}

      {picked?.food && (
        <QtySheet key={picked.id} food={picked.food} qty={picked.items[0].qty} submitLabel="Ajouter" onClose={() => setPicked(null)}
          onSubmit={(qty) => add(picked, [{ ...picked.items[0], qty }], meal)}>{options}</QtySheet>
      )}
      {picked && !picked.food && <ItemsSheet title={picked.name} items={picked.items} onClose={() => setPicked(null)} onAdd={() => add(picked, picked.items, meal)}>{options}</ItemsSheet>}
      {showHidden && hidden.length > 0 && (
        <Sheet title="Aliments masqués" onClose={() => setShowHidden(false)}>
          <div className="set-group">
            {hidden.map((h) => (
              <div key={h.id} className="food-row"><span className="grow"><b>{h.name}</b></span>
                <button className="btn sm" aria-label={`Réafficher : ${h.name}`} onClick={() => guard(setSuggested(h, true), 'suggestions')}>Réafficher</button></div>
            ))}
          </div>
        </Sheet>
      )}
    </>
  )
}

/** Ce qui manque, ou pourquoi rien n'est proposé */
function explain(r: SuggestResult, target: Macros) {
  const kcal = `${formatKcal(r.kcalLeft)} kcal`
  if (r.state === 'list') return `Il manque ${Math.round(r.gap)} g de ${NUTRIENT[r.focus]}. Quantités calculées pour tenir dans les ${kcal} restantes. La liste est recalculée après chaque ajout.`
  const protein = r.proteinGap > 0 ? ` Il manque ${Math.round(r.proteinGap)} g de protéines, mais les combler ferait dépasser ta cible.` : ''
  switch (r.reason) {
    case 'full':
      return `${r.kcalLeft >= 0 ? 'Calories du jour atteintes ou presque' : 'Cible de calories dépassée'} : rien à ajouter.${protein}`
    case 'losing':
      return `Protéines atteintes. Il reste ${kcal} (${Math.round((r.kcalLeft / target.kcal) * 100)} % de ta cible) : en perte de poids, inutile de les finir.`
    case 'balanced':
      return 'Protéines, glucides et lipides sont à moins de 10 % de leur cible : rien à compléter.'
    default:
      return `Aucun aliment ne convient pour les ${kcal} restantes.${protein}`
  }
}
