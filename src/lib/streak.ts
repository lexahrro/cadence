import type { Session } from '../data/types'
import { addDays, dayKey, isoWeek, parseKey, startOfWeek } from './dates'

/** Semaines d'affilée (lun.–dim., au moins `goal` séances) : série actuelle, record, 12 dernières semaines.
 *  La semaine en cours non atteinte ne casse pas la série. */
export function streak(sessions: Session[], goal: number) {
  const count = new Map<string, number>()
  for (const s of sessions) {
    const k = dayKey(startOfWeek(parseKey(s.date)))
    count.set(k, (count.get(k) ?? 0) + 1)
  }
  const ok = (k: string) => (count.get(k) ?? 0) >= goal
  const cw = startOfWeek(new Date())
  let current = 0
  for (let w = ok(dayKey(cw)) ? cw : addDays(cw, -7); ok(dayKey(w)); w = addDays(w, -7)) current++
  let best = 0, run = 0, prev = ''
  for (const k of [...count.keys()].filter(ok).sort()) {
    run = prev && dayKey(addDays(parseKey(prev), 7)) === k ? run + 1 : 1
    best = Math.max(best, run)
    prev = k
  }
  const last = Array.from({ length: 12 }, (_, i) => {
    const w = addDays(cw, -7 * (11 - i))
    const n = count.get(dayKey(w)) ?? 0
    return { key: dayKey(w), label: `S${isoWeek(w)}`, n, fill: Math.min(1, n / goal) }
  })
  return { current, best, last }
}
