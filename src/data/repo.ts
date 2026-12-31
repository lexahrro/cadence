/**
 * Seul point d'écriture dans la base. Toute modif passe par ici pour que
 * updatedAt / deletedAt soient toujours tenus à jour (base de la synchro v2).
 */
import { db, toBlocks } from './db'
import type { SlopesDay } from '../lib/slopes'
import { NUTRITION_ID, type Block, type BlockTimer, type Category, type Exercise, type Food, type FoodEntry, type FoodItem, type Meal, type NutritionProfile, type PlannedMeal, type Recipe, type SavedMeal, type Session, type Sport, type SyncFields, type Template, type WorkoutSet } from './types'
import { CATALOG, guessCategory } from '../lib/categories'
import { addDays, dayKey, parseKey, todayKey } from '../lib/dates'
import { REVIEW_DAYS } from '../lib/nutrition'
import type { FoodDraft } from '../lib/food'

type New<T> = Omit<T, keyof SyncFields>

function stamp<T>(data: New<T>): T {
  const now = Date.now()
  return legacy({ ...data, id: crypto.randomUUID(), createdAt: now, updatedAt: now, deletedAt: null }) as T
}

/** Ajoute exerciseIds (liste aplatie des blocs) pour rester lisible par une ancienne version en cache. */
function legacy<T extends object>(o: T): T {
  const blocks = (o as { blocks?: Block[] }).blocks
  return Array.isArray(blocks) ? { ...o, exerciseIds: blocks.flat() } : o
}

const alive = <T extends SyncFields>(r: T | undefined): r is T => !!r && r.deletedAt === null

// ---------- Séances ----------

/** Séances de tennis existantes (supprimées comprises), pour l'import sans doublon. */
export const tennisSessionsAll = () => db.sessions.where('sport').equals('tennis').toArray()
/** Séances de ski existantes (supprimées comprises), pour l'import Slopes sans doublon. */
export const skiSessionsAll = () => db.sessions.where('sport').equals('ski').toArray()
/** Séances de muscu existantes (supprimées comprises), pour l'import Wellpass sans doublon. */
export const workoutSessionsAll = () => db.sessions.where('sport').equals('workout').toArray()

export type SlopesResult = 'added' | 'merged' | 'duplicate' | 'conflict'

/**
 * Enregistre une journée Slopes partagée : crée la séance de ski du jour, ou y ajoute le fichier
 * si la journée vient déjà de Slopes (plusieurs enregistrements le même jour). Un fichier déjà
 * compté est ignoré, de même qu'un jour déjà importé de l'historique (SKI_CSV). Si la séance du
 * jour a été saisie à la main, renvoie 'conflict' sauf si replace : elle est alors remplacée.
 */
export async function saveSlopesDay(d: SlopesDay, replace = false): Promise<{ result: SlopesResult; id?: string }> {
  return db.transaction('rw', db.sessions, async () => {
    const all = (await db.sessions.where('date').equals(d.date).toArray()).filter((s) => s.sport === 'ski')
    const day = all.filter((s) => s.deletedAt === null)
    // Journée importée puis supprimée : on ne la refait pas apparaître à chaque export complet.
    if (!day.length && !replace && all.some((s) => s.externalId === `ski:${d.date}`)) return { result: 'duplicate' }
    const cur = day.find((s) => s.ski?.sources?.length) ?? day[0]
    const durationMin = (start: number, end: number) => Math.max(1, Math.round((end - start) / 60000))
    if (cur?.ski?.sources?.length && !replace) {
      if (cur.ski.sources.includes(d.id)) return { result: 'duplicate', id: cur.id }
      const k = cur.ski
      const start = Math.min(cur.startedAt ?? d.start, d.start)
      const end = Math.max(k.endAt ?? d.end, d.end)
      await updateSession(cur.id, {
        startedAt: start,
        durationMin: durationMin(start, end),
        distanceKm: Math.round(((cur.distanceKm ?? 0) + d.distanceKm) * 10) / 10,
        ski: {
          resort: k.resort || d.resort,
          runs: (k.runs ?? 0) + d.runs,
          verticalM: (k.verticalM ?? 0) + d.verticalM,
          topSpeedKmh: Math.max(k.topSpeedKmh ?? 0, d.topSpeedKmh),
          sources: [...k.sources!, d.id],
          endAt: end,
        },
      })
      return { result: 'merged', id: cur.id }
    }
    if (cur && !replace) return { result: cur.externalId === `ski:${d.date}` ? 'duplicate' : 'conflict', id: cur.id }
    const data = {
      sport: 'ski' as const,
      status: 'done' as const,
      date: d.date,
      startedAt: d.start,
      durationMin: durationMin(d.start, d.end),
      distanceKm: d.distanceKm,
      ski: { resort: d.resort, runs: d.runs, verticalM: d.verticalM, topSpeedKmh: d.topSpeedKmh, sources: [d.id], endAt: d.end },
    }
    if (cur) {
      await updateSession(cur.id, data)
      return { result: 'added', id: cur.id }
    }
    const s = await addSession({ ...data, note: 'Importé de Slopes', externalId: `ski:${d.date}` })
    return { result: 'added', id: s.id }
  })
}

export async function addSession(data: Partial<New<Session>> & { sport: Sport }) {
  const s = stamp<Session>({
    date: todayKey(),
    status: 'done',
    startedAt: null,
    durationMin: null,
    note: '',
    distanceKm: null,
    templateId: null,
    blocks: [],
    ...data,
  })
  await db.sessions.add(s)
  return s
}

export async function updateSession(id: string, patch: Partial<New<Session>>) {
  await db.sessions.update(id, legacy({ ...patch, updatedAt: Date.now() }))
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
    blocks: template ? template.blocks.map((b) => [...b]) : [],
  })
}

export async function finishWorkout(s: Session) {
  const durationMin = s.startedAt ? Math.max(1, Math.round((Date.now() - s.startedAt) / 60000)) : null
  await stopBlockTimers(s.id)
  await updateSession(s.id, { status: 'done', durationMin })
}

/** Au-delà de ce délai après la fin, la pause n'est pas comptée dans la durée d'une séance reprise. */
const RESUME_GAP_MS = 30 * 60000

/**
 * Rouvre une séance de muscu terminée. Refusé (false) si une autre séance est déjà en cours.
 * Reprise rapide (fin par erreur) : le chrono continue depuis le vrai début. Reprise tardive :
 * il repart de la durée enregistrée, sinon la séance durerait des heures ou des jours.
 */
export async function resumeWorkout(id: string): Promise<boolean> {
  return db.transaction('rw', db.sessions, async () => {
    const active = await getActiveWorkout()
    if (active) return active.id === id
    const s = await db.sessions.get(id)
    if (!alive(s) || s.sport !== 'workout') return false
    const now = Date.now()
    const done = (s.durationMin ?? 0) * 60000
    const quick = s.startedAt != null && s.startedAt <= now && now - (s.startedAt + done) <= RESUME_GAP_MS
    await updateSession(id, { status: 'active', startedAt: quick ? s.startedAt : now - done })
    return true
  })
}

// ---------- Chrono par bloc ----------

const stopped = (t: BlockTimer, now: number): BlockTimer =>
  t.since == null ? t : { ms: t.ms + Math.max(0, now - t.since), since: null }

/**
 * Met à jour les chronos de blocs. Relit la séance dans une transaction pour ne pas
 * écraser une modif concurrente. Tous les chronos autres que `key` sont arrêtés.
 * - 'set' : une série/un tour vient d'être validé dans `key` → démarre son chrono
 *   (au début de séance si c'est le premier bloc travaillé), ou le relance s'il était arrêté.
 * - 'open' : on passe sur le bloc `key` → arrête seulement les autres.
 */
async function touchTimers(sessionId: string, key: string | null, mode: 'set' | 'open') {
  await db.transaction('rw', db.sessions, async () => {
    const s = await db.sessions.get(sessionId)
    if (!s || s.status !== 'active') return
    const now = Date.now()
    const cur = s.blockTimers ?? {}
    const next: Record<string, BlockTimer> = {}
    let changed = false
    for (const [k, t] of Object.entries(cur)) {
      next[k] = k === key ? t : stopped(t, now)
      if (next[k] !== t) changed = true
    }
    if (mode === 'set' && key) {
      const t = next[key]
      if (!t) {
        const first = Object.keys(cur).length === 0
        next[key] = { ms: 0, since: first && s.startedAt ? s.startedAt : now }
        changed = true
      } else if (t.since == null) {
        next[key] = { ms: t.ms, since: now }
        changed = true
      }
    }
    if (changed) await db.sessions.update(sessionId, { blockTimers: next, updatedAt: now })
  })
}

export const blockSetLogged = (sessionId: string, key: string) => touchTimers(sessionId, key, 'set')
export const blockOpened = (sessionId: string, key: string) => touchTimers(sessionId, key, 'open')
const stopBlockTimers = (sessionId: string) => touchTimers(sessionId, null, 'open')

// ---------- Exercices ----------

export async function listExercises() {
  return (await db.exercises.orderBy('name').toArray()).filter(alive)
}

/** Clé de comparaison : casse, accents et espaces ignorés ("Leg  extension" = "leg extension") */
export const exerciseKey = (name: string) =>
  name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toLowerCase()

const cleanName = (name: string) => name.replace(/\s+/g, ' ').trim()

/**
 * Crée un exercice, ou renvoie celui qui existe déjà sous ce nom. Transaction : pas de doublon en cas de double tap.
 * Catégorie : celle donnée (filtre actif dans le choix d'exercice), sinon devinée d'après le nom.
 */
export async function addExercise(name: string, category?: Category) {
  return db.transaction('rw', db.exercises, async () => {
    const key = exerciseKey(name)
    const existing = (await listExercises()).find((e) => exerciseKey(e.name) === key)
    if (existing) return existing
    const cat = category ?? guessCategory(name)
    const e = stamp<Exercise>({ name: cleanName(name), ...(cat ? { category: cat } : {}) })
    await db.exercises.add(e)
    return e
  })
}

/** Renomme ; refusé (false) si le nom est déjà pris par un autre exercice. */
export async function renameExercise(id: string, name: string) {
  const key = exerciseKey(name)
  if (!key) return false
  if ((await listExercises()).some((e) => e.id !== id && exerciseKey(e.name) === key)) return false
  await db.exercises.update(id, { name: cleanName(name), updatedAt: Date.now() })
  return true
}

/** Change la catégorie ; null = « Sans catégorie » choisi (ne sera plus deviné). */
export async function setExerciseCategory(id: string, category: Category | null) {
  await db.exercises.update(id, { category, updatedAt: Date.now() })
}

/**
 * Range les exercices jamais classés d'après leur nom. Ne touche jamais un choix déjà fait
 * (catégorie ou « Sans catégorie » choisi) ; les noms non reconnus restent sans catégorie. Idempotent.
 */
export async function categorizeExercises() {
  const now = Date.now()
  const todo = (await listExercises()).flatMap((e) => {
    if (e.category !== undefined) return []
    const category = guessCategory(e.name)
    return category ? [{ key: e.id, changes: { category, updatedAt: now } }] : []
  })
  if (todo.length) await db.exercises.bulkUpdate(todo)
}

const CATALOG_SEEDED_KEY = 'cadence.catalogSeeded.v1'
/** Exercices du catalogue au poids de corps (la charge saisie est un lest). */
const CATALOG_BODYWEIGHT = new Set(['Tractions', 'Dips', 'Pompes', 'Relevé de jambes suspendu', 'Gainage', 'Crunch'])

/**
 * Ajoute une seule fois (marqueur sur l'appareil) la liste d'exercices du catalogue, déjà classés.
 * Saute tout nom déjà présent, supprimé compris (pas de résurrection), sans toucher aux catégories existantes.
 */
export async function seedCatalogExercises() {
  if (localStorage.getItem(CATALOG_SEEDED_KEY)) return 0
  const added = await db.transaction('rw', db.exercises, async () => {
    const known = new Set((await db.exercises.toArray()).map((e) => exerciseKey(e.name)))
    const rows: Exercise[] = []
    for (const [category, names] of Object.entries(CATALOG) as [Category, string[]][]) {
      for (const name of names) {
        const k = exerciseKey(name)
        if (known.has(k)) continue
        known.add(k)
        rows.push(stamp<Exercise>({ name, category, ...(CATALOG_BODYWEIGHT.has(name) ? { bodyweight: true } : {}) }))
      }
    }
    if (rows.length) await db.exercises.bulkAdd(rows)
    return rows.length
  })
  localStorage.setItem(CATALOG_SEEDED_KEY, String(Date.now()))
  return added
}

/** Nombre de séries enregistrées pour un exercice */
export async function exerciseUsage(id: string) {
  return (await db.sets.where('exerciseId').equals(id).toArray()).filter(alive).length
}

/**
 * Supprime un exercice (suppression logique) et le retire des modèles.
 * Les séances passées gardent leurs séries, affichées sous le nom d'origine.
 */
export async function deleteExercise(id: string) {
  const now = Date.now()
  await db.transaction('rw', db.exercises, db.templates, async () => {
    await db.exercises.update(id, { deletedAt: now, updatedAt: now })
    await db.templates.toCollection().modify((t) => {
      const blocks = t.blocks.map((b) => b.filter((x) => x !== id)).filter((b) => b.length)
      if (blocks.flat().length !== t.blocks.flat().length) Object.assign(t, legacy({ blocks, updatedAt: now }))
    })
  })
}

/**
 * Fusionne les exercices en double (même nom à la casse/aux accents près) :
 * on garde le plus ancien et on reporte séries, séances et modèles dessus. Idempotent.
 */
export async function mergeDuplicateExercises() {
  // Lecture rapide hors transaction d'écriture : la plupart du temps il n'y a rien à fusionner.
  const keys = (await listExercises()).map((e) => exerciseKey(e.name))
  if (new Set(keys).size === keys.length) return 0
  return db.transaction('rw', [db.exercises, db.sets, db.sessions, db.templates], async () => {
    const list = (await db.exercises.toArray()).filter(alive).sort((a, b) => a.createdAt - b.createdAt)
    const keep = new Map<string, Exercise>()
    const remap = new Map<string, string>()
    for (const e of list) {
      const k = exerciseKey(e.name)
      const first = keep.get(k)
      if (!first) keep.set(k, e)
      else {
        remap.set(e.id, first.id)
        if (e.bodyweight && !first.bodyweight) first.bodyweight = true
      }
    }
    if (!remap.size) return 0
    const now = Date.now()
    const fix = (blocks: Block[]) => {
      const seen = new Set<string>()
      return blocks
        .map((b) => b.map((id) => remap.get(id) ?? id).filter((id) => (seen.has(id) ? false : (seen.add(id), true))))
        .filter((b) => b.length)
    }
    const changed = (a: Block[], b: Block[]) => JSON.stringify(a) !== JSON.stringify(b)
    await db.exercises.bulkPut([...keep.values()].map((e) => ({ ...e, updatedAt: now })))
    await db.exercises.where('id').anyOf([...remap.keys()]).modify({ deletedAt: now, updatedAt: now })
    await db.sets.where('exerciseId').anyOf([...remap.keys()]).modify((s) => {
      s.exerciseId = remap.get(s.exerciseId)!
      s.updatedAt = now
    })
    for (const table of [db.sessions, db.templates] as const) {
      await (table as typeof db.templates).toCollection().modify((r) => {
        const blocks = fix(r.blocks ?? [])
        if (changed(blocks, r.blocks ?? [])) Object.assign(r, legacy({ blocks, updatedAt: now }))
      })
    }
    return remap.size
  })
}

export async function setBodyweight(id: string, bodyweight: boolean) {
  await db.exercises.update(id, { bodyweight, updatedAt: Date.now() })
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

/** Enregistre un tour de bi-set / circuit : une série par exercice, même horodatage. */
export async function addRound(sessionId: string, rows: Omit<New<WorkoutSet>, 'sessionId' | 'doneAt'>[]) {
  const doneAt = Date.now()
  await db.sets.bulkAdd(rows.map((r, i) => stamp<WorkoutSet>({ ...r, sessionId, doneAt: doneAt + i })))
}

export async function deleteSets(ids: string[]) {
  const now = Date.now()
  await db.sets.where('id').anyOf(ids).modify({ deletedAt: now, updatedAt: now })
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

export async function saveTemplate(t: { id?: string; name: string; blocks: Block[] }) {
  if (t.id) {
    await db.templates.update(t.id, legacy({ name: t.name, blocks: t.blocks, updatedAt: Date.now() }))
    return t.id
  }
  const n = stamp<Template>({ name: t.name, blocks: t.blocks })
  await db.templates.add(n)
  return n.id
}

export async function deleteTemplate(id: string) {
  const now = Date.now()
  await db.templates.update(id, { deletedAt: now, updatedAt: now })
}

// ---------- Nutrition ----------

/** Enregistre la pesée d'un jour ; remplace celle du même jour s'il y en a une. */
export async function saveWeight(date: string, kg: number) {
  const id = `w:${date}`
  await db.transaction('rw', db.weights, async () => {
    const now = Date.now()
    const cur = await db.weights.get(id)
    await db.weights.put({ id, date, kg: Math.round(kg * 10) / 10, createdAt: cur?.createdAt ?? now, updatedAt: now, deletedAt: null })
  })
}

export async function deleteWeight(id: string) {
  const now = Date.now()
  await db.weights.update(id, { deletedAt: now, updatedAt: now })
}

export type ProfileInput = Pick<NutritionProfile, 'birthDate' | 'sex' | 'heightCm' | 'bodyFatPct' | 'activity' | 'goal' | 'rateKg'>

const inDays = (n: number) => dayKey(addDays(new Date(), n))
/** Nouveau plan : la tendance du poids repart d'aujourd'hui, vérification dans 3 semaines. */
const newPlan = () => ({ since: todayKey(), reviewOn: inDays(REVIEW_DAYS) })

/**
 * Crée ou modifie le profil. Si un élément du calcul change, les cibles sont recalculées (cibles
 * manuelles abandonnées) et un nouveau plan démarre ; la correction issue des pesées n'est gardée
 * que si seul l'objectif change, car elle corrige l'estimation de la dépense.
 */
export async function saveProfile(v: ProfileInput) {
  await db.transaction('rw', db.nutrition, async () => {
    const now = Date.now()
    const cur = await db.nutrition.get(NUTRITION_ID)
    const old = cur && cur.deletedAt === null ? cur : undefined
    const body = !old || (['birthDate', 'sex', 'heightCm', 'bodyFatPct', 'activity'] as const).some((k) => old[k] !== v[k])
    const goal = !old || old.goal !== v.goal || (v.goal !== 'maintain' && old.rateKg !== v.rateKg)
    await db.nutrition.put({
      ...(old ?? { adjustKcal: 0, custom: null, ...newPlan() }),
      ...v,
      ...(body ? { adjustKcal: 0 } : {}),
      ...(body || goal ? { custom: null, ...newPlan() } : {}),
      id: NUTRITION_ID,
      createdAt: cur?.createdAt ?? now,
      updatedAt: now,
      deletedAt: null,
    })
  })
}

/** Cibles modifiées à la main (null = revenir au calcul). Un nouveau plan démarre si les calories changent. */
export async function saveCustomTargets(custom: NutritionProfile['custom'], kcalChanged: boolean) {
  await db.nutrition.update(NUTRITION_ID, { custom, ...(kcalChanged ? newPlan() : {}), updatedAt: Date.now() })
}

/** Correction proposée d'après les pesées : appliquée (nouveau plan), ou refusée (reproposée dans 7 jours). */
export async function answerReview(delta: number | null) {
  await db.transaction('rw', db.nutrition, async () => {
    const p = await db.nutrition.get(NUTRITION_ID)
    if (!p) return
    await db.nutrition.update(NUTRITION_ID, {
      ...(delta === null
        ? { reviewOn: inDays(7) }
        : { adjustKcal: p.adjustKcal + delta, custom: p.custom && { ...p.custom, kcal: p.custom.kcal + delta }, ...newPlan() }),
      updatedAt: Date.now(),
    })
  })
}

/** « Ne plus proposer » un aliment ou un repas dans les suggestions, ou le réafficher. */
export async function setSuggested(item: { id: string; name: string }, shown: boolean) {
  await db.transaction('rw', db.nutrition, async () => {
    const p = await db.nutrition.get(NUTRITION_ID)
    if (!p) return
    const rest = (p.noSuggest ?? []).filter((x) => x.id !== item.id)
    await db.nutrition.update(NUTRITION_ID, { noSuggest: shown ? rest : [...rest, { id: item.id, name: item.name }], updatedAt: Date.now() })
  })
}

// ---------- Journal alimentaire ----------

export const getFood = async (id: string) => {
  const f = await db.foods.get(id)
  return alive(f) ? f : undefined
}

/** Garde un aliment sur le compte (récents, hors ligne). Un aliment créé ou corrigé à la main n'est pas écrasé par sa source. */
export async function saveFood(f: FoodDraft) {
  await db.transaction('rw', db.foods, async () => {
    const now = Date.now()
    const cur = await db.foods.get(f.id)
    if (alive(cur) && cur.source === 'me' && f.source !== 'me') return
    const { id, source, name, brand, unit, per100, portion } = f
    const next = { id, source, name, brand, unit, per100, portion }
    if (alive(cur) && JSON.stringify(next) === JSON.stringify({ id: cur.id, source: cur.source, name: cur.name, brand: cur.brand, unit: cur.unit, per100: cur.per100, portion: cur.portion })) return
    await db.foods.put({ ...next, createdAt: cur?.createdAt ?? now, updatedAt: now, deletedAt: null } satisfies Food)
  })
}

export async function deleteFood(id: string) {
  const now = Date.now()
  await db.foods.update(id, { deletedAt: now, updatedAt: now })
}

const toItem = ({ foodId, name, brand, unit, per100, portion, qty }: FoodItem): FoodItem => ({ foodId, name, brand, unit, per100: { ...per100 }, portion, qty })

export async function addEntries(date: string, meal: Meal, items: FoodItem[]) {
  const now = Date.now()
  // createdAt décalé d'une milliseconde pour garder l'ordre
  await db.entries.bulkAdd(items.map((it, i) => ({ ...stamp<FoodEntry>({ ...toItem(it), date, meal }), createdAt: now + i })))
}

export async function updateEntry(id: string, patch: Partial<Pick<FoodEntry, 'qty' | 'meal'>>) {
  await db.entries.update(id, { ...patch, updatedAt: Date.now() })
}

export async function deleteEntry(id: string) {
  const now = Date.now()
  await db.entries.update(id, { deletedAt: now, updatedAt: now })
}

export async function saveMeal(name: string, items: FoodItem[]) {
  await db.meals.add(stamp<SavedMeal>({ name: name.trim(), items: items.map(toItem) }))
}

export async function deleteMeal(id: string) {
  const now = Date.now()
  await db.meals.update(id, { deletedAt: now, updatedAt: now })
}

// ---------- Sauvegarde ----------

// ---------- Recettes et menu ----------

export type RecipeInput = New<Recipe>

/** Crée ou modifie une recette personnelle. Celles du catalogue commun passent par saveShared (sync.ts). */
export async function saveRecipe(id: string | null, v: RecipeInput) {
  if (id) {
    await db.recipes.update(id, { ...v, updatedAt: Date.now() })
    return id
  }
  const r = stamp<Recipe>(v)
  await db.recipes.add(r)
  return r.id
}

export async function deleteRecipe(id: string) {
  const now = Date.now()
  await db.recipes.update(id, { deletedAt: now, updatedAt: now })
}

/** Habitudes : personnes à table et part du plat, proposées pour chaque nouveau repas prévu. */
export async function saveHabits(people: number, share: number) {
  await db.nutrition.update(NUTRITION_ID, { people, share, updatedAt: Date.now() })
}

export type PlanInput = Pick<PlannedMeal, 'date' | 'meal' | 'recipeId' | 'name' | 'people' | 'share'>

/** Repas auquel vont les restes : le déjeuner du lendemain, pour une personne. */
const leftoverOf = (p: PlannedMeal) =>
  stamp<PlannedMeal>({ date: dayKey(addDays(parseKey(p.date), 1)), meal: 'lunch', recipeId: p.recipeId, name: p.name, people: 1, share: 100, leftoverOf: p.id, entryId: null })

/** Prévoit un repas (id = modifie), avec ou sans une part en plus pour le lendemain midi. */
export async function savePlan(id: string | null, v: PlanInput, extra: boolean) {
  await db.transaction('rw', db.plans, async () => {
    if (id) await db.plans.update(id, { ...v, updatedAt: Date.now() })
    else {
      const p = stamp<PlannedMeal>({ ...v, leftoverOf: null, entryId: null })
      await db.plans.add(p)
      id = p.id
    }
    const cur = await db.plans.get(id)
    if (!cur) return
    const rest = await leftovers(id)
    if (extra && !rest.length) await db.plans.add(leftoverOf(cur))
    if (!extra) await removePlans(rest)
  })
}

const leftovers = async (id: string) => (await db.plans.filter((p) => p.leftoverOf === id && p.deletedAt === null).toArray())
async function removePlans(list: PlannedMeal[]) {
  const now = Date.now()
  for (const p of list) await db.plans.update(p.id, { deletedAt: now, updatedAt: now })
}

/** Retire un repas du menu, avec ses restes. Le journal ne change pas. */
export async function deletePlan(id: string) {
  await db.transaction('rw', db.plans, async () => {
    const p = await db.plans.get(id)
    if (p) await removePlans([p, ...(await leftovers(id))])
  })
}

/** « Mangé » : ajoute ma part au journal et la relie au repas prévu. */
export async function eatPlan(p: PlannedMeal, item: FoodItem) {
  await db.transaction('rw', [db.plans, db.entries], async () => {
    const cur = await db.plans.get(p.id)
    const done = cur?.entryId ? await db.entries.get(cur.entryId) : undefined
    if (!cur || cur.deletedAt !== null || alive(done)) return // double appui
    const e = stamp<FoodEntry>({ ...toItem(item), date: p.date, meal: p.meal })
    await db.entries.add(e)
    await db.plans.update(p.id, { entryId: e.id, updatedAt: Date.now() })
  })
}

export async function exportAll() {
  return {
    app: 'cadence',
    version: 2,
    exportedAt: new Date().toISOString(),
    sessions: await db.sessions.toArray(),
    exercises: await db.exercises.toArray(),
    sets: await db.sets.toArray(),
    templates: await db.templates.toArray(),
    weights: await db.weights.toArray(),
    nutrition: await db.nutrition.toArray(),
    foods: await db.foods.toArray(),
    entries: await db.entries.toArray(),
    meals: await db.meals.toArray(),
    recipes: await db.recipes.toArray(),
    plans: await db.plans.toArray(),
  }
}

/** Fusionne une sauvegarde : pour chaque id, la version la plus récente gagne. */
export async function importAll(data: Awaited<ReturnType<typeof exportAll>>) {
  if (data?.app !== 'cadence') throw new Error('Fichier non reconnu')
  // Sauvegardes v1 : exerciseIds → blocks
  data.sessions?.forEach(toBlocks)
  data.templates?.forEach(toBlocks)
  await db.transaction('rw', [db.sessions, db.exercises, db.sets, db.templates, db.weights, db.nutrition, db.foods, db.entries, db.meals, db.recipes, db.plans], async () => {
    for (const [table, rows] of [
      [db.sessions, data.sessions],
      [db.exercises, data.exercises],
      [db.sets, data.sets],
      [db.templates, data.templates],
      // Absents des sauvegardes d'avant la partie nutrition
      [db.weights, data.weights],
      [db.nutrition, data.nutrition],
      [db.foods, data.foods],
      [db.entries, data.entries],
      [db.meals, data.meals],
      [db.recipes, data.recipes],
      [db.plans, data.plans],
    ] as const) {
      for (const row of rows ?? []) {
        const cur = await (table as any).get(row.id)
        if (!cur || cur.updatedAt < row.updatedAt) await (table as any).put(row)
      }
    }
  })
  await mergeDuplicateExercises()
  await categorizeExercises()
}
