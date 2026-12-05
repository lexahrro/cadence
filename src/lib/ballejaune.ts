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
