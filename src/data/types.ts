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
