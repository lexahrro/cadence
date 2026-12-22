import { useState } from 'react'
import { formatRest } from '../lib/format'
import RestWheels from './RestWheels'

const RESTS = [60, 90, 120, 180]

/** Ligne « Repos » d'une série ou d'un tour : durées courantes + durée libre à la molette. */
export default function RestPicker({ value, onChange }: { value: number; onChange: (sec: number) => void }) {
  const [picking, setPicking] = useState(false)
  const custom = !RESTS.includes(value)
  return (
    <>
      <div className="opts rest-opts">
        <span className="muted small">Repos</span>
        {RESTS.map((r) => (
          <button key={r} className={`chip ${value === r ? 'on' : ''}`} onClick={() => onChange(r)}>{formatRest(r)}</button>
        ))}
        <button className={`chip ${custom ? 'on' : ''}`} aria-label="Autre durée de repos" onClick={() => setPicking(true)}>{custom ? formatRest(value) : 'Autre'}</button>
      </div>
      {picking && <RestWheels title="Temps de repos" initial={value} onPick={onChange} onClose={() => setPicking(false)} />}
    </>
  )
}
