/** Aliments : calculs, recherche locale (Ciqual et aliments déjà utilisés), Open Food Facts. */
import type { Food, FoodBase, FoodItem, Macros, Meal } from '../data/types'

/** Aliment prêt à être ajouté, enregistré ou non sur le compte */
export type FoodDraft = FoodBase & Pick<Food, 'id' | 'source'>

export const ZERO: Macros = { kcal: 0, p: 0, c: 0, f: 0 }
export const macrosOf = (i: Pick<FoodItem, 'per100' | 'qty'>): Macros => {
  const k = i.qty / 100
  return { kcal: i.per100.kcal * k, p: i.per100.p * k, c: i.per100.c * k, f: i.per100.f * k }
}
export const sumMacros = (items: Pick<FoodItem, 'per100' | 'qty'>[]) =>
  items.map(macrosOf).reduce((a, b) => ({ kcal: a.kcal + b.kcal, p: a.p + b.p, c: a.c + b.c, f: a.f + b.f }), ZERO)

const n1 = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: 1 })
export const formatQty = (i: FoodItem) => {
  const base = `${n1(i.qty)} ${i.unit}`
  if (!i.portion) return base
  const n = i.qty / i.portion
  return Math.abs(n * 2 - Math.round(n * 2)) < 0.01 ? `${n1(n)} portion${n >= 2 ? 's' : ''} · ${base}` : base
}

/** Repas proposé selon l'heure */
export const mealNow = (h = new Date().getHours()): Meal => (h < 11 ? 'breakfast' : h < 15 ? 'lunch' : h < 18 ? 'snack' : 'dinner')

/** Calories recalculées depuis les macros (4/4/9), pour repérer une saisie incohérente. */
export const kcalFromMacros = (m: Pick<Macros, 'p' | 'c' | 'f'>) => m.p * 4 + m.c * 4 + m.f * 9
/** Vrai si l'écart dépasse ce que fibres et arrondis expliquent (l'alcool et les édulcorants restent possibles). */
export const looksWrong = (m: Macros) => Math.abs(m.kcal - kcalFromMacros(m)) > Math.max(40, m.kcal * 0.25) || m.p + m.c + m.f > 105 || m.kcal > 905

// ---------- Recherche locale ----------

export const norm = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/œ/gi, 'oe').replace(/[^a-zA-Z0-9]+/g, ' ').trim().toLowerCase()

let ciqual: Promise<{ food: FoodDraft; key: string }[]> | undefined
/** Table Ciqual, chargée à la première recherche puis gardée en mémoire (disponible hors ligne). */
export function loadCiqual() {
  ciqual ??= import('../data/ciqual.json').then(
    (m) => (m.default.foods as [string, string, number, number, number, number][]).map(([code, name, kcal, p, c, f]) => ({
      food: { id: `cq:${code}`, source: 'ciqual' as const, name, brand: '', unit: 'g' as const, per100: { kcal, p, c, f }, portion: null },
      key: norm(name),
    })),
    (e) => { ciqual = undefined; throw e },
  )
  return ciqual
}

/**
 * Chaque mot cherché doit commencer un mot du nom. Classement : premier mot du nom d'abord,
 * puis mots entiers, puis noms courts (les aliments simples avant les plats composés).
 */
export function searchFoods<T extends { key: string }>(list: T[], query: string, max = 40): T[] {
  const tokens = norm(query).split(' ').filter(Boolean)
  if (!tokens.length) return []
  const scored: { x: T; s: number }[] = []
  for (const x of list) {
    const words = x.key.split(' ')
    let s = words.length
    let ok = true
    for (const t of tokens) {
      const i = words.findIndex((w) => w.startsWith(t))
      if (i < 0) { ok = false; break }
      const exact = words.some((w) => w === t || w === `${t}s`)
      s += i * 2 + (exact ? 0 : 15)
    }
    if (ok) scored.push({ x, s: s + (words[0].startsWith(tokens[0]) ? 0 : 20) })
  }
  return scored.sort((a, b) => a.s - b.s).slice(0, max).map((r) => r.x)
}

// ---------- Open Food Facts ----------

const FIELDS = 'code,product_name,product_name_fr,brands,product_quantity_unit,serving_quantity,nutriments'

/** Produit trouvé ; `missing` : valeurs absentes de la base, à compléter d'après l'étiquette. */
export interface OffProduct { food: FoodDraft; missing: (keyof Macros)[] }

const num = (v: unknown) => {
  const n = typeof v === 'string' ? parseFloat(v) : v
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : null
}
const r1 = (n: number) => Math.round(n * 10) / 10

export function parseOff(p: any): OffProduct | null {
  const code = String(p?.code ?? '')
  if (!/^\d{6,14}$/.test(code)) return null
  const n = p.nutriments ?? {}
  const kj = num(n['energy-kj_100g'])
  const kcal = num(n['energy-kcal_100g']) ?? (kj == null ? null : kj / 4.184)
  const [pr, c, f] = ['proteins_100g', 'carbohydrates_100g', 'fat_100g'].map((k) => num(n[k]))
  const brands = Array.isArray(p.brands) ? p.brands : String(p.brands ?? '').split(',')
  const portion = num(p.serving_quantity)
  return {
    missing: ([['kcal', kcal], ['p', pr], ['c', c], ['f', f]] as const).flatMap(([k, v]) => (v == null ? [k] : [])),
    food: {
      id: `bc:${code}`,
      source: 'off',
      name: String(p.product_name_fr || p.product_name || '').trim(),
      brand: String(brands[0] ?? '').replace(/^[a-z]{2}:/, '').trim(),
      unit: p.product_quantity_unit === 'ml' ? 'ml' : 'g',
      per100: { kcal: Math.round(kcal ?? 0), p: r1(pr ?? 0), c: r1(c ?? 0), f: r1(f ?? 0) },
      portion: portion && portion < 2000 ? r1(portion) : null,
    },
  }
}

class HttpError extends Error {
  status: number
  constructor(status: number) {
    super(`Open Food Facts : erreur ${status}.`)
    this.status = status
  }
}

async function getJson(url: string) {
  let r: Response
  try {
    r = await fetch(url, { signal: AbortSignal.timeout(12000) })
  } catch {
    throw new Error(navigator.onLine ? 'Open Food Facts ne répond pas. Réessaie dans un instant.' : 'Hors ligne : seuls Ciqual et tes aliments sont disponibles.')
  }
  if (r.status === 404) return null
  if (r.status === 429 || r.status === 503) throw new Error('Trop de recherches d’affilée : réessaie dans une minute.')
  if (!r.ok) throw new HttpError(r.status)
  return r.json().catch(() => { throw new Error('Réponse illisible d’Open Food Facts.') })
}

/** Produit par code-barres ; null s'il est absent de la base. */
export async function offProduct(code: string) {
  const j = await getJson(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=${FIELDS}`)
  return j?.product ? parseOff({ code, ...j.product }) : null
}

/** Recherche par nom, produits vendus en France. Lancée sur demande seulement (10 recherches/min autorisées). */
export async function offSearch(query: string) {
  // Caractères de syntaxe du moteur retirés : la saisie est du texte simple.
  const text = query.replace(/[^\p{L}\p{N}%' ]+/gu, ' ').trim()
  const search = (q: string) => getJson(`https://search.openfoodfacts.org/search?${new URLSearchParams({ q, langs: 'fr', page_size: '30', fields: FIELDS })}`)
  // Le moteur renomme parfois ses champs et répond alors 400 : mieux vaut une recherche sans filtre de pays que rien.
  const j = await search(`${text} countries:"en:france"`).catch((e) => {
    if (e instanceof HttpError && e.status === 400) return search(text)
    throw e
  })
  const seen = new Set<string>()
  return ((j?.hits ?? []) as unknown[]).map(parseOff).filter((x): x is OffProduct => {
    if (!x?.food.name) return false
    // Même produit sous plusieurs codes (formats différents) : une seule ligne
    const k = norm(`${x.food.name} ${x.food.brand}`) + JSON.stringify(x.food.per100)
    return seen.has(k) ? false : (seen.add(k), true)
  })
}

/** Clé de contrôle EAN-8, UPC-A, EAN-13 */
export function validBarcode(code: string) {
  if (!/^(\d{8}|\d{12}|\d{13})$/.test(code)) return false
  const d = [...code].map(Number)
  const check = d.pop()!
  const sum = d.reverse().reduce((a, x, i) => a + x * (i % 2 ? 1 : 3), 0)
  return (10 - (sum % 10)) % 10 === check
}
