import { useLayoutEffect, useRef, useState } from 'react'
import { formatRest } from '../lib/format'
import Sheet from './Sheet'

const ROW = 40 // hauteur d'une ligne, identique à .wheel button dans styles.css
const MAX_MIN = 10
const STEP = 5
const MINUTES = Array.from({ length: MAX_MIN + 1 }, (_, i) => i)
const SECONDS = Array.from({ length: 60 / STEP }, (_, i) => i * STEP)

function Wheel({ values, value, label, unit, onChange }: { values: number[]; value: number; label: string; unit: string; onChange: (v: number) => void }) {
  const el = useRef<HTMLDivElement>(null)
  const index = Math.max(0, values.indexOf(value))

  // Position de départ seulement : ensuite, c'est le défilement qui donne la valeur.
  useLayoutEffect(() => { el.current!.scrollTop = index * ROW }, [])

  const goTo = (i: number) => el.current!.scrollTo({ top: i * ROW, behavior: 'smooth' })

  return (
    <div className="wheel-col">
      <div
        ref={el}
        className="wheel"
        role="spinbutton"
        tabIndex={0}
        aria-label={label}
        aria-valuenow={value}
        aria-valuemin={values[0]}
        aria-valuemax={values[values.length - 1]}
        onScroll={(e) => {
          const i = Math.round(e.currentTarget.scrollTop / ROW)
          const v = values[Math.min(values.length - 1, Math.max(0, i))]
          if (v !== value) onChange(v)
        }}
        onKeyDown={(e) => {
          const d = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0
          if (!d) return
          e.preventDefault()
          goTo(index + d)
        }}
      >
        {values.map((v, i) => (
          <button key={v} type="button" tabIndex={-1} className={v === value ? 'on' : ''} onClick={() => goTo(i)}>{String(v).padStart(2, '0')}</button>
        ))}
      </div>
      <span className="muted">{unit}</span>
    </div>
  )
}

/** Choix d'une durée de repos à la molette, de 0:05 à 10:00 par pas de 5 s. */
export default function RestWheels({ title, initial, onPick, onClose }: { title: string; initial: number; onPick: (sec: number) => void; onClose: () => void }) {
  const [sec, setSec] = useState(() => Math.min(MAX_MIN * 60, Math.max(STEP, Math.ceil(initial / STEP) * STEP)))
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return (
    <Sheet title={title} onClose={onClose}>
      <div className="wheels">
        <Wheel label="Minutes" unit="min" values={MINUTES} value={m} onChange={(v) => setSec(v === MAX_MIN ? v * 60 : v * 60 + s)} />
        {/* À 10 min, seul 00 est proposé */}
        <Wheel label="Secondes" unit="s" values={m === MAX_MIN ? [0] : SECONDS} value={s} onChange={(v) => setSec(m * 60 + v)} />
      </div>
      <div className="grid2" style={{ marginTop: 16 }}>
        <button className="btn" onClick={onClose}>Annuler</button>
        <button className="btn primary" disabled={sec === 0} onClick={() => { onPick(sec); onClose() }}>{sec ? `Choisir ${formatRest(sec)}` : 'Choisir'}</button>
      </div>
    </Sheet>
  )
}
