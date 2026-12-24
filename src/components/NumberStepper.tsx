/** Libellé à gauche, − valeur + à droite */
export function NumberStepper({ label, hint, value, unit, min, max, step = 1, onChange }: {
  label: string; hint?: string; value: number; unit?: string; min: number; max: number; step?: number; onChange: (n: number) => void
}) {
  return (
    <div className="num-step">
      <span className="grow">{label}{hint && <small>{hint}</small>}</span>
      <button type="button" aria-label={`${label} : moins`} disabled={value <= min} onClick={() => onChange(Math.max(min, value - step))}>−</button>
      <b className="num" aria-live="polite">{value}{unit && ` ${unit}`}</b>
      <button type="button" aria-label={`${label} : plus`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + step))}>+</button>
    </div>
  )
}
