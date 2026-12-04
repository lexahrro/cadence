export type Sport = 'workout' | 'run' | 'tennis'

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
  /** Course */
  distanceKm: number | null
  /** Muscu : modèle d'origine */
  templateId: string | null
  /**
   * Muscu : blocs d'exercices dans l'ordre. Un bloc d'un seul exercice = exercice classique,
   * deux ou plus = bi-set / tri-set / circuit (les exercices s'enchaînent, repos après le tour).
   */
  blocks: Block[]
}

/** Liste d'ids d'exercices */
export type Block = string[]

export interface Exercise extends SyncFields {
  name: string
  /** Poids de corps : la charge saisie est un lest (0 = sans lest) */
  bodyweight?: boolean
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
}

/** "Tractions + Dips · Squat" */
export const describeBlocks = (blocks: Block[], names: Map<string, string>) =>
  blocks
    .map((b) => b.map((id) => names.get(id)).filter(Boolean).join(' + '))
    .filter(Boolean)
    .join(' · ')
