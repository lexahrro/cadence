/**
 * Sauvegarde en ligne (Supabase). La base locale reste la source principale : l'app marche
 * hors ligne et envoie ses changements dès que possible, à sens unique pour l'instant.
 * - Envoi : tout ce dont updatedAt a bougé depuis le dernier envoi réussi (curseur par compte).
 * - Déclencheurs : démarrage, connexion, modification locale (regroupées 4 s), passage en
 *   arrière-plan, retour du réseau. Pas de hooks Dexie (voir PR 6) : on observe via liveQuery.
 * - Connexion par e-mail + mot de passe ; les comptes sont créés dans le dashboard Supabase.
 * - Restauration : récupère tout et fusionne, la version la plus récente de chaque élément gagne.
 */
import { liveQuery } from 'dexie'
import { db } from './db'
import { importAll } from './repo'

const TABLES = ['sessions', 'exercises', 'sets', 'templates'] as const
type Kind = (typeof TABLES)[number]
const CHUNK = 500
/** Marge sur le curseur : une écriture en cours pendant l'envoi sera renvoyée la fois suivante. */
const MARGIN = 10_000

export interface SyncState {
  /** undefined = pas encore vérifié */
  email?: string | null
  busy: boolean
  lastAt: number | null
  error: string | null
}

let state: SyncState = { busy: false, lastAt: null, error: null }
const listeners = new Set<() => void>()
const set = (patch: Partial<SyncState>) => {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}
export const getSyncState = () => state
export const subscribeSync = (l: () => void) => (listeners.add(l), () => listeners.delete(l))

const client = async () => (await import('../lib/supabase')).supabase

const cursorKey = (uid: string) => `cadence.sync.${uid}`
function readCursor(uid: string): { cursor: number; lastAt: number | null } {
  try {
    const c = JSON.parse(localStorage.getItem(cursorKey(uid)) ?? '{}')
    return { cursor: Number(c.cursor) || 0, lastAt: c.lastAt ?? null }
  } catch {
    return { cursor: 0, lastAt: null }
  }
}
const writeCursor = (uid: string, cursor: number, lastAt: number) =>
  localStorage.setItem(cursorKey(uid), JSON.stringify({ cursor, lastAt }))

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
let fullPending = false

async function doPush(full: boolean) {
  if (!navigator.onLine) return
  const user = await currentUser().catch(() => null)
  if (!user) return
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
    writeCursor(user.id, Math.max(0, start - MARGIN), Date.now())
    set({ busy: false, lastAt: Date.now(), error: null })
  } catch (e) {
    set({ busy: false, error: frMessage(e) })
  }
}

// ---------- Restauration ----------

/** Récupère toute la sauvegarde en ligne et la fusionne dans la base locale. Renvoie le nombre d'éléments reçus. */
export async function restore(): Promise<number> {
  const user = await currentUser()
  if (!user) throw new Error('Non connecté.')
  const sb = await client()
  const out: Record<Kind, unknown[]> = { sessions: [], exercises: [], sets: [], templates: [] }
  let n = 0
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb
      .from('records')
      .select('kind, data')
      .eq('user_id', user.id)
      .order('kind')
      .order('id')
      .range(from, from + 999)
    if (error) throw new Error(frMessage(error))
    for (const r of data ?? []) out[r.kind as Kind]?.push(r.data)
    n += data?.length ?? 0
    if (!data || data.length < 1000) break
  }
  await importAll({ app: 'cadence', version: 2, exportedAt: new Date().toISOString(), ...out } as Parameters<typeof importAll>[0])
  return n
}

// ---------- Connexion (e-mail + mot de passe ; comptes créés dans le dashboard, pas d'inscription) ----------

export async function signIn(email: string, password: string) {
  const sb = await client()
  const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password })
  if (error) throw new Error(frMessage(error))
}

export async function changePassword(password: string) {
  const sb = await client()
  const { error } = await sb.auth.updateUser({ password })
  if (error) throw new Error(frMessage(error))
}

export async function signOut() {
  const sb = await client()
  await sb.auth.signOut()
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
        set({ email: user?.email ?? null, lastAt: user ? readCursor(user.id).lastAt : null, error: null })
        // Appel différé : supabase-js déconseille d'attendre une requête dans ce rappel.
        if (user && (event === 'SIGNED_IN' || event === 'INITIAL_SESSION')) setTimeout(() => void pushNow(), 0)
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

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      clearTimeout(timer)
      void pushNow()
    }
  })
  window.addEventListener('online', () => void pushNow())
}
