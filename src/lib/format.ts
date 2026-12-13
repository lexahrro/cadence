/** "1:05:30" ou "45:30" à partir de minutes décimales */
export function formatDuration(min: number | null) {
  if (min == null) return '—'
  const total = Math.round(min * 60)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  if (h > 0) return `${h} h ${String(m).padStart(2, '0')}`
  return `${m} min`
}

/** Allure en min/km, ex. "5'12\"/km" */
export function formatPace(distanceKm: number | null, durationMin: number | null) {
  if (!distanceKm || !durationMin) return '—'
  const secPerKm = Math.round((durationMin * 60) / distanceKm)
  const m = Math.floor(secPerKm / 60)
  const s = secPerKm % 60
  return `${m}'${String(s).padStart(2, '0')}"/km`
}

export function formatRest(sec: number) {
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return m ? `${m}:${String(s).padStart(2, '0')}` : `${s}s`
}

export const formatNum = (n: number) => (Number.isInteger(n) ? String(n) : n.toLocaleString('fr-FR', { maximumFractionDigits: 2 }))

/** Parse "1,5" ou "1.5" */
export function parseNum(v: string): number | null {
  const n = parseFloat(v.replace(',', '.'))
  return Number.isFinite(n) ? n : null
}

/** Durée saisie "h:mm:ss", "mm:ss" ou minutes → minutes */
export function parseDuration(v: string): number | null {
  const parts = v.trim().split(':').map((p) => parseFloat(p.replace(',', '.')))
  if (!parts.length || parts.some((p) => !Number.isFinite(p))) return null
  if (parts.length === 1) return parts[0]
  if (parts.length === 2) return parts[0] + parts[1] / 60
  if (parts.length === 3) return parts[0] * 60 + parts[1] + parts[2] / 60
  return null
}

/** Durée saisie en minutes ou "h:mm" (tennis, ski, muscu) → minutes. "h:mm:ss" reste accepté. */
export function parseHoursMin(v: string): number | null {
  const m = v.trim().match(/^(\d+)[:hH](\d{1,2})$/)
  return m ? Number(m[1]) * 60 + Number(m[2]) : parseDuration(v)
}

export function durationToInput(min: number | null) {
  if (min == null) return ''
  const total = Math.round(min * 60)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const p = (n: number) => String(n).padStart(2, '0')
  return h ? `${h}:${p(m)}:${p(s)}` : s ? `${m}:${p(s)}` : String(m)
}

/** Charge affichée : "60 kg", "PDC" ou "PDC +10 kg" */
export function formatLoad(weight: number, bodyweight?: boolean) {
  if (!bodyweight) return `${formatNum(weight)} kg`
  return weight ? `PDC +${formatNum(weight)} kg` : 'PDC'
}

/** Dénivelé : "6 816 m" (espace fine insécable des milliers) */
export const formatVertical = (m: number) => `${Math.round(m).toLocaleString('fr-FR')} m`
