import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'
import { NUTRITION_ID, type Exercise, type Session, type Template, type WeighIn } from './types'

const alive = <T extends { deletedAt: number | null }>(rows: T[]) => rows.filter((r) => r.deletedAt === null)

export const useSessions = () =>
  useLiveQuery(
    async () =>
      alive(await db.sessions.toArray()).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt),
    [],
    undefined as Session[] | undefined,
  )

export const useTemplates = () =>
  useLiveQuery(async () => alive(await db.templates.orderBy('name').toArray()), [], undefined as Template[] | undefined)

export const useExercises = () =>
  useLiveQuery(async () => alive(await db.exercises.orderBy('name').toArray()), [], undefined as Exercise[] | undefined)

/** Exercices, supprimés compris (pour afficher l'historique) */
export const useAllExercises = () => useLiveQuery(() => db.exercises.toArray(), [])

export const useActiveWorkout = () =>
  useLiveQuery(async () => alive(await db.sessions.where('status').equals('active').toArray())[0] ?? null, [])

/** Nombre de séries par séance (pour les résumés) */
export const useSetCounts = () =>
  useLiveQuery(async () => {
    const m = new Map<string, number>()
    await db.sets.each((s) => {
      if (s.deletedAt === null) m.set(s.sessionId, (m.get(s.sessionId) ?? 0) + 1)
    })
    return m
  }, [])

/** Pesées, de la plus ancienne à la plus récente */
export const useWeights = () =>
  useLiveQuery(async () => alive(await db.weights.orderBy('date').toArray()), [], undefined as WeighIn[] | undefined)

/** Profil nutrition : undefined = chargement, null = pas encore rempli */
export const useNutrition = () =>
  useLiveQuery(async () => {
    const p = await db.nutrition.get(NUTRITION_ID)
    return p && p.deletedAt === null ? p : null
  }, [])

/** Titre affiché d'une séance : nom du modèle pour la muscu */
export function sessionTitle(s: Session, templates?: Template[]) {
  if (s.sport !== 'workout' || !s.templateId) return undefined
  return templates?.find((t) => t.id === s.templateId)?.name
}
