export type Sport = 'workout' | 'run' | 'tennis' | 'ski'

/** Ordre d'affichage des sports (stats, calendrier, accueil) */
export const SPORTS: Sport[] = ['workout', 'run', 'tennis', 'ski']

/**
 * Champs communs à tous les enregistrements, pensés pour la synchro v2 :
 * - id : UUID généré côté client (pas d'auto-incrément) → pas de collision entre appareils
 * - updatedAt : horodatage de la dernière modif (résolution "last write wins")
 * - deletedAt : suppression logique, pour propager les suppressions
 */
export interface SyncFields {
  id: string
  createdAt: number
  updatedAt: number
  deletedAt: number | null
}

export interface Session extends SyncFields {
  sport: Sport
  /** Jour de la séance, format AAAA-MM-JJ (heure locale) */
  date: string
  /** 'active' = séance de muscu en cours */
  status: 'active' | 'done'
  startedAt: number | null
  durationMin: number | null
  note: string
  /** Course, ski (distance descendue) */
  distanceKm: number | null
  /** Ski : résumé de la journée. Optionnel, ignoré par une ancienne version de l'app. */
  ski?: SkiStats
  /** Muscu : modèle d'origine */
  templateId: string | null
  /**
   * Muscu : blocs d'exercices dans l'ordre. Un bloc d'un seul exercice = exercice classique,
   * deux ou plus = bi-set / tri-set / circuit (les exercices s'enchaînent, repos après le tour).
   */
  blocks: Block[]
  /**
   * Muscu : chrono par bloc, indexé par blockKey. Optionnel : absent des séances
   * plus anciennes, ignoré sans risque par une ancienne version de l'app.
   */
  blockTimers?: Record<string, BlockTimer>
  /**
   * Origine externe (ex. « ballejaune:159464649 ») pour ne jamais importer deux fois la même séance,
   * même supprimée ensuite. Optionnel, ignoré par une ancienne version de l'app.
   */
  externalId?: string
}

/** Ski : station, nombre de descentes, dénivelé descendu (m), vitesse max (km/h) */
export interface SkiStats {
  resort: string
  runs: number | null
  verticalM: number | null
  topSpeedKmh: number | null
  /** Fichiers Slopes partagés déjà comptés dans cette journée (identifiants d'activité) */
  sources?: string[]
  /** Fin de la journée (pour recalculer la durée quand on ajoute un 2e fichier du même jour) */
  endAt?: number
}

/** ms : temps cumulé arrêté ; since : début de la période en cours (null = arrêté) */
export interface BlockTimer { ms: number; since: number | null }

export const blockKey = (b: Block) => b.join('+')
export const timerMs = (t: BlockTimer | undefined, now: number) => (t ? t.ms + (t.since != null ? Math.max(0, now - t.since) : 0) : 0)

/** Liste d'ids d'exercices */
export type Block = string[]

export const CATEGORIES = ['Jambes', 'Dos', 'Pectoraux', 'Épaules', 'Bras', 'Abdos', 'Cardio'] as const
export type Category = (typeof CATEGORIES)[number]

export interface Exercise extends SyncFields {
  name: string
  /** Poids de corps : la charge saisie est un lest (0 = sans lest) */
  bodyweight?: boolean
  /**
   * Groupe musculaire. undefined = jamais classé (deviné d'après le nom au lancement) ;
   * null = laissé « Sans catégorie » par l'utilisateur (n'est plus deviné).
   */
  category?: Category | null
}

export interface WorkoutSet extends SyncFields {
  sessionId: string
  exerciseId: string
  reps: number
  weight: number
  restSec: number
  rpe: number | null
  doneAt: number
}

export interface Template extends SyncFields {
  name: string
  blocks: Block[]
}

export const blockLabel = (n: number) => (n === 2 ? 'Bi-set' : n === 3 ? 'Tri-set' : 'Circuit')
export const flatIds = (blocks: Block[]) => blocks.flat()

export const SPORT_LABEL: Record<Sport, string> = {
  workout: 'Muscu',
  run: 'Course',
  tennis: 'Tennis',
  ski: 'Ski',
}

/** "Tractions + Dips · Squat" */
export const describeBlocks = (blocks: Block[], names: Map<string, string>) =>
  blocks
    .map((b) => b.map((id) => names.get(id)).filter(Boolean).join(' + '))
    .filter(Boolean)
    .join(' · ')

// ---------- Nutrition ----------

/** Pesée : une par jour (id « w:AAAA-MM-JJ », donc pas de doublon entre appareils) */
export interface WeighIn extends SyncFields {
  date: string
  kg: number
}

export type Goal = 'lose' | 'maintain' | 'gain'
export const GOAL_LABEL: Record<Goal, string> = { lose: 'Perte', maintain: 'Maintien', gain: 'Prise de masse' }

/** Profil nutrition : un seul enregistrement par compte (id NUTRITION_ID) */
export interface NutritionProfile extends SyncFields {
  birthDate: string
  sex: 'm' | 'f'
  heightCm: number
  bodyFatPct: number | null
  /** Facteur d'activité moyen, séances comprises */
  activity: number
  goal: Goal
  /** Rythme visé en kg par semaine, toujours positif (ignoré en maintien) */
  rateKg: number
  /** Correction de la dépense quotidienne, issue des pesées (kcal, cumulée) */
  adjustKcal: number
  /** Cibles modifiées à la main ; null = calculées. Les glucides sont toujours le reste. */
  custom: { kcal: number; proteinG: number; fatG: number } | null
  /** Début du plan en cours : la tendance du poids est mesurée à partir de ce jour */
  since: string
  /** Prochaine vérification de la cible */
  reviewOn: string
  /** Aliments (id) et repas enregistrés à ne plus proposer dans « Compléter ma journée » */
  noSuggest?: { id: string; name: string }[]
  /** Personnes à table en général, et part du plat (en %) comptée dans le journal */
  people?: number
  share?: number
}
export const NUTRITION_ID = 'profile'

// ---------- Journal alimentaire ----------

export const MEALS = ['breakfast', 'lunch', 'dinner', 'snack'] as const
export type Meal = (typeof MEALS)[number]
export const MEAL_LABEL: Record<Meal, string> = { breakfast: 'Petit-déjeuner', lunch: 'Déjeuner', dinner: 'Dîner', snack: 'Collations' }

/** Calories (kcal), protéines, glucides et lipides (g) */
export interface Macros { kcal: number; p: number; c: number; f: number }

export interface FoodBase {
  name: string
  brand: string
  unit: 'g' | 'ml'
  /** Valeurs pour 100 g ou 100 ml */
  per100: Macros
  /** Poids d'une portion (g ou ml), si connu */
  portion: number | null
}

/**
 * Aliment déjà utilisé, créé ou corrigé sur ce compte. L'id dit d'où il vient :
 * « cq:<code> » Ciqual, « bc:<code-barres> » produit emballé, « me:<uuid> » aliment personnel.
 */
export interface Food extends SyncFields, FoodBase {
  /** 'me' = créé ou corrigé à la main : n'est plus remplacé par les données d'origine */
  source: 'ciqual' | 'off' | 'me'
}

/** Aliment consommé ou membre d'un repas enregistré : copie des valeurs, l'historique ne bouge plus. */
export interface FoodItem extends FoodBase {
  foodId: string
  /** Quantité en g ou ml */
  qty: number
}

export interface FoodEntry extends SyncFields, FoodItem {
  date: string
  meal: Meal
}

export interface SavedMeal extends SyncFields {
  name: string
  items: FoodItem[]
}

/** Ingrédient : l'aliment et sa quantité pour toute la recette, plus le texte d'origine (« 2 càs de crème »). */
export interface RecipeItem extends FoodItem {
  label: string
  /** Quantité estimée à l'import, à confirmer */
  check?: boolean
}

export type RecipeType = 'breakfast' | 'main' | 'other'

/** Recette du catalogue commun (table catalog) ou personnelle (table recipes). */
export interface Recipe extends SyncFields {
  name: string
  type: RecipeType
  minutes: number | null
  /** Nombre de personnes pour lequel les quantités sont données */
  servings: number
  items: RecipeItem[]
  steps: string[]
  note: string
}

/** Recette prévue à un repas */
export interface PlannedMeal extends SyncFields {
  date: string
  meal: Meal
  recipeId: string
  /** Copie du nom, affichée si la recette n'existe plus */
  name: string
  people: number
  /** Ma part du plat, en % */
  share: number
  /** Restes : repas prévu avec lequel la part est cuisinée */
  leftoverOf: string | null
  /** Entrée du journal créée par « Mangé ». Si elle est retirée du journal, le repas redevient prévu. */
  entryId: string | null
}
