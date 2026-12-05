// Accès aux créneaux Balle Jaune via le relais Supabase (supabase/functions/ballejaune-slots).
// Réglages gardés sur l'appareil (localStorage), hors de la base et des exports.

export interface BjSlot { court: string; courtId: string; start: string; end: string; startMin: number; duration: number }
export interface BjDay { date: string; groups: { id: string; name: string }[]; slots: BjSlot[] }
export interface BjConfig { url: string; key: string }

const KEY = 'cadence.ballejaune'
const GROUP_KEY = 'cadence.ballejaune.group'

export function getBjConfig(): BjConfig {
  try {
    const c = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    return { url: c.url ?? '', key: c.key ?? '' }
  } catch {
    return { url: '', key: '' }
  }
}
export const setBjConfig = (c: BjConfig) => localStorage.setItem(KEY, JSON.stringify({ url: c.url.trim(), key: c.key.trim() }))
export const getBjGroup = () => localStorage.getItem(GROUP_KEY) ?? '-1'
export const setBjGroup = (g: string) => localStorage.setItem(GROUP_KEY, g)

/** Lien vers le planning Balle Jaune du jour (pour réserver en attendant la résa intégrée). */
export const bjPlanningUrl = (offset: number, group: string) =>
  `https://ballejaune.com/reservation/#date=${offset}&group=${group}&page=0&view=day`

export async function fetchBjDay(offset: number, group: string, signal?: AbortSignal): Promise<BjDay> {
  const { url, key } = getBjConfig()
  if (!url || !key) throw new Error('Relais Balle Jaune non configuré (Réglages).')
  const u = new URL(url)
  u.searchParams.set('date', String(offset))
  u.searchParams.set('group', group)
  const timeout = AbortSignal.timeout(20000)
  const res = await fetch(u, {
    headers: { 'x-cadence-key': key },
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  }).catch((e: Error) => {
    throw new Error(e.name === 'TimeoutError' ? 'Balle Jaune ne répond pas (20 s).' : 'Relais injoignable (réseau ?).')
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error ?? `Erreur du relais (HTTP ${res.status})`)
  return data as BjDay
}

// ---------- Réservation ----------

export interface BjMember { id: string; name: string }
const MEMBERS_KEY = 'cadence.ballejaune.members'
const RECENT_KEY = 'cadence.ballejaune.recent'

async function relay(params: Record<string, string>, init: RequestInit = {}, ms = 20000) {
  const { url, key } = getBjConfig()
  if (!url || !key) throw new Error('Relais Balle Jaune non configuré (Réglages).')
  const u = new URL(url)
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v)
  const res = await fetch(u, { ...init, headers: { ...init.headers, 'x-cadence-key': key }, signal: AbortSignal.timeout(ms) }).catch((e: Error) => {
    throw new Error(e.name === 'TimeoutError' ? `Balle Jaune ne répond pas (${ms / 1000} s).` : 'Relais injoignable (réseau ?).')
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok && !('ok' in data)) throw new Error(data.error ?? `Erreur du relais (HTTP ${res.status})`)
  return data
}

const slotQuery = (s: BjSlot, offset: number) => ({ date: String(offset), schedule: s.courtId, timestart: String(s.startMin), duration: String(s.duration) })

/** Membres du club (cache local 7 jours). */
export async function fetchBjMembers(s: BjSlot, offset: number): Promise<BjMember[]> {
  try {
    const c = JSON.parse(localStorage.getItem(MEMBERS_KEY) ?? 'null')
    if (c && Date.now() - c.at < 7 * 86400000 && c.list?.length) return c.list
  } catch { /* cache illisible */ }
  const data = await relay({ action: 'members', ...slotQuery(s, offset) }, {}, 30000)
  const list: BjMember[] = data.members ?? []
  if (list.length) localStorage.setItem(MEMBERS_KEY, JSON.stringify({ at: Date.now(), list }))
  return list
}

export function getRecentPartners(): BjMember[] {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]')
  } catch {
    return []
  }
}
function pushRecentPartner(m: BjMember) {
  const list = [m, ...getRecentPartners().filter((r) => r.id !== m.id)].slice(0, 6)
  localStorage.setItem(RECENT_KEY, JSON.stringify(list))
}

/** Réserve le créneau avec un partenaire. Jamais relancé automatiquement. */
export async function bookBj(s: BjSlot, offset: number, partner: BjMember): Promise<{ ok: boolean; message: string }> {
  const data = await relay(
    { action: 'book' },
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...slotQuery(s, offset), partner: partner.id }) },
    30000,
  )
  if (data.ok) pushRecentPartner(partner)
  return { ok: !!data.ok, message: data.message ?? data.error ?? 'Réponse inattendue' }
}

// ---------- Mes réservations ----------

export interface BjBooking { id: string; court: string; when: string; players: string }

export async function fetchMyBookings(): Promise<BjBooking[]> {
  const data = await relay({ action: 'mine' })
  return data.bookings ?? []
}

/** Annule une réservation à venir (le relais vérifie qu'elle est bien dans « Mes réservations »). */
export async function cancelBj(b: BjBooking): Promise<{ ok: boolean; message: string }> {
  const data = await relay(
    { action: 'cancel' },
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: b.id }) },
    30000,
  )
  return { ok: !!data.ok, message: data.message ?? data.error ?? 'Réponse inattendue' }
}
