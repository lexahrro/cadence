/**
 * Compte et synchronisation (Supabase). La base locale reste la source principale : l'app marche
 * hors ligne, envoie ses changements dès que possible et récupère ceux faits sur d'autres appareils.
 * - Connexion obligatoire (e-mail + mot de passe, comptes créés par Alex dans Réglages → Utilisateurs).
 *   Le téléphone mémorise à quel compte appartiennent ses données (OWNER_KEY) : l'app reste
 *   utilisable hors ligne même si la session n'a pas pu être rafraîchie.
 * - Envoi : tout ce dont updatedAt a bougé depuis le dernier envoi réussi (curseur par compte).
 *   Déclencheurs : connexion, ouverture, modification locale (regroupées 4 s), passage en
 *   arrière-plan, retour du réseau. Pas de hooks Dexie (voir PR 6) : on observe via liveQuery.
 * - Récupération : tout ce qui a été reçu par le serveur (synced_at) depuis la dernière fois,
 *   fusionné en gardant la version la plus récente de chaque élément.
 * - Déconnexion : envoi de ce qui reste, puis effacement des données du téléphone.
 */
import { liveQuery } from 'dexie'
import { db } from './db'
import { importAll, type RecipeInput } from './repo'
import type { Recipe } from './types'

const TABLES = ['sessions', 'exercises', 'sets', 'templates', 'weights', 'nutrition', 'foods', 'entries', 'meals', 'recipes', 'plans'] as const
type Kind = (typeof TABLES)[number]
const CHUNK = 500
/** Marge sur le curseur : une écriture en cours pendant l'envoi sera renvoyée la fois suivante. */
const MARGIN = 10_000
/** Marge sur la récupération (horloge serveur, transactions en cours) : les doublons sont sans effet. */
const PULL_MARGIN = 60_000
const OWNER_KEY = 'cadence.owner'
/** Copie locale de l'objectif : l'accueil affiche la bonne régularité dès l'ouverture, même hors ligne. */
const GOAL_KEY = 'cadence.weeklyGoal'

/** Compte d'Alex : seul à voir Balle Jaune (ses identifiants sont dans le relais). */
export const BJ_OWNER = '37bad6d8-9db4-43f7-a6a3-0233ec6529ef'
export const isBjOwner = () => localStorage.getItem('cadence.owner') === BJ_OWNER
/** Alex gère aussi les comptes. Simple affichage : la fonction admin-users vérifie côté serveur. */
export const isAdmin = isBjOwner

export interface SyncState {
  /** undefined = pas encore vérifié, null = pas de session */
  email?: string | null
  /** Prénom affiché sur l'accueil (métadonnées du compte Supabase) */
  firstName?: string | null
  /** Objectif de régularité : séances par semaine pour valider une semaine (métadonnées du compte) */
  weeklyGoal?: number | null
  userId: string | null
  /** Compte auquel appartiennent les données de ce téléphone (null = personne : écran de connexion) */
  owner: string | null
  busy: boolean
  lastAt: number | null
  error: string | null
}

let state: SyncState = { userId: null, owner: localStorage.getItem(OWNER_KEY), weeklyGoal: Number(localStorage.getItem(GOAL_KEY)) || null, busy: false, lastAt: null, error: null }
const listeners = new Set<() => void>()
const set = (patch: Partial<SyncState>) => {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}
/** Mémorise l'objectif sur le téléphone et le renvoie. */
const keepGoal = (goal: number | null) => {
  if (goal) localStorage.setItem(GOAL_KEY, String(goal))
  else localStorage.removeItem(GOAL_KEY)
  return goal
}
export const getSyncState = () => state
export const subscribeSync = (l: () => void) => (listeners.add(l), () => listeners.delete(l))

const client = async () => (await import('../lib/supabase')).supabase

const cursorKey = (uid: string) => `cadence.sync.${uid}`
function readCursor(uid: string): { cursor: number; lastAt: number | null; pulledAt: string | null; kinds: number } {
  try {
    const c = JSON.parse(localStorage.getItem(cursorKey(uid)) ?? '{}')
    return { cursor: Number(c.cursor) || 0, lastAt: c.lastAt ?? null, pulledAt: c.pulledAt ?? null, kinds: Number(c.kinds) || 0 }
  } catch {
    return { cursor: 0, lastAt: null, pulledAt: null, kinds: 0 }
  }
}
const writeCursor = (uid: string, patch: Partial<ReturnType<typeof readCursor>>) =>
  localStorage.setItem(cursorKey(uid), JSON.stringify({ ...readCursor(uid), ...patch }))

function frMessage(e: unknown) {
  const m = (e as Error)?.message ?? String(e)
  if (/invalid login credentials/i.test(m)) return 'E-mail ou mot de passe incorrect.'
  if (/email not confirmed/i.test(m)) return 'Compte pas encore confirmé (dashboard Supabase).'
  if (/should be different/i.test(m)) return "Le nouveau mot de passe doit être différent de l'ancien."
  if (/password should be at least/i.test(m)) return 'Mot de passe trop court (6 caractères minimum).'
  if (/rate limit|security purposes/i.test(m)) return 'Trop de demandes, réessaie dans quelques minutes.'
  if (/failed to fetch|network|timeout|aborted/i.test(m)) return 'Réseau indisponible, nouvel essai plus tard.'
  return m
}

async function currentUser() {
  const sb = await client()
  const { data } = await sb.auth.getSession()
  return data.session?.user ?? null
}

// ---------- Envoi ----------

let running: Promise<void> | null = null
let again = false
let fullPending = false

/** Envoie les changements. full = tout renvoyer (après un import de fichier, par ex.). */
export function pushNow(full = false): Promise<void> {
  if (running) {
    again = true
    if (full) fullPending = true
    return running
  }
  running = doPush(full || fullPending).finally(() => {
    running = null
    if (again) {
      again = false
      void pushNow()
    }
  })
  fullPending = false
  return running
}

async function doPush(full: boolean) {
  if (!navigator.onLine) return
  const user = await currentUser().catch(() => null)
  if (!user || user.id !== state.owner) return
  const sb = await client()
  const start = Date.now()
  const since = full ? 0 : readCursor(user.id).cursor
  set({ busy: true })
  try {
    for (const kind of TABLES) {
      const table = db[kind] as unknown as import('dexie').Table<{ id: string; updatedAt: number; deletedAt: number | null }, string>
      const rows = since ? await table.where('updatedAt').above(since).toArray() : await table.toArray()
      for (let i = 0; i < rows.length; i += CHUNK) {
        const payload = rows.slice(i, i + CHUNK).map((r) => ({
          user_id: user.id,
          kind,
          id: r.id,
          updated_at: r.updatedAt,
          deleted_at: r.deletedAt ?? null,
          data: r,
        }))
        const { error } = await sb.from('records').upsert(payload, { onConflict: 'user_id,kind,id' })
        if (error) throw error
      }
    }
    const now = Date.now()
    writeCursor(user.id, { cursor: Math.max(0, start - MARGIN), lastAt: now })
    set({ busy: false, lastAt: now, error: null })
  } catch (e) {
    set({ busy: false, error: frMessage(e) })
  }
}

/** Y a-t-il des modifications locales pas encore envoyées ? */
async function hasUnsent(uid: string) {
  const { cursor } = readCursor(uid)
  for (const kind of TABLES) {
    if ((await (db[kind] as any).where('updatedAt').above(cursor + MARGIN).count()) > 0) return true
  }
  return false
}

// ---------- Récupération ----------

let pulling: Promise<number> | null = null

/** Récupère ce qui a changé en ligne (tout si full) et le fusionne. Renvoie le nombre d'éléments reçus. */
export function pullNow(full = false): Promise<number> {
  return (pulling ??= doPull(full).finally(() => (pulling = null)))
}

async function doPull(full: boolean): Promise<number> {
  const user = await currentUser()
  if (!user || user.id !== state.owner) return 0
  const sb = await client()
  // Une version plus ancienne de l'app ignorait les types qu'elle ne connaissait pas tout en avançant
  // son curseur : dès que la liste des types s'allonge, on relit tout une fois.
  const cur = readCursor(user.id)
  const since = full || cur.kinds < TABLES.length ? null : cur.pulledAt
  const out: Record<Kind, unknown[]> = { sessions: [], exercises: [], sets: [], templates: [], weights: [], nutrition: [], foods: [], entries: [], meals: [], recipes: [], plans: [] }
  let n = 0
  let max = since
  for (let from = 0; ; from += 1000) {
    let q = sb.from('records').select('kind, data, synced_at').eq('user_id', user.id)
    if (since) q = q.gt('synced_at', since)
    const { data, error } = await q.order('synced_at').order('kind').order('id').range(from, from + 999)
    if (error) throw new Error(frMessage(error))
    for (const r of data ?? []) {
      out[r.kind as Kind]?.push(r.data)
      if (!max || r.synced_at > max) max = r.synced_at
    }
    n += data?.length ?? 0
    if (!data || data.length < 1000) break
  }
  if (n) await importAll({ app: 'cadence', version: 2, exportedAt: new Date().toISOString(), ...out } as Parameters<typeof importAll>[0])
  if (max) writeCursor(user.id, { pulledAt: new Date(new Date(max).getTime() - PULL_MARGIN).toISOString(), kinds: TABLES.length })
  return n
}

/** Ouverture / connexion : récupère puis envoie. Erreurs affichées dans Réglages, sans bloquer. */
async function syncAll() {
  if (!navigator.onLine) return
  try {
    await pullNow()
  } catch (e) {
    set({ error: frMessage(e) })
  }
  // À part : une erreur ici ne doit pas gêner la sauvegarde des données du compte.
  await pullCatalog().catch(() => {})
  await pushNow()
}

// ---------- Catalogue commun de recettes ----------

/** Lu par tous les comptes, modifié par Alex seul (règles de supabase/migrations/004_recipes.sql). */
const CATALOG_KEY = 'cadence.catalog'

async function pullCatalog() {
  const sb = await client()
  const since = (await db.catalog.count()) ? localStorage.getItem(CATALOG_KEY) : null
  let q = sb.from('recipes').select('data, synced_at').order('synced_at').limit(1000)
  if (since) q = q.gt('synced_at', since)
  const { data, error } = await q
  if (error) throw error
  if (!data.length) return
  await db.catalog.bulkPut(data.map((r) => r.data as Recipe))
  localStorage.setItem(CATALOG_KEY, data[data.length - 1].synced_at)
}

/** Crée, modifie ou supprime une recette commune. En ligne seulement, pour que tous voient la même version. */
export async function saveShared(id: string | null, v: RecipeInput, remove = false) {
  if (!navigator.onLine) throw new Error('Hors ligne : les recettes communes se modifient avec du réseau.')
  const sb = await client()
  const now = Date.now()
  const old = id ? await db.catalog.get(id) : undefined
  const r: Recipe = { ...v, id: id ?? crypto.randomUUID(), createdAt: old?.createdAt ?? now, updatedAt: now, deletedAt: remove ? now : null }
  const { error } = await sb.from('recipes').upsert({ id: r.id, updated_at: now, deleted_at: r.deletedAt, data: r })
  if (error) throw new Error(frMessage(error))
  await db.catalog.put(r)
  return r.id
}

// ---------- Compte ----------

async function wipeLocal() {
  await db.transaction('rw', [...TABLES, 'catalog'].map((t) => db.table(t)), async () => {
    await Promise.all([...TABLES, 'catalog'].map((t) => db.table(t).clear()))
  })
  // Réglages propres au compte (Balle Jaune, curseurs…). La session Supabase est gérée par signOut.
  for (const k of Object.keys(localStorage)) if (k.startsWith('cadence.') && k !== 'cadence.auth') localStorage.removeItem(k)
}

/** Le téléphone passe au compte uid (données locales adoptées si personne, effacées si un autre compte). */
async function adopt(uid: string) {
  if (state.owner === uid) return
  if (state.owner) await wipeLocal()
  localStorage.setItem(OWNER_KEY, uid)
  set({ owner: uid })
}

export async function signIn(email: string, password: string) {
  const sb = await client()
  const { data, error } = await sb.auth.signInWithPassword({ email: email.trim(), password })
  if (error) throw new Error(frMessage(error))
  await adopt(data.user.id)
  // Téléphone vide (nouvel appareil) : rien à envoyer, inutile de renvoyer ce qu'on va récupérer.
  const empty = (await Promise.all(TABLES.map((t) => db[t].count()))).every((c) => c === 0)
  if (empty) writeCursor(data.user.id, { cursor: Date.now() - MARGIN })
  set({ email: data.user.email ?? null, firstName: data.user.user_metadata?.first_name ?? null, weeklyGoal: keepGoal(data.user.user_metadata?.weekly_goal ?? null), userId: data.user.id, lastAt: readCursor(data.user.id).lastAt, error: null })
  // Nouvel appareil : on récupère tout. L'écran de connexion s'efface tout de suite, les séances
  // apparaissent au fur et à mesure.
  void syncAll()
}

export async function changePassword(password: string) {
  const sb = await client()
  const { error } = await sb.auth.updateUser({ password })
  if (error) throw new Error(frMessage(error))
}

/** Prénom enregistré sur le compte : suit l'utilisateur sur tous ses appareils. */
export async function setFirstName(name: string) {
  const sb = await client()
  const first_name = name.trim() || null
  const { error } = await sb.auth.updateUser({ data: { first_name } })
  if (error) throw new Error(frMessage(error))
  set({ firstName: first_name })
}

/** Objectif de régularité (séances par semaine), enregistré sur le compte comme le prénom. */
export async function setWeeklyGoal(n: number) {
  const sb = await client()
  const weekly_goal = Math.min(7, Math.max(1, Math.round(n)))
  const { error } = await sb.auth.updateUser({ data: { weekly_goal } })
  if (error) throw new Error(frMessage(error))
  set({ weeklyGoal: keepGoal(weekly_goal) })
}

/** Envoie ce qui reste puis efface les données du téléphone. Refuse si l'envoi échoue. */
export async function signOut() {
  const uid = state.owner
  if (uid && state.userId === uid) {
    if (!navigator.onLine) throw new Error('Hors ligne : reconnecte-toi au réseau pour ne rien perdre avant de te déconnecter.')
    await pushNow()
    if (state.error || (await hasUnsent(uid))) throw new Error(`Envoi impossible (${state.error ?? 'données en attente'}). Déconnexion annulée.`)
  }
  await wipeLocal()
  set({ owner: null, weeklyGoal: null, lastAt: null, error: null })
  const sb = await client()
  await sb.auth.signOut().catch(() => {})
}

// ---------- Démarrage ----------

let started = false

export function startAutoSync() {
  if (started) return
  started = true
  void (async () => {
    try {
      const sb = await client()
      sb.auth.onAuthStateChange((event, session) => {
        const user = session?.user ?? null
        set({ email: user?.email ?? null, firstName: user?.user_metadata?.first_name ?? null, weeklyGoal: user ? keepGoal(user.user_metadata?.weekly_goal ?? null) : state.weeklyGoal, userId: user?.id ?? null, lastAt: user ? readCursor(user.id).lastAt : null })
        // Appel différé : supabase-js déconseille d'attendre une requête dans ce rappel.
        if (user && event === 'INITIAL_SESSION')
          setTimeout(async () => {
            // Session ouverte avant la connexion obligatoire : le téléphone adopte ce compte.
            if (!state.owner) await adopt(user.id)
            if (state.owner === user.id) void syncAll()
          }, 0)
      })
    } catch {
      set({ email: null })
    }
  })()

  // Modification locale → envoi regroupé
  let timer: ReturnType<typeof setTimeout> | undefined
  let first = true
  liveQuery(() => Promise.all(TABLES.map((t) => (db[t] as any).orderBy('updatedAt').last().then((r: any) => r?.updatedAt ?? 0)))).subscribe({
    next: () => {
      if (first) return void (first = false)
      clearTimeout(timer)
      timer = setTimeout(() => void pushNow(), 4000)
    },
    error: () => {},
  })

  let lastPull = Date.now()
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      clearTimeout(timer)
      void pushNow()
    } else if (Date.now() - lastPull > 60_000) {
      lastPull = Date.now()
      void syncAll()
    }
  })
  window.addEventListener('online', () => void syncAll())
}
