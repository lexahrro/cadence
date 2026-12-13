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

// ---------- Import des séances jouées ----------

export interface BjPlayed { id: string; date: string; start: string; end: string; durationMin: number; court: string; partners: string[] }
const IMPORT_AT_KEY = 'cadence.ballejaune.importAt'

/**
 * Ajoute à Cadence les séances Balle Jaune terminées qui n'y sont pas encore.
 * Ignore une séance déjà importée (même supprimée depuis) ou un jour où une séance de tennis
 * a été saisie à la main. Au plus une fois toutes les 30 min, sauf force.
 */
export async function importBjHistory(force = false): Promise<number> {
  const last = Number(localStorage.getItem(IMPORT_AT_KEY) ?? 0)
  if (!force && Date.now() - last < 30 * 60000) return 0
  const { addSession, tennisSessionsAll } = await import('../data/repo')
  const data = await relay({ action: 'history' }, {}, 30000)
  const played: BjPlayed[] = data.sessions ?? []
  const existing = await tennisSessionsAll()
  const imported = new Set(existing.map((s) => s.externalId).filter(Boolean))
  const manualDays = new Set(existing.filter((s) => !s.externalId && s.deletedAt === null).map((s) => s.date))
  let added = 0
  for (const p of played.sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))) {
    const ext = `ballejaune:${p.id}`
    if (imported.has(ext) || manualDays.has(p.date)) continue
    const [y, m, d] = p.date.split('-').map(Number)
    const [hh, mm] = p.start.split(':').map(Number)
    const who = p.partners.length ? ` · avec ${p.partners.join(', ')}` : ''
    await addSession({
      sport: 'tennis',
      status: 'done',
      date: p.date,
      startedAt: new Date(y, m - 1, d, hh, mm).getTime(),
      durationMin: p.durationMin,
      note: `${p.court} · ${p.start}–${p.end}${who}`,
      externalId: ext,
    })
    imported.add(ext)
    added++
  }
  localStorage.setItem(IMPORT_AT_KEY, String(Date.now()))
  return added
}

// ---------- Import des passages en salle Wellpass ----------

export interface WpCheckin { date: string; time: string; gym: string }
const WP_IMPORT_AT_KEY = 'cadence.wellpass.importAt'

/**
 * Ajoute à Cadence, en séances de muscu terminées (sans exercices), les passages Wellpass
 * listés dans le secret WELLPASS_CSV du relais. Ignore un passage déjà importé (même supprimé
 * depuis) ou un jour où une séance de muscu a été saisie dans Cadence. Au plus une fois par jour.
 */
export async function importWellpass(force = false): Promise<number> {
  const { url, key } = getBjConfig()
  if (!url || !key) return 0
  const last = Number(localStorage.getItem(WP_IMPORT_AT_KEY) ?? 0)
  if (!force && Date.now() - last < 24 * 3600000) return 0
  const { addSession, workoutSessionsAll } = await import('../data/repo')
  const data = await relay({ action: 'wellpass' }, {}, 20000)
  const list: WpCheckin[] = data.sessions ?? []
  const existing = await workoutSessionsAll()
  const imported = new Set(existing.map((s) => s.externalId).filter(Boolean))
  const manualDays = new Set(existing.filter((s) => !s.externalId && s.deletedAt === null).map((s) => s.date))
  let added = 0
  for (const c of list.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))) {
    const ext = `wellpass:${c.date}T${c.time}`
    if (imported.has(ext) || manualDays.has(c.date)) continue
    const [y, m, d] = c.date.split('-').map(Number)
    const [hh, mm] = c.time.split(':').map(Number)
    await addSession({
      sport: 'workout',
      status: 'done',
      date: c.date,
      startedAt: new Date(y, m - 1, d, hh, mm).getTime(),
      note: `${c.gym} · ${c.time} (Wellpass)`,
      externalId: ext,
    })
    imported.add(ext)
    added++
  }
  localStorage.setItem(WP_IMPORT_AT_KEY, String(Date.now()))
  return added
}

// ---------- Import des séances de tennis hors Balle Jaune actuel ----------

export interface TennisExtra { date: string; time: string; durationMin: number; note: string }
const TX_IMPORT_AT_KEY = 'cadence.tennisExtra.importAt'

/**
 * Ajoute à Cadence les séances de tennis listées dans le secret TENNIS_CSV du relais
 * (ex. autre club, d'après les mails). Ignore une séance déjà importée (même supprimée depuis)
 * ou un jour où une séance de tennis a été saisie à la main. Au plus une fois par jour.
 */
export async function importTennisExtra(force = false): Promise<number> {
  const { url, key } = getBjConfig()
  if (!url || !key) return 0
  const last = Number(localStorage.getItem(TX_IMPORT_AT_KEY) ?? 0)
  if (!force && Date.now() - last < 24 * 3600000) return 0
  const { addSession, tennisSessionsAll } = await import('../data/repo')
  const data = await relay({ action: 'tennis-extra' }, {}, 20000)
  const list: TennisExtra[] = data.sessions ?? []
  const existing = await tennisSessionsAll()
  const imported = new Set(existing.map((s) => s.externalId).filter(Boolean))
  const manualDays = new Set(existing.filter((s) => !s.externalId && s.deletedAt === null).map((s) => s.date))
  let added = 0
  for (const t of list.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))) {
    const ext = `tennis:${t.date}T${t.time}`
    if (imported.has(ext) || manualDays.has(t.date)) continue
    const [y, m, d] = t.date.split('-').map(Number)
    const [hh, mm] = t.time.split(':').map(Number)
    await addSession({
      sport: 'tennis',
      status: 'done',
      date: t.date,
      startedAt: new Date(y, m - 1, d, hh, mm).getTime(),
      durationMin: t.durationMin,
      note: t.note,
      externalId: ext,
    })
    imported.add(ext)
    added++
  }
  localStorage.setItem(TX_IMPORT_AT_KEY, String(Date.now()))
  return added
}

// ---------- Import des journées de ski (export Slopes) ----------

export interface SkiDay { date: string; time: string; durationMin: number; runs: number; verticalM: number; distanceKm: number; topSpeedKmh: number; resort: string }
const SKI_IMPORT_AT_KEY = 'cadence.ski.importAt'

/**
 * Ajoute à Cadence les journées de ski listées dans le secret SKI_CSV du relais (résumés calculés
 * depuis l'export Slopes, une ligne par jour). Ignore un jour déjà importé (même supprimé depuis)
 * ou un jour où une séance de ski a été saisie à la main. Au plus une fois par jour.
 */
export async function importSki(force = false): Promise<number> {
  const { url, key } = getBjConfig()
  if (!url || !key) return 0
  const last = Number(localStorage.getItem(SKI_IMPORT_AT_KEY) ?? 0)
  if (!force && Date.now() - last < 24 * 3600000) return 0
  const { addSession, skiSessionsAll } = await import('../data/repo')
  const data = await relay({ action: 'ski' }, {}, 20000)
  const list: SkiDay[] = data.sessions ?? []
  const existing = await skiSessionsAll()
  const imported = new Set(existing.map((s) => s.externalId).filter(Boolean))
  const manualDays = new Set(existing.filter((s) => !s.externalId && s.deletedAt === null).map((s) => s.date))
  let added = 0
  for (const d of list.sort((a, b) => a.date.localeCompare(b.date))) {
    const ext = `ski:${d.date}`
    if (imported.has(ext) || manualDays.has(d.date)) continue
    const [y, m, dd] = d.date.split('-').map(Number)
    const [hh, mm] = d.time.split(':').map(Number)
    await addSession({
      sport: 'ski',
      status: 'done',
      date: d.date,
      startedAt: new Date(y, m - 1, dd, hh, mm).getTime(),
      durationMin: d.durationMin,
      distanceKm: d.distanceKm,
      ski: { resort: d.resort, runs: d.runs, verticalM: d.verticalM, topSpeedKmh: d.topSpeedKmh },
      note: 'Importé de Slopes',
      externalId: ext,
    })
    imported.add(ext)
    added++
  }
  localStorage.setItem(SKI_IMPORT_AT_KEY, String(Date.now()))
  return added
}
