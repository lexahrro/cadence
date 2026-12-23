/**
 * Calculs nutrition : métabolisme, cible de calories, macros, tendance du poids et correction.
 * Fonctions pures. Tous les résultats sont des estimations, affinées par les pesées.
 */
import type { NutritionProfile, WeighIn } from '../data/types'
import { addDays, dayKey, parseKey } from './dates'

/** 1 kg de poids ≈ 7 700 kcal → 1 kg/semaine ≈ 1 100 kcal/jour */
const KCAL_PER_KG_WEEK = 7700 / 7
export const PROTEIN_PER_KG = 2
export const FAT_PER_KG = 0.9
/** Lipides réduits à ce minimum quand la cible est trop basse pour les macros par défaut */
const FAT_MIN_PER_KG = 0.6

/** Niveaux d'activité moyens, séances de sport comprises */
export const ACTIVITIES = [
  { factor: 1.2, label: 'Sédentaire', sub: 'Travail assis, peu de marche, pas de sport' },
  { factor: 1.375, label: 'Légère', sub: '1 à 3 séances par semaine' },
  { factor: 1.55, label: 'Modérée', sub: '3 à 5 séances par semaine' },
  { factor: 1.725, label: 'Élevée', sub: '6 à 7 séances par semaine' },
  { factor: 1.9, label: 'Très élevée', sub: 'Métier physique et sport presque tous les jours' },
]

export const daysBetween = (from: string, to: string) => Math.round((parseKey(to).getTime() - parseKey(from).getTime()) / 86400000)
const shift = (k: string, n: number) => dayKey(addDays(parseKey(k), n))
const round10 = (n: number) => Math.round(n / 10) * 10
export const formatKcal = (n: number) => Math.round(n).toLocaleString('fr-FR')
export const formatKg = (n: number) => n.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
export const formatSigned = (n: number, f: (n: number) => string) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${f(Math.abs(n))}`

export function ageAt(birthDate: string, today: string) {
  const [y, m, d] = birthDate.split('-').map(Number)
  const [ty, tm, td] = today.split('-').map(Number)
  return ty - y - (tm < m || (tm === m && td < d) ? 1 : 0)
}

/** Plancher sous lequel Cadence ne propose jamais de descendre (repère courant sans suivi médical) */
export const kcalFloor = (sex: NutritionProfile['sex']) => (sex === 'm' ? 1500 : 1200)

/** Rythme signé en kg par semaine (négatif = perte) */
export const signedRate = (p: Pick<NutritionProfile, 'goal' | 'rateKg'>) => (p.goal === 'maintain' ? 0 : p.goal === 'lose' ? -p.rateKg : p.rateKg)

export function metabolism(p: NutritionProfile, weightKg: number, today: string) {
  const katch = p.bodyFatPct != null
  const bmr = katch
    ? 370 + 21.6 * weightKg * (1 - p.bodyFatPct! / 100)
    : 10 * weightKg + 6.25 * p.heightCm - 5 * ageAt(p.birthDate, today) + (p.sex === 'm' ? 5 : -161)
  return { bmr, formula: katch ? 'Katch-McArdle' : 'Mifflin-St Jeor', tdee: bmr * p.activity + p.adjustKcal }
}

/** Cibles calculées : calories arrondies à 10, protéines et lipides selon le poids, le reste en glucides. */
export function autoTargets(p: NutritionProfile, weightKg: number, today: string) {
  const { tdee } = metabolism(p, weightKg, today)
  const wanted = round10(tdee + signedRate(p) * KCAL_PER_KG_WEEK)
  const kcal = Math.max(kcalFloor(p.sex), wanted)
  let proteinG = Math.round(PROTEIN_PER_KG * weightKg)
  let fatG = Math.round(FAT_PER_KG * weightKg)
  const reduced = proteinG * 4 + fatG * 9 > kcal
  if (reduced) {
    fatG = Math.round(FAT_MIN_PER_KG * weightKg)
    proteinG = Math.min(proteinG, Math.max(0, Math.floor((kcal - fatG * 9) / 4)))
  }
  return { kcal, proteinG, fatG, floored: kcal > wanted, reduced }
}

export const carbsOf = (t: { kcal: number; proteinG: number; fatG: number }) => Math.round((t.kcal - t.proteinG * 4 - t.fatG * 9) / 4)

/** Cibles du jour : celles modifiées à la main, sinon celles calculées. */
export function targets(p: NutritionProfile, weightKg: number, today: string) {
  const auto = autoTargets(p, weightKg, today)
  const t = p.custom ?? auto
  return { kcal: t.kcal, proteinG: t.proteinG, fatG: t.fatG, carbsG: Math.max(0, carbsOf(t)), auto }
}

/** Points d'attention sur le profil et l'objectif (affichés, jamais bloquants). */
export function warnings(p: NutritionProfile, weightKg: number, today: string) {
  const out: string[] = []
  if (ageAt(p.birthDate, today) < 18) out.push('Ces formules sont prévues pour les adultes. Avant 18 ans, demande conseil à un médecin.')
  const pct = (p.rateKg / weightKg) * 100
  if (p.goal === 'lose') {
    if (weightKg / (p.heightCm / 100) ** 2 < 18.5) out.push('Ton poids est déjà bas pour ta taille : une perte de poids est déconseillée sans avis médical.')
    if (pct > 1) out.push(`Rythme rapide : plus de 1 % de ton poids par semaine. Risque de perdre du muscle ; vise ${formatKg(Math.floor(weightKg / 10) / 10)} kg ou moins.`)
  }
  if (p.goal === 'gain' && pct > 0.5) out.push('Rythme rapide : au-delà de 0,5 % de ton poids par semaine, le surplus est surtout de la graisse.')
  const auto = autoTargets(p, weightKg, today)
  if (auto.floored) out.push(`Cible limitée à ${formatKcal(auto.kcal)} kcal : ce rythme demanderait de manger trop peu. La perte sera plus lente que prévu.`)
  if (auto.reduced) out.push('Cible trop basse pour les macros habituelles : lipides et protéines sont réduits.')
  return out
}

// ---------- Poids ----------

/** Moyenne des pesées des 7 jours finissant à `date` inclus (null si aucune). */
export function average7(list: WeighIn[], date: string): number | null {
  const from = shift(date, -6)
  const l = list.filter((w) => w.date >= from && w.date <= date)
  return l.length ? l.reduce((a, w) => a + w.kg, 0) / l.length : null
}

/** Poids de référence : moyenne sur 7 jours à la date de la dernière pesée (liste triée par date). */
export const currentWeight = (list: WeighIn[]) => (list.length ? average7(list, list[list.length - 1].date) : null)

/** Pente du poids en kg par semaine (régression linéaire sur les pesées). */
export function weeklyTrend(list: WeighIn[]): number | null {
  if (list.length < 2) return null
  const xs = list.map((w) => daysBetween(list[0].date, w.date))
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length
  const my = list.reduce((a, w) => a + w.kg, 0) / list.length
  const den = xs.reduce((a, x) => a + (x - mx) ** 2, 0)
  return den ? (xs.reduce((a, x, i) => a + (x - mx) * (list[i].kg - my), 0) / den) * 7 : null
}

/** Première proposition 3 semaines après le début du plan ; 9 pesées = 3 par semaine. */
export const REVIEW_DAYS = 21
export const REVIEW_MIN_WEIGHINS = 9
const REVIEW_WINDOW = 28
/** En dessous de cet écart (kg/semaine), les variations normales du poids suffisent à l'expliquer. */
const REVIEW_TOLERANCE = 0.15
const REVIEW_MAX_KCAL = 250

export type Review =
  | { state: 'wait'; days: number; missing: number }
  | { state: 'ok'; trend: number }
  | { state: 'propose'; trend: number; planned: number; delta: number; kcal: number }

/** Compare la tendance réelle au rythme prévu depuis le début du plan. */
export function review(p: NutritionProfile, list: WeighIn[], today: string): Review {
  const start = [p.since, shift(today, -(REVIEW_WINDOW - 1))].sort()[1]
  const l = list.filter((w) => w.date >= start && w.date <= today)
  const days = Math.max(0, daysBetween(today, p.reviewOn))
  const missing = Math.max(0, REVIEW_MIN_WEIGHINS - l.length)
  const covered = l.length > 1 && daysBetween(l[0].date, l[l.length - 1].date) >= 14 && daysBetween(l[l.length - 1].date, today) <= 7
  const trend = weeklyTrend(l)
  const weight = currentWeight(list)
  if (days || missing || !covered || trend == null || weight == null) return { state: 'wait', days, missing: missing || (covered || days ? 0 : 1) }
  const planned = signedRate(p)
  if (Math.abs(planned - trend) < REVIEW_TOLERANCE) return { state: 'ok', trend }
  const raw = round10((planned - trend) * KCAL_PER_KG_WEEK)
  const cur = targets(p, weight, today).kcal
  const kcal = Math.max(Math.min(cur, kcalFloor(p.sex)), cur + Math.max(-REVIEW_MAX_KCAL, Math.min(REVIEW_MAX_KCAL, raw)))
  return kcal === cur ? { state: 'ok', trend } : { state: 'propose', trend, planned, delta: kcal - cur, kcal }
}
