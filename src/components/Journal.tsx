import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useEntries } from '../data/hooks'
import { deleteEntry, saveMeal, updateEntry } from '../data/repo'
import { MEAL_LABEL, MEALS, type FoodEntry, type Meal } from '../data/types'
import { addDays, dayKey, parseKey, relativeDay, todayKey } from '../lib/dates'
import { formatQty, macrosOf, sumMacros } from '../lib/food'
import { guard } from '../lib/guard'
import { formatKcal } from '../lib/nutrition'
import { MacroLine, QtySheet } from './FoodSheets'
import { IconBack, IconChev } from './Icons'
import Sheet from './Sheet'
import Suggestions from './Suggestions'

export interface DayTargets { kcal: number; proteinG: number; carbsG: number; fatG: number }

/** Journal d'un jour : ce qui reste, puis les quatre repas. */
export default function Journal({ date, onDate, targets: t }: { date: string; onDate: (d: string) => void; targets: DayTargets | null }) {
  const nav = useNavigate()
  const entries = useEntries(date)
  const [edit, setEdit] = useState<FoodEntry | null>(null)
  const [saving, setSaving] = useState<Meal | null>(null)
  const today = todayKey()
  const move = (n: number) => onDate(dayKey(addDays(parseKey(date), n)))
  const total = sumMacros(entries ?? [])
  const left = t ? Math.round(t.kcal - total.kcal) : 0

  return (
    <>
      <div className="period-nav" style={{ marginBottom: 12 }}>
        <button aria-label="Jour précédent" onClick={() => move(-1)}><IconBack /></button>
        <div className="grow t">{relativeDay(date)}</div>
        <button aria-label="Jour suivant" disabled={date >= today} onClick={() => move(1)}><IconChev /></button>
      </div>

      <div className="card">
        {t ? (
          <>
            <div className="row" style={{ alignItems: 'baseline', gap: 8 }}>
              <span className="num" style={{ fontSize: 40, fontWeight: 650, letterSpacing: '-0.03em' }}>{formatKcal(Math.abs(left))}</span>
              <span className="muted">{left >= 0 ? 'kcal restantes' : 'kcal au-dessus'}</span>
            </div>
            <div className="muted small num">{formatKcal(total.kcal)} sur {formatKcal(t.kcal)} kcal</div>
            <Bar value={total.kcal} max={t.kcal} />
            <div className="macros">
              {([['Protéines', total.p, t.proteinG], ['Glucides', total.c, t.carbsG], ['Lipides', total.f, t.fatG]] as const).map(([l, v, max]) => {
                const r = max - Math.round(v)
                return (
                  <div key={l}>
                    <div className="v num">{Math.abs(r)} g</div>
                    <div className="muted small">{l}</div>
                    <div className="muted num" style={{ fontSize: 12 }}>{r < 0 ? 'au-dessus' : l === 'Protéines' ? 'restantes' : 'restants'}<br />{Math.round(v)} / {max} g</div>
                    <Bar value={v} max={max} />
                  </div>
                )
              })}
            </div>
          </>
        ) : (
          <div className="row" style={{ alignItems: 'baseline', gap: 8 }}>
            <span className="num" style={{ fontSize: 40, fontWeight: 650, letterSpacing: '-0.03em' }}>{formatKcal(total.kcal)}</span>
            <span className="muted small">kcal · <MacroLine m={total} /></span>
          </div>
        )}
      </div>

      {t && entries && date === today && <Suggestions date={date} target={{ kcal: t.kcal, p: t.proteinG, c: t.carbsG, f: t.fatG }} eaten={total} />}

      {MEALS.map((meal) => {
        const list = (entries ?? []).filter((e) => e.meal === meal)
        return (
          <section key={meal} className="meal">
            <div className="row">
              <h3 className="grow">{MEAL_LABEL[meal]}</h3>
              {list.length > 0 && <span className="muted small num">{formatKcal(sumMacros(list).kcal)} kcal</span>}
              <button className="icon-btn" aria-label={`Ajouter à : ${MEAL_LABEL[meal]}`} onClick={() => nav(`/nutrition/add?date=${date}&meal=${meal}`)}>+</button>
            </div>
            {list.map((e) => (
              <button key={e.id} className="food-row" onClick={() => setEdit(e)}>
                <span className="grow"><b className="ellipsis">{e.name}</b><small className="ellipsis">{formatQty(e)}{e.brand && ` · ${e.brand}`}</small></span>
                <span className="num">{formatKcal(macrosOf(e).kcal)}</span>
              </button>
            ))}
            {list.length > 1 && <button className="link-btn small" onClick={() => setSaving(meal)}>Enregistrer comme repas</button>}
          </section>
        )
      })}

      {edit && (
        <QtySheet food={edit} qty={edit.qty} submitLabel="Enregistrer" onClose={() => setEdit(null)}
          onSubmit={async (qty) => { await guard(updateEntry(edit.id, { qty }), 'journal'); setEdit(null) }}>
          <div className="field-label">Déplacer vers</div>
          <div className="filter-chips">
            {MEALS.map((m) => (
              <button key={m} className={`cat-pill${edit.meal === m ? ' on' : ''}`} onClick={async () => { await guard(updateEntry(edit.id, { meal: m }), 'journal'); setEdit(null) }}>{MEAL_LABEL[m]}</button>
            ))}
          </div>
          <button className="btn danger block" onClick={async () => { await guard(deleteEntry(edit.id), 'journal'); setEdit(null) }}>Retirer du journal</button>
        </QtySheet>
      )}
      {saving && <SaveMealSheet items={(entries ?? []).filter((e) => e.meal === saving)} onClose={() => setSaving(null)} />}
    </>
  )
}

const Bar = ({ value, max }: { value: number; max: number }) => (
  <div className="meter"><i style={{ width: `${max > 0 ? Math.min(100, (value / max) * 100) : 0}%` }} /></div>
)

function SaveMealSheet({ items, onClose }: { items: FoodEntry[]; onClose: () => void }) {
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <Sheet title="Enregistrer comme repas" onClose={onClose}>
      <form onSubmit={async (e) => {
        e.preventDefault()
        if (!name.trim()) return
        setBusy(true)
        try { await guard(saveMeal(name, items), 'repas'); onClose() } finally { setBusy(false) }
      }}>
        <p className="muted small" style={{ marginTop: 0 }}>{items.length} aliments, {formatKcal(sumMacros(items).kcal)} kcal. Tu pourras les rajouter d'un coup.</p>
        <label className="field"><span>Nom</span><input className="input" autoFocus placeholder="Petit-déj habituel" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <button className="btn primary block" style={{ marginTop: 14 }} disabled={!name.trim() || busy}>Enregistrer</button>
      </form>
    </Sheet>
  )
}
