import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Header from '../components/Header'
import Stepper from '../components/Stepper'
import { useNutrition, useWeights } from '../data/hooks'
import { saveProfile, saveWeight, type ProfileInput } from '../data/repo'
import { GOAL_LABEL, NUTRITION_ID, type Goal, type NutritionProfile as Profile, type WeighIn } from '../data/types'
import { todayKey } from '../lib/dates'
import { formatNum, parseNum } from '../lib/format'
import { guard } from '../lib/guard'
import { ACTIVITIES, ageAt, currentWeight, formatKcal, targets, warnings } from '../lib/nutrition'

const DEFAULT_RATE: Record<Goal, number> = { lose: 0.5, maintain: 0, gain: 0.25 }

/**
 * Deux écrans pour un seul enregistrement : « body » (Réglages → Profil : ce qui décrit la personne) et
 * « plan » (Nutrition → Objectif et activité). Au premier remplissage, tout est demandé d'un coup.
 */
type Part = 'body' | 'plan'
const TITLE: Record<Part, string> = { body: 'Profil', plan: 'Objectif et activité' }

export default function NutritionProfile({ part }: { part: Part }) {
  const profile = useNutrition()
  const weights = useWeights()
  if (profile === undefined || !weights) return <Header title={TITLE[part]} back />
  return <ProfileForm profile={profile} weights={weights} part={part} />
}

function ProfileForm({ profile, weights, part }: { profile: Profile | null; weights: WeighIn[]; part: Part }) {
  // Figé à l'ouverture : l'écran ne doit pas changer de forme au moment de l'enregistrement.
  const [first] = useState(!profile)
  const showBody = first || part === 'body'
  const showPlan = first || part === 'plan'
  const nav = useNavigate()
  const today = todayKey()
  const [birthDate, setBirthDate] = useState(profile?.birthDate ?? '')
  const [sex, setSex] = useState<'m' | 'f' | null>(profile?.sex ?? null)
  const [height, setHeight] = useState(profile ? formatNum(profile.heightCm) : '')
  const [weight, setWeight] = useState('')
  const [fat, setFat] = useState(profile?.bodyFatPct != null ? formatNum(profile.bodyFatPct) : '')
  const [activity, setActivity] = useState<number | null>(profile?.activity ?? null)
  const [goal, setGoal] = useState<Goal | null>(profile?.goal ?? null)
  const [rate, setRate] = useState(profile?.rateKg ?? 0)
  const [busy, setBusy] = useState(false)

  // Le poids n'est demandé qu'en l'absence de pesée ; ensuite il se met à jour depuis l'écran Nutrition.
  const known = currentWeight(weights)
  const kg = known ?? parseNum(weight)
  const heightCm = parseNum(height)
  const bodyFatPct = fat.trim() ? parseNum(fat) : null
  const age = birthDate ? ageAt(birthDate, today) : null

  const errors = {
    birth: age != null && (age < 13 || age > 110) ? 'Date à vérifier' : '',
    height: height && (heightCm == null || heightCm < 120 || heightCm > 230) ? 'Entre 120 et 230 cm' : '',
    weight: known == null && weight && (kg == null || kg < 30 || kg > 300) ? 'Entre 30 et 300 kg' : '',
    fat: fat.trim() && (bodyFatPct == null || bodyFatPct < 3 || bodyFatPct > 60) ? 'Entre 3 et 60 %' : '',
  }
  const input: ProfileInput | null =
    age != null && sex && heightCm != null && (kg != null || !first) && activity != null && goal && !Object.values(errors).some(Boolean)
      ? { birthDate, sex, heightCm, bodyFatPct, activity, goal, rateKg: rate }
      : null
  // Aperçu avec les mêmes calculs que l'écran principal (sans cibles manuelles)
  const preview = input && ({
    ...input, id: NUTRITION_ID, createdAt: 0, updatedAt: 0, deletedAt: null, custom: null, since: today, reviewOn: today,
    adjustKcal: profile && (['birthDate', 'sex', 'heightCm', 'bodyFatPct', 'activity'] as const).every((k) => profile[k] === input[k]) ? profile.adjustKcal : 0,
  } satisfies Profile)

  const pickGoal = (g: Goal) => {
    if (g === goal) return
    setGoal(g)
    setRate(profile?.goal === g ? profile.rateKg : DEFAULT_RATE[g])
  }
  const save = async () => {
    if (!input) return
    setBusy(true)
    try {
      if (known == null && kg != null) await guard(saveWeight(today, kg), 'pesée')
      await guard(saveProfile(input), 'profil')
      if (!first) nav(-1)
      else nav('/nutrition', { replace: true })
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Header title={first ? 'Profil et objectif' : TITLE[part]} back />
      <form onSubmit={(e) => { e.preventDefault(); void save() }}>
        {showBody && <>
        <div className="grid2">
          <label className="field">
            <span>Date de naissance</span>
            <input className="input" type="date" value={birthDate} max={today} onChange={(e) => setBirthDate(e.target.value)} />
            {errors.birth && <small className="err">{errors.birth}</small>}
          </label>
          <label className="field">
            <span>Taille (cm)</span>
            <input className="input num" inputMode="decimal" placeholder="178" value={height} onChange={(e) => setHeight(e.target.value)} />
            {errors.height && <small className="err">{errors.height}</small>}
          </label>
        </div>

        <div className="field-label">Sexe (utilisé par les formules)</div>
        <div className="grid2" role="group" aria-label="Sexe">
          {(['m', 'f'] as const).map((s) => (
            <button key={s} type="button" aria-pressed={sex === s} className={`cat-pill${sex === s ? ' on' : ''}`} onClick={() => setSex(s)}>{s === 'm' ? 'Homme' : 'Femme'}</button>
          ))}
        </div>

        <div className="grid2" style={{ marginTop: 16 }}>
          {known == null && (
            <label className="field">
              <span>Poids actuel (kg)</span>
              <input className="input num" inputMode="decimal" placeholder="75" value={weight} onChange={(e) => setWeight(e.target.value)} />
              {errors.weight && <small className="err">{errors.weight}</small>}
            </label>
          )}
          <label className="field">
            <span>Masse grasse (%, facultatif)</span>
            <input className="input num" inputMode="decimal" placeholder="15" value={fat} onChange={(e) => setFat(e.target.value)} />
            {errors.fat && <small className="err">{errors.fat}</small>}
          </label>
        </div>

        </>}

        {showPlan && <>
        <h2 className="section" style={first ? undefined : { marginTop: 0 }}>Activité moyenne, séances comprises</h2>
        {ACTIVITIES.map((a) => (
          <button key={a.factor} type="button" aria-pressed={activity === a.factor} className={`pick${activity === a.factor ? ' on' : ''}`} onClick={() => setActivity(a.factor)}>
            <strong>{a.label}</strong>
            <div className="muted small">{a.sub}</div>
          </button>
        ))}
        <p className="muted small">C'est la plus grosse source d'erreur. En cas de doute, choisis le niveau du dessous.</p>

        <h2 className="section">Objectif</h2>
        <div className="cat-grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }} role="group" aria-label="Objectif">
          {(['lose', 'maintain', 'gain'] as const).map((g) => (
            <button key={g} type="button" aria-pressed={goal === g} className={`cat-pill${goal === g ? ' on' : ''}`} onClick={() => pickGoal(g)}>{GOAL_LABEL[g]}</button>
          ))}
        </div>
        {goal && goal !== 'maintain' && (
          <div style={{ marginTop: 10 }}>
            <Stepper value={rate} onChange={(v) => setRate(Math.min(1.5, v))} step={0.05} min={0.05} unit="kg par semaine" />
          </div>
        )}

        </>}

        {preview && kg != null && (
          <>
            <div className="computed">
              <span className="muted">Cible estimée</span>
              <strong className="num">{formatKcal(targets(preview, kg, today).kcal)} kcal</strong>
            </div>
            <Warnings list={warnings(preview, kg, today)} />
          </>
        )}
        {profile?.custom && <p className="muted small">Un changement ici remplace les cibles que tu as modifiées.</p>}
        {!!profile?.adjustKcal && <p className="muted small">{showBody ? 'Un changement ici' : "Changer l'activité"} efface la correction issue de tes pesées ; elle sera recalculée après 3 semaines.</p>}
        <button className="btn primary block" style={{ marginTop: 20 }} disabled={!input || busy}>Enregistrer</button>
      </form>
    </>
  )
}

export const Warnings = ({ list }: { list: string[] }) => (
  <>{list.map((w) => <p key={w} className="notice small">{w}</p>)}</>
)
