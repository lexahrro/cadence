/**
 * Seul point d'écriture dans la base. Toute modif passe par ici pour que
 * updatedAt / deletedAt soient toujours tenus à jour (base de la synchro v2).
 */
import { db } from './db'
import type { Exercise, Session, Sport, SyncFields, Template, WorkoutSet } from './types'
import { todayKey } from '../lib/dates'

type New<T> = Omit<T, keyof SyncFields>

function stamp<T>(data: New<T>): T {
  const now = Date.now()
  return { ...data, id: crypto.randomUUID(), createdAt: now, updatedAt: now, deletedAt: null } as T
}

const alive = <T extends SyncFields>(r: T | undefined): r is T => !!r && r.deletedAt === null

// ---------- Séances ----------

export async function addSession(data: Partial<New<Session>> & { sport: Sport }) {
  const s = stamp<Session>({
    date: todayKey(),
    status: 'done',
    startedAt: null,
    durationMin: null,
    note: '',
    distanceKm: null,
    templateId: null,
    exerciseIds: [],
    ...data,
  })
  await db.sessions.add(s)
  return s
}

export async function updateSession(id: string, patch: Partial<New<Session>>) {
  await db.sessions.update(id, { ...patch, updatedAt: Date.now() })
}

export async function deleteSession(id: string) {
  const now = Date.now()
  await db.transaction('rw', db.sessions, db.sets, async () => {
    await db.sessions.update(id, { deletedAt: now, updatedAt: now })
    await db.sets.where('sessionId').equals(id).modify({ deletedAt: now, updatedAt: now })
  })
}

export async function getActiveWorkout() {
  const list = await db.sessions.where('status').equals('active').toArray()
  return list.find(alive)
}

export async function startWorkout(template?: Template) {
  const active = await getActiveWorkout()
  if (active) return active
  return addSession({
    sport: 'workout',
    status: 'active',
    startedAt: Date.now(),
    templateId: template?.id ?? null,
    exerciseIds: template ? [...template.exerciseIds] : [],
  })
}

export async function finishWorkout(s: Session) {
  const durationMin = s.startedAt ? Math.max(1, Math.round((Date.now() - s.startedAt) / 60000)) : null
  await updateSession(s.id, { status: 'done', durationMin })
}

// ---------- Exercices ----------

export async function listExercises() {
  return (await db.exercises.orderBy('name').toArray()).filter(alive)
}

export async function addExercise(name: string) {
  const clean = name.trim()
  const existing = (await listExercises()).find((e) => e.name.toLowerCase() === clean.toLowerCase())
  if (existing) return existing
  const e = stamp<Exercise>({ name: clean })
  await db.exercises.add(e)
  return e
}

export async function renameExercise(id: string, name: string) {
  await db.exercises.update(id, { name: name.trim(), updatedAt: Date.now() })
}

// ---------- Séries ----------

export async function addSet(data: New<WorkoutSet>) {
  const s = stamp<WorkoutSet>(data)
  await db.sets.add(s)
  return s
}

export async function updateSet(id: string, patch: Partial<New<WorkoutSet>>) {
  await db.sets.update(id, { ...patch, updatedAt: Date.now() })
}

export async function deleteSet(id: string) {
  const now = Date.now()
  await db.sets.update(id, { deletedAt: now, updatedAt: now })
}

export async function setsOfSession(sessionId: string) {
  return (await db.sets.where('sessionId').equals(sessionId).sortBy('doneAt')).filter(alive)
}

/** Dernière série enregistrée pour un exercice (sert au préremplissage). */
export async function lastSetOf(exerciseId: string) {
  const list = await db.sets
    .where('[exerciseId+doneAt]')
    .between([exerciseId, -Infinity], [exerciseId, Infinity])
    .reverse()
    .toArray()
  return list.find(alive)
}

// ---------- Modèles ----------

export async function listTemplates() {
  return (await db.templates.orderBy('name').toArray()).filter(alive)
}

export async function saveTemplate(t: { id?: string; name: string; exerciseIds: string[] }) {
  if (t.id) {
    await db.templates.update(t.id, { name: t.name, exerciseIds: t.exerciseIds, updatedAt: Date.now() })
    return t.id
  }
  const n = stamp<Template>({ name: t.name, exerciseIds: t.exerciseIds })
  await db.templates.add(n)
  return n.id
}

export async function deleteTemplate(id: string) {
  const now = Date.now()
  await db.templates.update(id, { deletedAt: now, updatedAt: now })
}

// ---------- Sauvegarde ----------

export async function exportAll() {
  return {
    app: 'cadence',
    version: 1,
    exportedAt: new Date().toISOString(),
    sessions: await db.sessions.toArray(),
    exercises: await db.exercises.toArray(),
    sets: await db.sets.toArray(),
    templates: await db.templates.toArray(),
  }
}

/** Fusionne une sauvegarde : pour chaque id, la version la plus récente gagne. */
export async function importAll(data: Awaited<ReturnType<typeof exportAll>>) {
  if (data?.app !== 'cadence') throw new Error('Fichier non reconnu')
  await db.transaction('rw', [db.sessions, db.exercises, db.sets, db.templates], async () => {
    for (const [table, rows] of [
      [db.sessions, data.sessions],
      [db.exercises, data.exercises],
      [db.sets, data.sets],
      [db.templates, data.templates],
    ] as const) {
      for (const row of rows ?? []) {
        const cur = await (table as any).get(row.id)
        if (!cur || cur.updatedAt < row.updatedAt) await (table as any).put(row)
      }
    }
  })
}
