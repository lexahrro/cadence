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
  /** Muscu : ordre des exercices de la séance */
  exerciseIds: string[]
}

export interface Exercise extends SyncFields {
  name: string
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
  exerciseIds: string[]
}

export const SPORT_LABEL: Record<Sport, string> = {
  workout: 'Muscu',
  run: 'Course',
  tennis: 'Tennis',
}
