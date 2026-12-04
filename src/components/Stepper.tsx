import { useEffect, useState } from 'react'
import { formatNum, parseNum } from '../lib/format'

export default function Stepper({ value, onChange, step, min = 0, unit }: { value: number; onChange: (v: number) => void; step: number; min?: number; unit: string }) {
  const [text, setText] = useState(formatNum(value))
  useEffect(() => setText(formatNum(value)), [value])
  const set = (v: number) => onChange(Math.max(min, Math.round(v * 100) / 100))
  return (
    <div className="stepper">
      <button type="button" aria-label={`moins ${unit}`} onClick={() => set(value - step)}>−</button>
      <div className="mid">
        <input
          inputMode="decimal"
          value={text}
          onFocus={(e) => e.target.select()}
          onChange={(e) => setText(e.target.value)}
          onBlur={() => {
            const n = parseNum(text)
            if (n == null) setText(formatNum(value))
            else set(n)
          }}
        />
        <div className="u">{unit}</div>
      </div>
      <button type="button" aria-label={`plus ${unit}`} onClick={() => set(value + step)}>+</button>
    </div>
  )
}
