// Lecture du planning Balle Jaune (HTML renvoyé par /reservation/day).
// Sans dépendance : prend un `Document` déjà parsé (linkedom côté Deno, DOMParser dans les tests).

export interface Slot {
  court: string
  courtId: string
  start: string // "HH:MM"
  end: string
  startMin: number
  duration: number
}

const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

/** Créneaux libres et réservables (ni passés, ni désactivés), triés par heure puis terrain. */
export function parseFreeSlots(doc: Document): Slot[] {
  const out: Slot[] = []
  for (const table of Array.from(doc.querySelectorAll('table.schedule-table-slots'))) {
    const courtId = table.getAttribute('data-schedule') ?? ''
    const container = table.closest('.schedule-container')
    const court = container?.querySelector('.schedule-header-name .media-body')?.textContent?.replace(/\s+/g, ' ').trim() || `Terrain ${courtId}`
    for (const a of Array.from(table.querySelectorAll('a.slot.slot-free'))) {
      const cls = a.getAttribute('class') ?? ''
      if (/\bslot-(disabled|expired)\b/.test(cls)) continue
      const startMin = Number(a.getAttribute('data-timestart'))
      const duration = Number(a.getAttribute('data-duration'))
      if (!Number.isFinite(startMin) || !Number.isFinite(duration) || duration <= 0) continue
      out.push({ court, courtId, startMin, duration, start: hhmm(startMin), end: hhmm(startMin + duration) })
    }
  }
  return out.sort((x, y) => x.startMin - y.startMin || x.court.localeCompare(y.court, 'fr', { numeric: true }))
}

/** Le HTML contient-il un planning ? (sinon : session expirée / page de connexion). */
export const hasPlanning = (doc: Document) => doc.querySelector('table.schedule-table-slots') != null

/** Groupes de terrains proposés par le club (Tennis Extérieur, Intérieur, Padel…). */
export function parseGroups(doc: Document): { id: string; name: string }[] {
  const seen = new Map<string, string>()
  for (const a of Array.from(doc.querySelectorAll('a[data-schedule-group-id]'))) {
    const id = a.getAttribute('data-schedule-group-id') ?? ''
    if (!id || id === '0' || seen.has(id)) continue
    const name = a.querySelector('.hidden-phone')?.textContent?.trim() || a.textContent?.replace(/\s+/g, ' ').trim() || id
    seen.set(id, name)
  }
  return [...seen].map(([id, name]) => ({ id, name }))
}

/** Champs du formulaire de connexion de la page club (club_id + jeton CSRF). */
export function parseLoginForm(doc: Document): { action: string; fields: Record<string, string> } | null {
  const form = Array.from(doc.querySelectorAll('form')).find((f) => (f.getAttribute('action') ?? '').includes('/auth/login'))
  if (!form) return null
  const fields: Record<string, string> = {}
  for (const i of Array.from(form.querySelectorAll('input[type="hidden"]'))) {
    const n = i.getAttribute('name')
    if (n) fields[n] = i.getAttribute('value') ?? ''
  }
  return { action: form.getAttribute('action') ?? '', fields }
}
