import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'
import { NUTRITION_ID, type Exercise, type Food, type FoodEntry, type PlannedMeal, type Recipe, type SavedMeal, type Session, type Template, type WeighIn } from './types'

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

/** Journal d'un jour, dans l'ordre d'ajout */
export const useEntries = (date: string) =>
  useLiveQuery(
    async () => alive(await db.entries.where('date').equals(date).toArray()).sort((a, b) => a.createdAt - b.createdAt),
    [date],
    undefined as FoodEntry[] | undefined,
  )

/** Entrées récentes (la plus récente d'abord), pour les aliments récents et la copie d'un repas */
export const useRecentEntries = () =>
  useLiveQuery(
    async () => alive(await db.entries.orderBy('date').reverse().limit(400).toArray()).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt),
    [],
    undefined as FoodEntry[] | undefined,
  )

export const useFoods = () => useLiveQuery(async () => alive(await db.foods.toArray()), [], undefined as Food[] | undefined)
export const useSavedMeals = () => useLiveQuery(async () => alive(await db.meals.orderBy('name').toArray()), [], undefined as SavedMeal[] | undefined)

/** Entrées du journal entre deux jours compris */
export const useEntriesBetween = (from: string, to: string) =>
  useLiveQuery(async () => alive(await db.entries.where('date').between(from, to, true, true).toArray()), [from, to], undefined as FoodEntry[] | undefined)

/** Catalogue commun et recettes personnelles, par nom. shared = vient du catalogue. */
export type RecipeRow = Recipe & { shared: boolean }
export const useRecipes = () =>
  useLiveQuery(
    async () => [
      ...alive(await db.catalog.toArray()).map((r) => ({ ...r, shared: true })),
      ...alive(await db.recipes.toArray()).map((r) => ({ ...r, shared: false })),
    ].sort((a, b) => a.name.localeCompare(b.name, 'fr')),
    [],
    undefined as RecipeRow[] | undefined,
  )

/** Repas prévus entre deux jours compris. eaten = l'entrée créée par « Mangé » est toujours dans le journal. */
export type PlanRow = PlannedMeal & { eaten: boolean }
export const usePlans = (from: string, to = from) =>
  useLiveQuery(
    async () => {
      const list = alive(await db.plans.where('date').between(from, to, true, true).toArray()).sort((a, b) => a.createdAt - b.createdAt)
      const done = await db.entries.bulkGet(list.map((p) => p.entryId ?? ''))
      return list.map((p, i) => ({ ...p, eaten: done[i]?.deletedAt === null }))
    },
    [from, to],
    undefined as PlanRow[] | undefined,
  )

/** Un repas prévu (null = introuvable) et sa part mise de côté pour le lendemain */
export const usePlan = (id: string | null) =>
  useLiveQuery(async () => {
    const p = id ? await db.plans.get(id) : undefined
    if (!p || p.deletedAt !== null) return null
    const done = p.entryId ? await db.entries.get(p.entryId) : undefined
    return { ...p, eaten: done?.deletedAt === null, extra: alive(await db.plans.filter((x) => x.leftoverOf === p.id).toArray()).length > 0 }
  }, [id])

/** Titre affiché d'une séance : nom du modèle pour la muscu */
export function sessionTitle(s: Session, templates?: Template[]) {
  if (s.sport !== 'workout' || !s.templateId) return undefined
  return templates?.find((t) => t.id === s.templateId)?.name
}
