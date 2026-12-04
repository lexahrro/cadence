import { useEffect, useRef } from 'react'
import { formatRest } from '../lib/format'
import { useNow } from '../lib/useNow'

export interface RestState { end: number; total: number }

export default function RestTimer({ rest, onChange }: { rest: RestState; onChange: (r: RestState | null) => void }) {
  const now = useNow(250)
  const left = Math.max(0, Math.ceil((rest.end - now) / 1000))
  const done = left === 0
  const buzzed = useRef(false)
  useEffect(() => {
    if (done && !buzzed.current) {
      buzzed.current = true
      navigator.vibrate?.([200, 100, 200])
    }
    if (!done) buzzed.current = false
  }, [done])

  return (
    <div className={`rest-bar ${done ? 'done' : ''}`}>
      <div className="inner">
        <div className="time">{done ? 'Go' : formatRest(left)}</div>
        <div className="track"><div style={{ width: `${(left / rest.total) * 100}%` }} /></div>
        <button className="btn sm" onClick={() => onChange(done ? { end: Date.now() + 15000, total: 15 } : { end: rest.end + 15000, total: rest.total + 15 })}>+15 s</button>
        <button className="btn sm ghost" onClick={() => onChange(null)}>{done ? 'OK' : 'Passer'}</button>
      </div>
    </div>
  )
}
