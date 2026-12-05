import { timerMs, type BlockTimer } from '../data/types'
import { useNow } from '../lib/useNow'

export function formatClock(ms: number) {
  const s = Math.floor(ms / 1000)
  const h = Math.floor(s / 3600)
  const p = (n: number) => String(n).padStart(2, '0')
  const m = Math.floor((s % 3600) / 60)
  return h ? `${h}:${p(m)}:${p(s % 60)}` : `${m}:${p(s % 60)}`
}

function Live({ t }: { t: BlockTimer }) {
  const now = useNow()
  return <>{formatClock(timerMs(t, now))}</>
}

/** Temps passé sur un bloc (exercice ou bi-set), en direct tant que son chrono tourne. */
export default function BlockClock({ timer }: { timer?: BlockTimer }) {
  if (!timer) return null
  const running = timer.since != null
  return (
    <div className="num small" style={{ color: running ? 'var(--accent)' : 'var(--muted)', fontWeight: running ? 600 : 400 }}>
      {running ? <Live t={timer} /> : formatClock(timer.ms)}
    </div>
  )
}
