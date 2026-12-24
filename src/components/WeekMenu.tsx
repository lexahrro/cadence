import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useEntriesBetween, usePlans, useRecipes, type PlanRow } from '../data/hooks'
import { saveHabits } from '../data/repo'
import { MEAL_LABEL, type Meal, type NutritionProfile } from '../data/types'
import { addDays, dayKey, formatShort, parseKey, startOfWeek, todayKey } from '../lib/dates'
import { sumMacros } from '../lib/food'
import { guard } from '../lib/guard'
import { formatKcal } from '../lib/nutrition'
import { byId, habits, planMacros } from '../lib/recipes'
import { IconBack, IconChev } from './Icons'
import Sheet from './Sheet'
import { NumberStepper } from './NumberStepper'

const SLOTS = ['breakfast', 'lunch', 'dinner'] as const
const SHORT: Partial<Record<Meal, string>> = { breakfast: 'Matin', lunch: 'Midi', dinner: 'Soir' }
const shortDay = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' })

/** Menu d'une semaine (lundi à dimanche) : on y place des recettes, jour par jour. */
export default function WeekMenu({ monday, onWeek, profile, kcal }: { monday: string; onWeek: (monday: string) => void; profile: NutritionProfile; kcal: number | null }) {
  const nav = useNavigate()
  const first = parseKey(monday)
  const days = Array.from({ length: 7 }, (_, i) => dayKey(addDays(first, i)))
  const plans = usePlans(days[0], days[6])
  const entries = useEntriesBetween(days[0], days[6])
  const recipes = useRecipes()
  const [editHabits, setEditHabits] = useState(false)
  const today = todayKey()
  const map = byId(recipes)
  const h = habits(profile)

  const row = (p: PlanRow) => {
    const r = map.get(p.recipeId)
    const m = planMacros(p, map)
    const info = p.eaten ? 'Mangé' : p.leftoverOf ? 'Restes' : [`${p.people} pers.`, r?.minutes && `${r.minutes} min`].filter(Boolean).join(' · ')
    return (
      <button key={p.id} className="food-row" onClick={() => nav(`/nutrition/recipes/${p.recipeId}?plan=${p.id}`)}>
        <span className="grow"><b className="ellipsis">{r?.name ?? p.name}</b><small>{r ? info : 'Recette supprimée'}</small></span>
        {m && <span className="num">{formatKcal(m.kcal)}</span>}
      </button>
    )
  }

  return (
    <>
      <div className="period-nav" style={{ marginBottom: 12 }}>
        <button aria-label="Semaine précédente" onClick={() => onWeek(dayKey(addDays(first, -7)))}><IconBack /></button>
        <div className="grow">
          <div className="t">{shortDay.format(first)} – {shortDay.format(addDays(first, 6))}</div>
          {monday === dayKey(startOfWeek(new Date())) && <div className="s">Cette semaine</div>}
        </div>
        <button aria-label="Semaine suivante" onClick={() => onWeek(dayKey(addDays(first, 7)))}><IconChev /></button>
      </div>
      <div className="set-group">
        <Link to="/nutrition/recipes" className="ex-item"><span className="grow">Recettes</span>{recipes && <span className="muted num">{recipes.length}</span>}<IconChev /></Link>
        <button className="ex-item" onClick={() => setEditHabits(true)}>
          <span className="grow">Habitudes</span><span className="muted num">{h.people} pers.{h.people > 1 && ` · ma part ${h.share} %`}</span><IconChev />
        </button>
      </div>

      {plans && entries && days.map((d) => {
        const list = plans.filter((p) => p.date === d)
        // Déjà mangé = dans le journal ; s'y ajoute ce qui est encore prévu
        const total = sumMacros(entries.filter((e) => e.date === d)).kcal + list.filter((p) => !p.eaten).reduce((n, p) => n + (planMacros(p, map)?.kcal ?? 0), 0)
        return (
          <section key={d} className="meal">
            <div className="row" style={{ minHeight: 40, paddingRight: 8 }}>
              <h3 className="grow">{formatShort(d)}{d === today && <span className="muted small"> · aujourd'hui</span>}</h3>
              <span className="muted small num">{total ? `${formatKcal(total)}${kcal ? ` / ${formatKcal(kcal)}` : ''} kcal` : d < today ? '—' : 'Rien de prévu'}</span>
            </div>
            {/* Jours passés : seulement ce qui était prévu */}
            {SLOTS.filter((meal) => d >= today || list.some((p) => p.meal === meal)).map((meal) => (
              <div key={meal} className="slot">
                <span className="muted small">{SHORT[meal]}</span>
                <div className="grow">{list.filter((p) => p.meal === meal).map(row)}
                  {!list.some((p) => p.meal === meal) && <button className="food-row" style={{ color: 'var(--accent)' }} onClick={() => nav(`/nutrition/recipes?date=${d}&meal=${meal}`)}>Ajouter</button>}
                </div>
                {d >= today && list.some((p) => p.meal === meal) && <button className="icon-btn" aria-label={`Ajouter : ${formatShort(d)}, ${MEAL_LABEL[meal].toLowerCase()}`} onClick={() => nav(`/nutrition/recipes?date=${d}&meal=${meal}`)}>+</button>}
              </div>
            ))}
          </section>
        )
      })}
      {editHabits && <HabitsSheet start={h} onClose={() => setEditHabits(false)} />}
    </>
  )
}

function HabitsSheet({ start, onClose }: { start: { people: number; share: number }; onClose: () => void }) {
  const [people, setPeople] = useState(start.people)
  const [share, setShare] = useState(start.people > 1 ? start.share : 50)
  const [busy, setBusy] = useState(false)
  return (
    <Sheet title="Habitudes" onClose={onClose}>
      <p className="muted small" style={{ marginTop: -8 }}>Proposées pour chaque déjeuner et dîner, et modifiables à chaque repas. Un petit-déjeuner est toujours prévu pour une personne.</p>
      <NumberStepper label="Personnes à table" value={people} min={1} max={12} onChange={setPeople} />
      {people > 1 && <NumberStepper label="Ma part du plat" hint="Seule ta part va dans le journal" unit="%" value={share} min={5} max={100} step={5} onChange={setShare} />}
      <button className="btn primary block" style={{ marginTop: 16 }} disabled={busy} onClick={async () => {
        setBusy(true)
        try { await guard(saveHabits(people, people > 1 ? share : 100), 'habitudes'); onClose() } finally { setBusy(false) }
      }}>Enregistrer</button>
    </Sheet>
  )
}
