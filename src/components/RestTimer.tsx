import { useEffect, useRef, useState } from 'react'
import { beep } from '../lib/beep'
import { formatRest } from '../lib/format'
import { useNow } from '../lib/useNow'
import { useWakeLock } from '../lib/useWakeLock'
import { IconPause, IconPlay } from './Icons'
import RestWheels from './RestWheels'

/** end : heure de fin ; total : durée en s ; paused : ms restantes si en pause (end est alors ignoré) */
export interface RestState { end: number; total: number; paused?: number }

const startRest = (sec: number): RestState => ({ end: Date.now() + sec * 1000, total: sec })

export default function RestTimer({ rest, onChange }: { rest: RestState; onChange: (r: RestState | null) => void }) {
  const now = useNow(250)
  const [picking, setPicking] = useState(false)
  const paused = rest.paused != null
  // useNow peut avoir jusqu'à 250 ms de retard sur le début du repos
  const leftMs = Math.min(rest.total * 1000, Math.max(0, rest.paused ?? rest.end - now))
  const left = Math.ceil(leftMs / 1000)
  const done = left === 0
  const alerted = useRef(false)
  useWakeLock(!done && !paused)

  useEffect(() => {
    if (done && !alerted.current) {
      alerted.current = true
      // Repos fini depuis un moment (retour sur l'app) : « Go » suffit
      if (Date.now() - rest.end < 3000) {
        navigator.vibrate?.([200, 100, 200])
        beep()
      }
    }
    if (!done) alerted.current = false
  }, [done, rest.end])

  const add = (sec: number) => {
    if (done) return onChange(startRest(sec))
    const ms = Math.max(0, (rest.paused ?? rest.end - Date.now()) + sec * 1000)
    const total = Math.max(1, rest.total + sec, Math.ceil(ms / 1000))
    onChange(paused && ms > 0 ? { ...rest, total, paused: ms } : { end: Date.now() + ms, total })
  }
  const togglePause = () => {
    if (rest.paused != null) onChange({ end: Date.now() + rest.paused, total: rest.total })
    else onChange({ ...rest, paused: Math.max(1, rest.end - Date.now()) })
  }

  return (
    <>
      <div className={`rest-bar ${done ? 'done' : ''} ${paused ? 'paused' : ''}`}>
        <div className="inner">
          <button className="time" aria-label="Modifier le repos restant" onClick={() => setPicking(true)}>{done ? 'Go' : formatRest(left)}</button>
          {!done && <button className="btn sm" aria-label={paused ? 'Reprendre' : 'Pause'} onClick={togglePause}>{paused ? <IconPlay /> : <IconPause />}</button>}
          {!done && <button className="btn sm" onClick={() => add(-15)}>−15</button>}
          <button className="btn sm" onClick={() => add(15)}>+15</button>
          <button className="btn sm ghost" onClick={() => onChange(null)}>{done ? 'OK' : 'Passer'}</button>
          <div className="track"><div style={{ width: `${(leftMs / (rest.total * 1000)) * 100}%` }} /></div>
        </div>
      </div>
      {/* Hors de la barre : sinon la feuille passerait sous les onglets */}
      {picking && <RestWheels title="Repos restant" initial={done ? rest.total : left} onPick={(sec) => onChange(startRest(sec))} onClose={() => setPicking(false)} />}
    </>
  )
}
