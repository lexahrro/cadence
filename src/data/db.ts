import Dexie, { type EntityTable } from 'dexie'
import type { Exercise, Food, FoodEntry, NutritionProfile, PlannedMeal, Recipe, SavedMeal, Session, Template, WeighIn, WorkoutSet } from './types'

export const db = new Dexie('cadence') as Dexie & {
  sessions: EntityTable<Session, 'id'>
  exercises: EntityTable<Exercise, 'id'>
  sets: EntityTable<WorkoutSet, 'id'>
  templates: EntityTable<Template, 'id'>
  weights: EntityTable<WeighIn, 'id'>
  nutrition: EntityTable<NutritionProfile, 'id'>
  foods: EntityTable<Food, 'id'>
  entries: EntityTable<FoodEntry, 'id'>
  meals: EntityTable<SavedMeal, 'id'>
  recipes: EntityTable<Recipe, 'id'>
  plans: EntityTable<PlannedMeal, 'id'>
  /** Copie locale du catalogue commun, jamais modifiée directement (voir sync.ts) */
  catalog: EntityTable<Recipe, 'id'>
}

// updatedAt est indexé partout : la synchro v2 pourra demander "tout ce qui a changé depuis T".
db.version(1).stores({
  sessions: 'id, date, sport, status, updatedAt',
  exercises: 'id, name, updatedAt',
  sets: 'id, sessionId, exerciseId, [exerciseId+doneAt], updatedAt',
  templates: 'id, name, updatedAt',
})

// v2 : exerciseIds → blocks (bi-sets).
// exerciseIds est conservé (liste aplatie des blocs) pour qu'une ancienne version de l'app
// encore en cache sur un appareil puisse lire les données sans planter.
const toBlocks = (r: any) => {
  if (!Array.isArray(r.blocks)) r.blocks = (r.exerciseIds ?? []).map((id: string) => [id])
  r.exerciseIds = r.blocks.flat()
}
db.version(2)
  .stores({
    sessions: 'id, date, sport, status, updatedAt',
    exercises: 'id, name, updatedAt',
    sets: 'id, sessionId, exerciseId, [exerciseId+doneAt], updatedAt',
    templates: 'id, name, updatedAt',
  })
  .upgrade(async (tx) => {
    await tx.table('sessions').toCollection().modify(toBlocks)
    await tx.table('templates').toCollection().modify(toBlocks)
  })

// v3 : remet exerciseIds sur les données migrées par la v2
db.version(3)
  .stores({
    sessions: 'id, date, sport, status, updatedAt',
    exercises: 'id, name, updatedAt',
    sets: 'id, sessionId, exerciseId, [exerciseId+doneAt], updatedAt',
    templates: 'id, name, updatedAt',
  })
  .upgrade(async (tx) => {
    await tx.table('sessions').toCollection().modify(toBlocks)
    await tx.table('templates').toCollection().modify(toBlocks)
  })

// v4 : nutrition (pesées, profil). Nouvelles tables seulement, les autres sont inchangées.
db.version(4).stores({
  weights: 'id, date, updatedAt',
  nutrition: 'id, updatedAt',
})

// v5 : journal alimentaire (aliments, entrées du journal, repas enregistrés). Nouvelles tables seulement.
db.version(5).stores({
  foods: 'id, updatedAt',
  entries: 'id, date, updatedAt',
  meals: 'id, name, updatedAt',
})

// v6 : recettes personnelles, menu, copie du catalogue commun. Nouvelles tables seulement.
db.version(6).stores({
  recipes: 'id, name, updatedAt',
  plans: 'id, date, updatedAt',
  catalog: 'id, name, updatedAt',
})

export { toBlocks }

/** Demande au navigateur de ne pas purger les données locales. */
export function requestPersistence() {
  navigator.storage?.persist?.().catch(() => {})
}
