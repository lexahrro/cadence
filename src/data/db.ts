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

// Maintient exerciseIds à jour à chaque écriture de blocks
for (const table of [db.sessions, db.templates] as const) {
  ;(table as Dexie.Table<any, string>).hook('creating', (_pk, obj) => {
    if (Array.isArray(obj.blocks)) obj.exerciseIds = obj.blocks.flat()
  })
  ;(table as Dexie.Table<any, string>).hook('updating', (mods: any) => {
    if (Array.isArray(mods.blocks)) return { exerciseIds: mods.blocks.flat() }
  })
}

// Une autre version de l'app (onglet ou PWA) met à jour la base : on recharge pour prendre le nouveau code.
db.on('versionchange', () => {
  db.close()
  location.reload()
  return false
})

export { toBlocks }

/** Demande au navigateur de ne pas purger les données locales. */
export function requestPersistence() {
  navigator.storage?.persist?.().catch(() => {})
}
