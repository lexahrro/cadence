/** Recettes et menu : quantités, part comptée dans le journal, recettes adaptées à la cible. */
import type { FoodItem, Macros, Meal, NutritionProfile, PlannedMeal, Recipe } from '../data/types'
import { MEALS } from '../data/types'
import { sumMacros } from './food'

export const DEFAULT_PEOPLE = 2
export const DEFAULT_SHARE = 60

/** Personnes et part proposées pour un nouveau repas. Petit-déjeuner et collation : chacun le sien. */
export function habits(p: Pick<NutritionProfile, 'people' | 'share'> | null | undefined, meal?: Meal | null) {
  const people = p?.people ?? DEFAULT_PEOPLE
  if (people === 1 || meal === 'breakfast' || meal === 'snack') return { people: 1, share: 100 }
  return { people, share: p?.share ?? DEFAULT_SHARE }
}

const scale = (m: Macros, k: number): Macros => ({ kcal: m.kcal * k, p: m.p * k, c: m.c * k, f: m.f * k })

/** Calories et macros de ma part */
export const partOf = (r: Pick<Recipe, 'items' | 'servings'>, v: { people: number; share: number }) =>
  scale(sumMacros(r.items), (v.people / r.servings) * (v.share / 100))

const r2 = (n: number) => Math.round(n * 100) / 100

/** Ma part sous forme d'une seule ligne de journal : poids du plat (ingrédients crus) et valeurs pour 100 g. */
export function toEntry(r: Recipe, v: { people: number; share: number }): FoodItem {
  const weight = r.items.reduce((n, i) => n + i.qty, 0)
  const m = scale(sumMacros(r.items), weight ? 100 / weight : 0)
  const qty = Math.round(weight * (v.people / r.servings) * (v.share / 100))
  return { foodId: `rc:${r.id}`, name: r.name, brand: '', unit: 'g', per100: { kcal: r2(m.kcal), p: r2(m.p), c: r2(m.c), f: r2(m.f) }, portion: qty || null, qty }
}

/** Poids de chaque repas dans la journée, pour répartir ce qui reste */
const WEIGHT: Record<Meal, number> = { breakfast: 25, lunch: 35, dinner: 30, snack: 10 }

/**
 * Calories à viser pour un repas : ce qui reste du jour, réparti entre ce repas et les autres encore vides.
 * La collation n'est pas réservée : elle est facultative.
 */
export function mealBudget(left: number, meal: Meal, filled: Set<Meal>) {
  const open = MEALS.filter((m) => m === meal || (m !== 'snack' && !filled.has(m)))
  return Math.max(0, (left * WEIGHT[meal]) / open.reduce((n, m) => n + WEIGHT[m], 0))
}

/** Adaptée : entre 60 % et 110 % des calories visées pour ce repas */
export const fits = (kcal: number, budget: number) => kcal >= budget * 0.6 && kcal <= budget * 1.1

export const toCheck = (r: Pick<Recipe, 'items'>) => r.items.filter((i) => i.check).length

export const byId = <T extends { id: string }>(list: T[] | undefined) => new Map((list ?? []).map((x) => [x.id, x]))

/** Ma part d'un repas prévu (null si la recette n'existe plus) */
export const planMacros = (p: PlannedMeal, recipes: Map<string, Recipe>) => {
  const r = recipes.get(p.recipeId)
  return r ? partOf(r, p) : null
}
