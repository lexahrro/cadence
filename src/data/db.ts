import Dexie, { type EntityTable } from 'dexie'
import type { Exercise, Session, Template, WorkoutSet } from './types'

export const db = new Dexie('cadence') as Dexie & {
  sessions: EntityTable<Session, 'id'>
  exercises: EntityTable<Exercise, 'id'>
  sets: EntityTable<WorkoutSet, 'id'>
  templates: EntityTable<Template, 'id'>
}

// updatedAt est indexé partout : la synchro v2 pourra demander "tout ce qui a changé depuis T".
db.version(1).stores({
  sessions: 'id, date, sport, status, updatedAt',
  exercises: 'id, name, updatedAt',
  sets: 'id, sessionId, exerciseId, [exerciseId+doneAt], updatedAt',
  templates: 'id, name, updatedAt',
})

// v2 : exerciseIds → blocks (bi-sets)
const toBlocks = (r: any) => {
  if (!r.blocks) r.blocks = (r.exerciseIds ?? []).map((id: string) => [id])
  delete r.exerciseIds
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

export { toBlocks }

/** Demande au navigateur de ne pas purger les données locales. */
export function requestPersistence() {
  navigator.storage?.persist?.().catch(() => {})
}
