const pad = (n: number) => String(n).padStart(2, '0')

/** Clé de jour locale AAAA-MM-JJ */
export const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const todayKey = () => dayKey(new Date())
export const parseKey = (k: string) => {
  const [y, m, d] = k.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** Lundi de la semaine contenant d */
export function startOfWeek(d: Date) {
  const r = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  r.setDate(r.getDate() - ((r.getDay() + 6) % 7))
  return r
}
export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
export const addMonths = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth() + n, 1)
export const monthKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`

/** Numéro de semaine ISO */
export function isoWeek(d: Date) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7))
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1))
  return Math.ceil(((t.getTime() - y0.getTime()) / 86400000 + 1) / 7)
}

const fmtLong = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
const fmtShort = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })
const fmtMonth = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' })
const fmtMonthShort = new Intl.DateTimeFormat('fr-FR', { month: 'short' })

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
export const formatLong = (k: string) => cap(fmtLong.format(parseKey(k)))
export const formatShort = (k: string) => cap(fmtShort.format(parseKey(k)))
export const formatMonth = (d: Date) => cap(fmtMonth.format(d))
export const formatMonthShort = (d: Date) => fmtMonthShort.format(d).replace('.', '')

export function relativeDay(k: string) {
  const today = todayKey()
  if (k === today) return "Aujourd'hui"
  if (k === dayKey(addDays(new Date(), -1))) return 'Hier'
  return formatShort(k)
}

/** « Aujourd'hui », « Hier », « Il y a 5 jours », « Il y a 3 mois »… */
export function sinceDay(k: string) {
  const days = Math.round((parseKey(todayKey()).getTime() - parseKey(k).getTime()) / 86400000)
  if (days <= 0) return "Aujourd'hui"
  if (days === 1) return 'Hier'
  if (days < 45) return `Il y a ${days} jours`
  const months = Math.round(days / 30.4)
  if (months < 12) return `Il y a ${months} mois`
  const years = Math.round(days / 365)
  return `Il y a ${years} an${years > 1 ? 's' : ''}`
}
