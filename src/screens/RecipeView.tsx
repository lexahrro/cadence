import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import Header from '../components/Header'
import { NumberStepper } from '../components/NumberStepper'
import { useNutrition, usePlan, useRecipes, type RecipeRow } from '../data/hooks'
import { deletePlan, savePlan } from '../data/repo'
import { isAdmin } from '../data/sync'
import { MEAL_LABEL, MEALS, type Meal, type NutritionProfile, type PlannedMeal } from '../data/types'
import { dayKey, formatShort, startOfWeek, parseKey, todayKey } from '../lib/dates'
import { formatNum } from '../lib/format'
import { guard } from '../lib/guard'
import { formatKcal } from '../lib/nutrition'
import { habits, partOf, toCheck } from '../lib/recipes'

/** Fiche d'une recette ; sert aussi à la placer dans le menu (date + meal) ou à modifier un repas prévu (plan). */
export default function RecipeView() {
  const { id = '' } = useParams()
  const [params] = useSearchParams()
  const recipes = useRecipes()
  const profile = useNutrition()
  const planId = params.get('plan')
  const plan = usePlan(planId)
  if (!recipes || profile === undefined || plan === undefined) return <Header title="Recette" back />
  const r = recipes.find((x) => x.id === id)
  if (!r)
    return (
      <>
        <Header title={plan?.name ?? 'Recette'} back />
        <div className="empty">Cette recette n'existe plus.</div>
        {plan && <RemovePlan id={plan.id} />}
      </>
    )
  // key : les réglages repartent des bonnes valeurs si la fiche change sans quitter l'écran
  return <View key={`${id}|${planId}`} r={r} profile={profile} plan={plan} date={params.get('date')} meal={MEALS.find((m) => m === params.get('meal')) ?? null} />
}

function View({ r, profile, plan, date: date0, meal: meal0 }: { r: RecipeRow; profile: NutritionProfile | null; plan: (PlannedMeal & { eaten: boolean; extra: boolean }) | null; date: string | null; meal: Meal | null }) {
  const nav = useNavigate()
  const usual = habits(profile, plan?.meal ?? meal0 ?? (r.type === 'breakfast' ? 'breakfast' : 'dinner'))
  const [people, setPeople] = useState(plan?.people ?? usual.people)
  const [share, setShare] = useState(plan?.share ?? usual.share)
  const [date, setDate] = useState(plan?.date ?? (/^\d{4}-\d{2}-\d{2}$/.test(date0 ?? '') ? date0! : todayKey()))
  const [meal, setMeal] = useState<Meal>(plan?.meal ?? meal0 ?? (r.type === 'breakfast' ? 'breakfast' : 'dinner'))
  const [extra, setExtra] = useState(plan?.extra ?? false)
  const [busy, setBusy] = useState(false)

  /** Jour et repas déjà choisis dans le menu */
  const chosen = !plan && !!date0 && !!meal0
  const m = partOf(r, { people, share })
  const canExtra = !plan?.leftoverOf && (meal === 'lunch' || meal === 'dinner')
  const cooked = people + (canExtra && extra ? 1 : 0)
  const k = cooked / r.servings
  const canEdit = !r.shared || isAdmin()
  const checks = canEdit ? toCheck(r) : 0

  // Seul à table : toute la part. Retour à plusieurs : la part habituelle.
  const changePeople = (n: number) => {
    if (n === 1) setShare(100)
    else if (people === 1) setShare(usual.people > 1 ? usual.share : habits(profile, 'dinner').people > 1 ? habits(profile, 'dinner').share : Math.round(100 / n / 5) * 5)
    setPeople(n)
  }
  const save = async () => {
    setBusy(true)
    try {
      await guard(savePlan(plan?.id ?? null, { date, meal, recipeId: r.id, name: r.name, people, share }, canExtra && extra), 'menu')
      if (plan) nav(-1)
      else nav(`/nutrition?tab=menu&week=${dayKey(startOfWeek(parseKey(date)))}`, { replace: true })
    } finally { setBusy(false) }
  }

  return (
    <>
      <Header title={r.name} back sub={[r.minutes && `${r.minutes} min`, plan?.leftoverOf && 'Restes', !r.shared && 'Recette personnelle'].filter(Boolean).join(' · ') || undefined}
        right={<button className="btn sm" onClick={() => nav(`/nutrition/recipes/${r.id}/edit`)}>{canEdit ? 'Modifier' : 'Ma version'}</button>} />
      {checks > 0 && <button className="notice small" style={{ display: 'block', width: '100%', border: 0, textAlign: 'left', margin: '0 0 10px' }} onClick={() => nav(`/nutrition/recipes/${r.id}/edit`)}>{checks} quantité{checks > 1 ? 's' : ''} estimée{checks > 1 ? 's' : ''} à l'import : à vérifier.</button>}

      <div className="card">
        <span className="muted small">Ta part</span>
        <div className="row" style={{ alignItems: 'baseline', gap: 8 }}>
          <span className="num" style={{ fontSize: 40, fontWeight: 650, letterSpacing: '-0.03em' }}>{formatKcal(m.kcal)}</span><span className="muted">kcal</span>
        </div>
        <div className="macros">
          {([['Protéines', m.p], ['Glucides', m.c], ['Lipides', m.f]] as const).map(([l, v]) => <div key={l}><div className="v num">{Math.round(v)} g</div><div className="muted small">{l}</div></div>)}
        </div>
      </div>
      <div className="card">
        <NumberStepper label="Personnes à table" value={people} min={1} max={12} onChange={changePeople} />
        {people > 1 && <NumberStepper label="Ma part du plat" hint="Comptée dans ton journal" unit="%" value={share} min={5} max={100} step={5} onChange={setShare} />}
        {canExtra && (
          <button type="button" role="switch" aria-checked={extra} className="num-step" onClick={() => setExtra(!extra)}>
            <span className="grow">Une part en plus pour le lendemain midi<small>Ajoutée au menu comme restes</small></span><i className={`switch${extra ? ' on' : ''}`} />
          </button>
        )}
      </div>
      <div className="card">
        {!chosen && <><label className="field"><span>Jour</span><input className="input" type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} /></label>
        <div className="filter-chips" style={{ margin: '12px 0 0', padding: 0 }}>
          {MEALS.map((x) => <button key={x} className={`cat-pill${meal === x ? ' on' : ''}`} aria-pressed={meal === x} onClick={() => setMeal(x)}>{MEAL_LABEL[x]}</button>)}
        </div></>}
        <button className="btn primary block" style={{ marginTop: chosen ? 0 : 14 }} disabled={busy} onClick={save}>{plan ? 'Enregistrer' : `Ajouter : ${formatShort(date).toLowerCase()}, ${MEAL_LABEL[meal].toLowerCase()}`}</button>
        {plan?.eaten && <p className="muted small" style={{ margin: '10px 0 0' }}>Déjà mangé : pour corriger ta part, modifie la quantité dans le journal.</p>}
        {plan && <RemovePlan id={plan.id} />}
      </div>

      <h2 className="section">Ingrédients pour {cooked}</h2>
      <div className="set-group">
        {r.items.map((i, n) => (
          <div key={n} className="food-row">
            <span className="grow">{Math.abs(k - 1) < 0.01 ? <b>{i.label}</b> : <><b>{i.name}</b><small>{i.label} pour {formatNum(r.servings)}</small></>}</span>
            <span className="num muted">{formatNum(Math.round(i.qty * k * (i.qty * k < 10 ? 10 : 1)) / (i.qty * k < 10 ? 10 : 1))} {i.unit}</span>
          </div>
        ))}
      </div>
      {(r.steps.length > 0 || r.note) && <h2 className="section">Préparation</h2>}
      {r.steps.length > 0 && <ol className="card steps">{r.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>}
      {r.note && <p className="muted small" style={{ margin: '10px 4px 0' }}>{r.note}</p>}
    </>
  )
}

function RemovePlan({ id }: { id: string }) {
  const nav = useNavigate()
  return <button className="btn danger block" style={{ marginTop: 6 }} onClick={async () => { await guard(deletePlan(id), 'menu'); nav(-1) }}>Retirer du menu</button>
}
