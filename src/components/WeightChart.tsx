import { useState, type PointerEvent } from 'react'
import type { WeighIn } from '../data/types'
import { addDays, dayKey, formatShort, parseKey } from '../lib/dates'
import { average7, daysBetween, formatKg } from '../lib/nutrition'

const W = 360, H = 180, L = 34, R = 10, T = 10, B = 24
const fmtAxis = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' })

/** Pas « rond » donnant au plus 5 graduations */
const niceStep = (span: number) => [0.5, 1, 2, 5, 10, 20].find((s) => span / s <= 4) ?? 50

/** Courbe du poids : pesées en points discrets, moyenne sur 7 jours en ligne. `list` triée par date. */
export default function WeightChart({ list, days, today }: { list: WeighIn[]; days: number; today: string }) {
  const [sel, setSel] = useState<string | null>(null)
  const from = dayKey(addDays(parseKey(today), -(days - 1)))
  const pts = list.filter((w) => w.date >= from && w.date <= today).map((w) => ({ ...w, avg: average7(list, w.date)! }))
  if (!pts.length) return <div className="muted small" style={{ padding: '24px 0', textAlign: 'center' }}>Aucune pesée sur cette période.</div>

  const vals = pts.flatMap((p) => [p.kg, p.avg])
  const step = niceStep(Math.max(...vals) - Math.min(...vals))
  let lo = Math.floor(Math.min(...vals) / step) * step
  let hi = Math.ceil(Math.max(...vals) / step) * step
  if (hi - lo < 2 * step) { lo -= step; hi += step }
  const ticks = Array.from({ length: Math.round((hi - lo) / step) + 1 }, (_, i) => lo + i * step)
  const x = (d: string) => L + (daysBetween(from, d) / Math.max(1, days - 1)) * (W - L - R)
  const y = (v: number) => T + ((hi - v) / (hi - lo)) * (H - T - B)

  const cur = pts.find((p) => p.date === sel) ?? pts[pts.length - 1]
  const pick = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const px = ((e.clientX - r.left) / r.width) * W
    setSel(pts.reduce((a, p) => (Math.abs(x(p.date) - px) < Math.abs(x(a.date) - px) ? p : a)).date)
  }
  const mid = dayKey(addDays(parseKey(from), Math.round((days - 1) / 2)))

  return (
    <>
      <div className="row between small num" style={{ marginBottom: 6 }}>
        <span className="muted">{formatShort(cur.date)}</span>
        <span>{formatKg(cur.kg)} kg <span className="muted">· moyenne {formatKg(cur.avg)}</span></span>
      </div>
      <svg className="weight-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Courbe du poids, détail dans la liste des pesées" onPointerDown={pick} onPointerMove={pick}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="var(--line)" />
            <text x={L - 6} y={y(t) + 4} textAnchor="end">{t.toLocaleString('fr-FR')}</text>
          </g>
        ))}
        <text x={L} y={H - 6}>{fmtAxis.format(parseKey(from))}</text>
        <text x={x(mid)} y={H - 6} textAnchor="middle">{fmtAxis.format(parseKey(mid))}</text>
        <text x={W - R} y={H - 6} textAnchor="end">{fmtAxis.format(parseKey(today))}</text>
        <line x1={x(cur.date)} x2={x(cur.date)} y1={T} y2={H - B} stroke="var(--muted)" strokeOpacity={0.5} />
        {pts.map((p) => <circle key={p.id} cx={x(p.date)} cy={y(p.kg)} r={days > 100 ? 1.8 : 2.8} fill="var(--muted)" fillOpacity={0.75} />)}
        <polyline points={pts.map((p) => `${x(p.date)},${y(p.avg)}`).join(' ')} fill="none" stroke="var(--nutrition)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={x(cur.date)} cy={y(cur.avg)} r={4.5} fill="var(--nutrition)" stroke="var(--card)" strokeWidth={2} />
      </svg>
      <div className="legend" style={{ marginTop: 8 }}>
        <span><i className="key-line" />Moyenne 7 jours</span>
        <span><span className="dot" style={{ background: 'var(--muted)', width: 7, height: 7 }} />Pesées</span>
      </div>
    </>
  )
}
