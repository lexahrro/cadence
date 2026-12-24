/**
 * « Compléter ma journée » : aliments et quantités pour combler ce qui manque, sans dépasser les
 * calories restantes. Priorité aux protéines, puis aux glucides, puis aux lipides. Fonctions pures.
 */
import type { Food, FoodEntry, FoodItem, Goal, Macros, SavedMeal } from '../data/types'
import { looksWrong, norm, sumMacros, type FoodDraft } from './food'

type Focus = 'p' | 'c' | 'f'

/** Écart ignoré : moins de 10 % de la cible */
export const GAP_IGNORED = 0.1
/** En perte de poids, protéines atteintes : on ne propose rien tant qu'il reste moins de 20 % des calories. */
export const LOSE_KCAL_LEFT = 0.2
/** Trop peu de calories restantes pour proposer quoi que ce soit */
const MIN_KCAL = 50
const MAX_SUGGESTIONS = 5
/** Aliments et repas de l'utilisateur en premier, puis la liste courte */
const MAX_OWN = 3

/** Part minimale des calories venant du nutriment cherché, pour les aliments de l'utilisateur */
const FOOD_SHARE: Record<Focus, number> = { p: 0.35, c: 0.55, f: 0.6 }
const MEAL_SHARE: Record<Focus, number> = { p: 0.25, c: 0.45, f: 0.45 }
/** Apport minimal (g) pour qu'une suggestion vaille la peine */
const MIN_GAIN: Record<Focus, number> = { p: 8, c: 15, f: 5 }
const KCAL_PER_G: Record<Focus, number> = { p: 4, c: 4, f: 9 }

interface Common {
  /** Code Ciqual : les valeurs viennent de la table */
  code: string
  name: string
  /** Une seule suggestion par famille */
  family: string
  /** Quantité maximale raisonnable en une fois, et pas d'arrondi (poids d'une pièce s'il y a lieu), en g */
  max: number
  step: number
  piece?: [string, string]
}

/** Liste courte, par ordre de préférence. */
const COMMON: Record<Focus, Common[]> = {
  p: [
    { code: '36018', name: 'Blanc de poulet, cuit', family: 'volaille', max: 200, step: 10 },
    { code: '19644', name: 'Fromage blanc 0 %', family: 'laitage', max: 300, step: 50 },
    { code: '26039', name: 'Thon au naturel, égoutté', family: 'poisson', max: 150, step: 10 },
    { code: '28900', name: 'Jambon cuit supérieur', family: 'jambon', max: 120, step: 40, piece: ['tranche', 'tranches'] },
    { code: '22010', name: 'Œufs durs', family: 'oeuf', max: 150, step: 50, piece: ['œuf', 'œufs'] },
    { code: '6251', name: 'Steak haché 5 %, cuit', family: 'boeuf', max: 200, step: 10 },
    { code: '25997', name: 'Cabillaud, cuit', family: 'poisson', max: 200, step: 10 },
    { code: '36306', name: 'Escalope de dinde, cuite', family: 'volaille', max: 200, step: 10 },
    { code: '10007', name: 'Crevettes, cuites', family: 'crevettes', max: 150, step: 10 },
    { code: '20904', name: 'Tofu nature', family: 'tofu', max: 200, step: 10 },
  ],
  c: [
    { code: '9104', name: 'Riz blanc, cuit', family: 'riz', max: 250, step: 10 },
    { code: '13005', name: 'Banane', family: 'fruit', max: 240, step: 120, piece: ['banane', 'bananes'] },
    { code: '9811', name: 'Pâtes, cuites', family: 'pates', max: 250, step: 10 },
    { code: '7100', name: 'Pain de campagne', family: 'pain', max: 120, step: 30, piece: ['tranche', 'tranches'] },
    { code: '32140', name: 'Flocons d’avoine', family: 'avoine', max: 80, step: 10 },
    { code: '4003', name: 'Pommes de terre à l’eau', family: 'tubercule', max: 300, step: 10 },
    { code: '9683', name: 'Semoule, cuite', family: 'semoule', max: 220, step: 10 },
    { code: '4102', name: 'Patate douce, cuite', family: 'tubercule', max: 300, step: 10 },
    { code: '13038', name: 'Compote de pomme', family: 'compote', max: 200, step: 100, piece: ['pot', 'pots'] },
    { code: '20587', name: 'Lentilles, cuites', family: 'legumineuse', max: 250, step: 10 },
    { code: '9341', name: 'Quinoa, cuit', family: 'quinoa', max: 220, step: 10 },
    { code: '13046', name: 'Raisins secs', family: 'fruit', max: 40, step: 10 },
    { code: '7352', name: 'Galettes de riz soufflé', family: 'galette', max: 40, step: 8, piece: ['galette', 'galettes'] },
  ],
  f: [
    { code: '15000', name: 'Amandes', family: 'coque', max: 40, step: 5 },
    { code: '13004', name: 'Avocat', family: 'avocat', max: 150, step: 75, piece: ['demi-avocat', 'demi-avocats'] },
    { code: '17270', name: 'Huile d’olive', family: 'huile', max: 20, step: 10, piece: ['cuillère à soupe', 'cuillères à soupe'] },
    { code: '26229', name: 'Saumon, cuit', family: 'poisson', max: 150, step: 10 },
    { code: '12115', name: 'Emmental', family: 'fromage', max: 40, step: 10 },
    { code: '15202', name: 'Beurre de cacahuète', family: 'cacahuete', max: 30, step: 5 },
    { code: '15005', name: 'Noix', family: 'coque', max: 40, step: 5 },
  ],
}

export interface Suggestion {
  /** Aliment ou repas enregistré : sert aussi à « Ne plus proposer » */
  id: string
  name: string
  /** Équivalent en pièces, par exemple « 2 œufs » */
  pieces?: string
  items: FoodItem[]
  /** Aliment à garder sur le compte lors de l'ajout ; absent pour un repas enregistré */
  food?: FoodDraft
  total: Macros
}

export type SuggestResult =
  | { state: 'list'; focus: Focus; gap: number; kcalLeft: number; list: Suggestion[] }
  /** Rien à proposer, et pourquoi */
  | { state: 'none'; reason: 'full' | 'losing' | 'balanced' | 'nofit'; proteinGap: number; kcalLeft: number }

export interface SuggestInput {
  goal: Goal
  target: Macros
  eaten: Macros
  foods: Food[]
  /** Entrées récentes, la plus récente d'abord */
  recent: FoodEntry[]
  meals: SavedMeal[]
  /** Aliments Ciqual par id (« cq:<code> ») */
  ciqual: Map<string, FoodDraft>
  hidden: Set<string>
}

const r1 = (n: number) => Math.round(n * 10) / 10

/** Quantité qui comble l'écart, arrondie au pas, sans dépasser le maximum ni les calories restantes ; 0 si rien ne convient. */
function quantity(per100: Macros, focus: Focus, gap: number, kcalLeft: number, max: number, step: number) {
  if (per100[focus] <= 0 || per100.kcal <= 0) return 0
  const wanted = Math.max(1, Math.round((gap / per100[focus]) * 100 / step)) * step
  const byKcal = Math.floor((kcalLeft / per100.kcal) * 100 / step + 1e-9) * step
  return r1(Math.min(wanted, Math.floor(max / step + 1e-9) * step, byKcal))
}

export function suggest({ goal, target, eaten, foods, recent, meals, ciqual, hidden }: SuggestInput): SuggestResult {
  const left = { kcal: target.kcal - eaten.kcal, p: target.p - eaten.p, c: target.c - eaten.c, f: target.f - eaten.f }
  const short = (k: Focus) => target[k] > 0 && left[k] >= target[k] * GAP_IGNORED
  const none = (reason: Extract<SuggestResult, { state: 'none' }>['reason']): SuggestResult =>
    ({ state: 'none', reason, proteinGap: short('p') ? left.p : 0, kcalLeft: left.kcal })

  if (left.kcal < MIN_KCAL) return none('full')
  if (goal === 'lose' && !short('p') && left.kcal <= target.kcal * LOSE_KCAL_LEFT) return none('losing')
  const focus = (['p', 'c', 'f'] as const).find(short)
  if (!focus) return none('balanced')

  const gap = left[focus]
  const minGain = Math.min(MIN_GAIN[focus], gap / 2)
  const share = (m: Macros) => (m.kcal > 0 ? (m[focus] * KCAL_PER_G[focus]) / m.kcal : 0)
  const ofFood = (food: FoodDraft, max: number, step: number, name = food.name, piece?: Common['piece']): Suggestion | null => {
    const qty = quantity(food.per100, focus, gap, left.kcal, max, step)
    const items = [{ foodId: food.id, name: food.name, brand: food.brand, unit: food.unit, per100: food.per100, portion: food.portion, qty }]
    const total = sumMacros(items)
    if (qty <= 0 || total[focus] < minGain) return null
    const n = Math.round(qty / step)
    return { id: food.id, name, food, items, total, ...(piece ? { pieces: `${n} ${piece[n > 1 ? 1 : 0]}` } : {}) }
  }

  // Aliments déjà mangés : les plus fréquents d'abord, quantités proches de la dernière fois
  const used = new Map<string, { n: number; qty: number }>()
  for (const e of recent) {
    const u = used.get(e.foodId)
    if (u) u.n++
    else used.set(e.foodId, { n: 1, qty: e.qty })
  }
  const byId = new Map(foods.map((f) => [f.id, f]))
  const mine = [...used].sort((a, b) => b[1].n - a[1].n).flatMap(([id, u]) => {
    const f = byId.get(id)
    // Valeurs incohérentes écartées ; pas de boisson sucrée pour combler les glucides
    if (!f || hidden.has(id) || looksWrong(f.per100) || share(f.per100) < FOOD_SHARE[focus] || (focus === 'c' && f.unit === 'ml')) return []
    const step = f.portion ? f.portion / 2 : u.qty < 50 ? 5 : 10
    return ofFood({ id: f.id, source: f.source, name: f.name, brand: f.brand, unit: f.unit, per100: f.per100, portion: f.portion }, Math.max(u.qty * 1.5, step), step) ?? []
  })
  const saved = meals.flatMap((m): Suggestion[] => {
    const total = sumMacros(m.items)
    if (hidden.has(m.id) || m.items.some((i) => hidden.has(i.foodId)) || total.kcal > left.kcal || share(total) < MEAL_SHARE[focus] || total[focus] < minGain) return []
    return [{ id: m.id, name: m.name, items: m.items, total }]
  }).sort((a, b) => Math.abs(gap - a.total[focus]) - Math.abs(gap - b.total[focus])).slice(0, 1)
  const own = [...mine.slice(0, MAX_OWN - saved.length), ...saved]

  // Liste courte : ce qui comble au moins la moitié de l'écart d'abord, une suggestion par famille
  const words = new Set(own.map((s) => norm(s.name).split(' ')[0]))
  const families = new Set<string>()
  const common = COMMON[focus]
    .flatMap((c) => {
      const food = ciqual.get(`cq:${c.code}`)
      if (!food || hidden.has(food.id) || own.some((s) => s.id === food.id) || words.has(norm(food.name).split(' ')[0])) return []
      const s = ofFood(food, c.max, c.step, c.name, c.piece)
      return s ? [{ s, family: c.family, weak: s.total[focus] < gap * 0.5 }] : []
    })
    .sort((a, b) => Number(a.weak) - Number(b.weak))
    .filter((c) => (families.has(c.family) ? false : (families.add(c.family), true)))
    .map((c) => c.s)

  const list = [...own, ...common].slice(0, MAX_SUGGESTIONS)
  return list.length ? { state: 'list', focus, gap, kcalLeft: left.kcal, list } : none('nofit')
}
