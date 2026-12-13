import { Link } from 'react-router-dom'
import { SPORT_LABEL, type Session } from '../data/types'
import { relativeDay } from '../lib/dates'
import { formatDuration, formatNum, formatPace, formatVertical } from '../lib/format'
import { IconChev } from './Icons'

export function sessionSummary(s: Session, setCount?: number) {
  const parts: string[] = []
  if (s.sport === 'run' && s.distanceKm) parts.push(`${formatNum(s.distanceKm)} km`, formatPace(s.distanceKm, s.durationMin))
  if (s.sport === 'ski') {
    if (s.ski?.resort) parts.push(s.ski.resort)
    if (s.ski?.runs) parts.push(`${s.ski.runs} descente${s.ski.runs > 1 ? 's' : ''}`)
    if (s.ski?.verticalM) parts.push(`${formatVertical(s.ski.verticalM)}`)
    return parts.join(' · ') || (s.durationMin ? formatDuration(s.durationMin) : '')
  }
  if (s.durationMin) parts.push(formatDuration(s.durationMin))
  if (s.sport === 'workout' && setCount != null) parts.push(`${setCount} série${setCount > 1 ? 's' : ''}`)
  return parts.join(' · ')
}

export default function SessionItem({ s, showDate = true, title, setCount }: { s: Session; showDate?: boolean; title?: string; setCount?: number }) {
  const summary = sessionSummary(s, setCount)
  return (
    <Link to={s.status === 'active' ? '/workout' : `/session/${s.id}`} className="list-item">
      <span className={`dot ${s.sport}`} />
      <div className="grow">
        <div className="ellipsis" style={{ fontWeight: 550 }}>{title ?? SPORT_LABEL[s.sport]}{s.status === 'active' && ' · en cours'}</div>
        <div className="muted small ellipsis num">
          {[showDate ? relativeDay(s.date) : null, summary || null].filter(Boolean).join(' · ')}
        </div>
      </div>
      <IconChev />
    </Link>
  )
}
