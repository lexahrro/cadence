import type { streak } from '../lib/streak'

/** Une pastille par semaine, remplie selon l'avancement vers l'objectif ; la dernière est la semaine en cours. */
export default function StreakDots({ weeks, goal }: { weeks: ReturnType<typeof streak>['last']; goal: number }) {
  return (
    <div className="streak-dots">
      {weeks.map((w, i) => (
        <span key={w.key} title={`${w.label} : ${w.n}/${goal}`} className={i === weeks.length - 1 ? 'now' : ''}>
          {w.fill > 0 && <i className={w.fill >= 1 ? 'on' : ''} style={{ width: `${w.fill * 100}%` }} />}
        </span>
      ))}
    </div>
  )
}
