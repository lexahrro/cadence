import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import Header from '../components/Header'
import { useEntries, useNutrition, usePlans, useRecipes, useWeights, type RecipeRow } from '../data/hooks'
import { isAdmin } from '../data/sync'
import { MEAL_LABEL, MEALS, type Meal, type RecipeType } from '../data/types'
import { formatShort, todayKey } from '../lib/dates'
import { norm, sumMacros } from '../lib/food'
import { currentWeight, formatKcal, targets } from '../lib/nutrition'
import { byId, fits, habits, mealBudget, partOf, planMacros, toCheck } from '../lib/recipes'

type Filter = 'all' | 'fit' | 'fast' | 'check'
const GROUPS: [RecipeType, string][] = [['main', 'Plats'], ['breakfast', 'Petits-déjeuners'], ['other', 'Entrées, desserts et sauces']]

/** Liste des recettes. Avec un jour et un repas dans l'adresse : choix d'une recette pour ce repas. */
export default function Recipes() {
  const nav = useNavigate()
  const [params] = useSearchParams()
  const day = params.get('date') ?? ''
  const meal = MEALS.find((m) => m === params.get('meal')) ?? null
  const picking = /^\d{4}-\d{2}-\d{2}$/.test(day) && meal !== null
  const date = picking ? day : todayKey()

  const recipes = useRecipes()
  const profile = useNutrition()
  const weights = useWeights()
  const plans = usePlans(date)
  const entries = useEntries(date)
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  if (!recipes || profile === undefined || !weights || !plans || !entries) return <Header title="Recettes" back />

  const kg = currentWeight(weights)
  const target = profile && kg != null ? targets(profile, kg, todayKey()).kcal : null
  const map = byId(recipes)
  const planned = plans.filter((p) => !p.eaten)
  const left = target == null ? null : target - sumMacros(entries).kcal - planned.reduce((n, p) => n + (planMacros(p, map)?.kcal ?? 0), 0)
  const budget = !picking || left == null ? null : mealBudget(left, meal, new Set<Meal>([...entries.map((e) => e.meal), ...planned.map((p) => p.meal)]))

  // Ma part telle qu'elle sera proposée ; sans repas choisi, celle d'un repas du type de la recette
  const myKcal = (r: RecipeRow) => partOf(r, habits(profile, meal ?? (r.type === 'breakfast' ? 'breakfast' : 'dinner')))
  const canEdit = (r: RecipeRow) => !r.shared || isAdmin()
  const checks = recipes.filter((r) => canEdit(r) && toCheck(r) > 0).length
  const words = norm(q).split(' ').filter(Boolean)
  const shown = recipes.filter((r) => {
    const key = norm([r.name, ...r.items.map((i) => i.label)].join(' '))
    if (!words.every((w) => key.includes(w))) return false
    if (filter === 'fit') return budget != null && fits(myKcal(r).kcal, budget)
    if (filter === 'fast') return r.minutes != null && r.minutes <= 15
    if (filter === 'check') return canEdit(r) && toCheck(r) > 0
    return true
  })
  const first: RecipeType = meal === 'breakfast' ? 'breakfast' : 'main'
  const groups = [...GROUPS].sort((a, b) => Number(b[0] === first) - Number(a[0] === first))
  const chips: [Filter, string][] = [['all', 'Toutes'], ...(budget != null ? [['fit', 'Adaptées à ma cible'] as [Filter, string]] : []), ['fast', '15 min max'], ...(checks ? [['check', `À vérifier (${checks})`] as [Filter, string]] : [])]
  const query = picking ? `?date=${date}&meal=${meal}` : ''

  return (
    <>
      <Header title={picking ? `${formatShort(date)}, ${MEAL_LABEL[meal].toLowerCase()}` : 'Recettes'} back
        sub={picking && left != null ? (left > 0 ? `Il reste ${formatKcal(left)} kcal à répartir ce jour-là` : 'Les calories de ce jour sont déjà atteintes') : undefined} />
      <input className="input" type="search" aria-label="Rechercher une recette ou un ingrédient" placeholder="Recette ou ingrédient" value={q} onChange={(e) => setQ(e.target.value)} style={{ marginBottom: 12 }} />
      <div className="filter-chips">
        {chips.map(([k, l]) => <button key={k} className={`cat-pill${filter === k ? ' on' : ''}`} aria-pressed={filter === k} onClick={() => setFilter(k)}>{l}</button>)}
      </div>
      {filter === 'fit' && budget != null && <p className="muted small" style={{ margin: '0 4px' }}>Ta part fait entre {formatKcal(budget * 0.6)} et {formatKcal(budget * 1.1)} kcal : ce qui reste du jour, réparti entre les repas encore vides.</p>}
      {filter === 'check' && <p className="muted small" style={{ margin: '0 4px' }}>Certaines quantités ont été estimées à l'import. Ouvre une recette pour les confirmer.</p>}
      {groups.map(([type, label]) => {
        const list = shown.filter((r) => r.type === type)
        return list.length > 0 && (
          <section key={type}>
            <h2 className="section">{label}</h2>
            <div className="set-group">
              {list.map((r) => {
                const m = myKcal(r)
                return (
                  <button key={r.id} className="food-row" onClick={() => nav(`/nutrition/recipes/${r.id}${query}`)}>
                    <span className="grow"><b>{r.name}</b><small className="num">{[r.minutes && `${r.minutes} min`, `${Math.round(m.p)} g de protéines`, !r.shared && 'perso'].filter(Boolean).join(' · ')}</small></span>
                    <span className="num">{formatKcal(m.kcal)}</span>
                  </button>
                )
              })}
            </div>
          </section>
        )
      })}
      {shown.length > 0 && <p className="muted small" style={{ margin: '10px 4px 0' }}>Calories et protéines pour ta part.</p>}
      {!shown.length && <div className="empty">{recipes.length ? 'Aucune recette ne correspond.' : 'Aucune recette pour le moment. Le catalogue commun se charge avec du réseau.'}</div>}
      <button className="btn block" style={{ marginTop: 14 }} onClick={() => nav('/nutrition/recipes/new/edit')}>Nouvelle recette</button>
    </>
  )
}
