import { useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useConfirm } from '../components/Confirm'
import Header from '../components/Header'
import { IconChev } from '../components/Icons'
import Journal from '../components/Journal'
import Sheet from '../components/Sheet'
import WeekMenu from '../components/WeekMenu'
import WeightChart from '../components/WeightChart'
import { useNutrition, useWeights } from '../data/hooks'
import { answerReview, deleteWeight, saveCustomTargets, saveWeight } from '../data/repo'
import { GOAL_LABEL, type NutritionProfile, type WeighIn } from '../data/types'
import { addDays, dayKey, formatShort, parseKey, startOfWeek, todayKey } from '../lib/dates'
import { formatNum, parseNum } from '../lib/format'
import { guard } from '../lib/guard'
import { ACTIVITIES, average7, carbsOf, currentWeight, formatKcal, formatKg, formatSigned, kcalFloor, metabolism, review, signedRate, targets, warnings } from '../lib/nutrition'
import { Warnings } from './NutritionProfile'

const RANGES: [number, string][] = [[30, '1 mois'], [91, '3 mois'], [365, '1 an']]

export default function Nutrition() {
  const profile = useNutrition()
  const weights = useWeights()
  const [editTargets, setEditTargets] = useState(false)
  const [weighing, setWeighing] = useState<WeighIn | 'new' | null>(null)
  // Onglet et jour dans l'adresse : on les retrouve en revenant de l'ajout d'un aliment.
  const [params, setParams] = useSearchParams()
  if (profile === undefined || !weights) return <Header title="Nutrition" />

  if (!profile)
    return (
      <>
        <Header title="Nutrition" />
        <div className="card">
          <p style={{ marginTop: 0 }}>Cadence estime ta dépense quotidienne et en déduit tes calories et tes macros selon ton objectif.</p>
          <p className="muted small">C'est une estimation de départ : après 3 semaines de pesées, la cible est corrigée selon l'évolution réelle de ton poids.</p>
          <Link to="/nutrition/profile" className="btn primary block">Remplir mon profil</Link>
        </div>
      </>
    )

  const today = todayKey()
  const kg = currentWeight(weights)
  const tab = params.get('tab') === 'plan' ? 'plan' : params.get('tab') === 'menu' ? 'menu' : 'journal'
  const week = params.get('week') ?? ''
  const monday = dayKey(startOfWeek(/^\d{4}-\d{2}-\d{2}$/.test(week) ? parseKey(week) : new Date()))
  const day = params.get('date') ?? ''
  const date = /^\d{4}-\d{2}-\d{2}$/.test(day) && day <= today ? day : today
  const go = (p: Record<string, string>) => setParams(p, { replace: true })

  return (
    <>
      <Header title="Nutrition" />
      <div className="seg full" style={{ marginBottom: 12 }}>
        <button className={tab === 'journal' ? 'on' : ''} onClick={() => go({})}>Journal</button>
        <button className={tab === 'menu' ? 'on' : ''} onClick={() => go({ tab: 'menu' })}>Menu</button>
        <button className={tab === 'plan' ? 'on' : ''} onClick={() => go({ tab: 'plan' })}>Poids</button>
      </div>
      {tab === 'journal' ? (
        <>
          {review(profile, weights, today).state === 'propose' && (
            <button className="list-item" style={{ marginBottom: 12 }} onClick={() => go({ tab: 'plan' })}><span className="grow">Une correction de ta cible est proposée</span><IconChev /></button>
          )}
          <Journal date={date} onDate={(d) => go(d === today ? {} : { date: d })} targets={kg == null ? null : targets(profile, kg, today)} />
        </>
      ) : tab === 'menu' ? (
        <WeekMenu monday={monday} onWeek={(w) => go({ tab: 'menu', week: w })} profile={profile} kcal={kg == null ? null : targets(profile, kg, today).kcal} />
      ) : <>
      {kg == null ? (
        <>
          <div className="card">Ajoute une pesée pour calculer tes cibles.</div>
          <Weight weights={weights} today={today} onWeigh={setWeighing} />
        </>
      ) : (
        <Plan profile={profile} weights={weights} kg={kg} today={today} onEdit={() => setEditTargets(true)}>
          <Weight weights={weights} today={today} onWeigh={setWeighing} />
        </Plan>
      )}
      </>}

      {editTargets && kg != null && <TargetsSheet profile={profile} kg={kg} today={today} onClose={() => setEditTargets(false)} />}
      {weighing && <WeighSheet weights={weights} edit={weighing === 'new' ? null : weighing} today={today} onClose={() => setWeighing(null)} />}
    </>
  )
}

function Plan({ profile: p, weights, kg, today, onEdit, children }: { profile: NutritionProfile; weights: WeighIn[]; kg: number; today: string; onEdit: () => void; children: ReactNode }) {
  const t = targets(p, kg, today)
  const m = metabolism(p, kg, today)
  const rate = signedRate(p)
  const macros = [
    { l: 'Protéines', g: t.proteinG, k: 4 },
    { l: 'Glucides', g: t.carbsG, k: 4 },
    { l: 'Lipides', g: t.fatG, k: 9 },
  ]
  return (
    <>
      <div className="card">
        <div className="row between">
          <span className="muted small">Cible du jour{p.custom ? ' · modifiée' : ' · estimation'}</span>
          <button className="btn sm" onClick={onEdit}>Modifier</button>
        </div>
        <div className="row" style={{ alignItems: 'baseline', gap: 8 }}>
          <span className="num" style={{ fontSize: 40, fontWeight: 650, letterSpacing: '-0.03em' }}>{formatKcal(t.kcal)}</span>
          <span className="muted">kcal</span>
        </div>
        <div className="macros">
          {macros.map((x) => (
            <div key={x.l}>
              <div className="v num">{x.g} g</div>
              <div className="muted small">{x.l}</div>
              <div className="muted small num">{Math.round(((x.g * x.k) / t.kcal) * 100)} %</div>
            </div>
          ))}
        </div>
      </div>
      <Warnings list={p.custom ? [] : warnings(p, kg, today)} />
      <ReviewCard profile={p} weights={weights} today={today} />
      {children}

      <h2 className="section">Métabolisme et objectif</h2>
      <div className="card facts">
        <div><span>Métabolisme de base<small>{m.formula}</small></span><b className="num">{formatKcal(m.bmr)} kcal</b></div>
        <div>
          <span>Dépense quotidienne
            <small>Activité {ACTIVITIES.find((a) => a.factor === p.activity)?.label.toLowerCase()}{p.adjustKcal !== 0 && `, corrigée de ${formatSigned(p.adjustKcal, formatKcal)} kcal d'après tes pesées`}</small>
          </span>
          <b className="num">{formatKcal(m.tdee)} kcal</b>
        </div>
        <div>
          <span>{GOAL_LABEL[p.goal]}{rate !== 0 && <small>{formatSigned(rate, formatNum)} kg par semaine</small>}</span>
          <b className="num">{rate === 0 ? '0' : formatSigned(Math.round((rate * 1100) / 10) * 10, formatKcal)} kcal</b>
        </div>
      </div>
      <Link to="/nutrition/profile" className="list-item" style={{ marginTop: 10 }}>
        <span className="grow">Objectif et activité</span><IconChev />
      </Link>
      <Link to="/settings/profile" className="list-item">
        <span className="grow">Profil <span className="muted small">· taille, masse grasse…</span></span><IconChev />
      </Link>
    </>
  )
}

function ReviewCard({ profile, weights, today }: { profile: NutritionProfile; weights: WeighIn[]; today: string }) {
  const [busy, setBusy] = useState(false)
  const r = review(profile, weights, today)
  const answer = async (delta: number | null) => {
    setBusy(true)
    try { await guard(answerReview(delta), 'correction') } finally { setBusy(false) }
  }
  if (r.state === 'propose')
    return (
      <div className="card" style={{ marginTop: 10, boxShadow: 'inset 0 0 0 1.5px var(--nutrition)' }}>
        <strong>Correction proposée : {formatSigned(r.delta, formatKcal)} kcal par jour</strong>
        <p className="small" style={{ margin: '6px 0' }}>
          Ton poids évolue de <span className="num">{formatSigned(r.trend, (n) => n.toFixed(2).replace('.', ','))} kg</span> par semaine, pour <span className="num">{formatSigned(r.planned, formatNum)} kg</span> prévus. La cible passerait à <b className="num">{formatKcal(r.kcal)} kcal</b>.
        </p>
        <p className="muted small" style={{ marginTop: 0 }}>À accepter seulement si tu as à peu près suivi ta cible actuelle.</p>
        <div className="grid2">
          <button className="btn" disabled={busy} onClick={() => answer(null)}>Pas maintenant</button>
          <button className="btn primary" disabled={busy} onClick={() => answer(r.delta)}>Appliquer</button>
        </div>
      </div>
    )
  return (
    <p className="muted small" style={{ margin: '10px 4px 0' }}>
      {r.state === 'ok'
        ? 'Ton poids suit le rythme prévu : aucune correction nécessaire.'
        : `Vérification de la cible ${r.days ? `dans ${r.days} jour${r.days > 1 ? 's' : ''}` : 'dès que les pesées suffisent'}. ${r.missing ? `Encore ${r.missing} pesée${r.missing > 1 ? 's' : ''} nécessaire${r.missing > 1 ? 's' : ''}, à répartir sur la période.` : 'Continue à te peser régulièrement.'}`}
    </p>
  )
}

function Weight({ weights, today, onWeigh }: { weights: WeighIn[]; today: string; onWeigh: (w: WeighIn | 'new') => void }) {
  const [days, setDays] = useState(30)
  const [all, setAll] = useState(false)
  const last = weights[weights.length - 1]
  const avg = currentWeight(weights)
  // Évolution : moyenne actuelle comparée à la moyenne 4 semaines plus tôt
  const before = last && average7(weights, dayKey(addDays(parseKey(last.date), -28)))
  const recent = [...weights].reverse()
  return (
    <>
      <h2 className="section">Poids</h2>
      {last && avg != null && (
        <div className="card" style={{ marginBottom: 10 }}>
          <div className="row" style={{ alignItems: 'baseline', gap: 8, marginBottom: 12 }}>
            <span className="num" style={{ fontSize: 32, fontWeight: 650, letterSpacing: '-0.03em' }}>{formatKg(avg)}</span>
            <span className="muted">kg en moyenne sur 7 jours</span>
          </div>
          {before != null && <div className="muted small num" style={{ marginTop: -8, marginBottom: 12 }}>{formatSigned(Math.round((avg - before) * 10) / 10, formatKg)} kg en 4 semaines</div>}
          <div className="seg full" style={{ background: 'var(--bg)', marginBottom: 14 }}>
            {RANGES.map(([n, l]) => <button key={n} className={days === n ? 'on' : ''} onClick={() => setDays(n)}>{l}</button>)}
          </div>
          <WeightChart list={weights} days={days} today={today} />
        </div>
      )}
      <button className="btn primary block" onClick={() => onWeigh('new')}>Ajouter une pesée</button>
      {last && (
        <div className="set-group" style={{ marginTop: 14 }}>
          {recent.slice(0, all ? undefined : 5).map((w) => (
            <button key={w.id} className="ex-item" onClick={() => onWeigh(w)}>
              <span className="grow">{formatShort(w.date)}</span><span className="num">{formatKg(w.kg)} kg</span><IconChev />
            </button>
          ))}
        </div>
      )}
      {recent.length > 5 && <button className="link-btn" onClick={() => setAll(!all)}>{all ? 'Réduire' : `Voir les ${recent.length} pesées`}</button>}
    </>
  )
}

function WeighSheet({ weights, edit, today, onClose }: { weights: WeighIn[]; edit: WeighIn | null; today: string; onClose: () => void }) {
  const ask = useConfirm()
  const [date, setDate] = useState(edit?.date ?? today)
  const [text, setText] = useState(edit ? formatNum(edit.kg) : '')
  const [busy, setBusy] = useState(false)
  const kg = parseNum(text)
  const valid = !!date && date <= today && kg != null && kg >= 30 && kg <= 300
  const same = !edit && weights.find((w) => w.date === date)
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true)
    try { await guard(fn(), 'pesée'); onClose() } finally { setBusy(false) }
  }
  return (
    <Sheet title={edit ? `Pesée du ${formatShort(edit.date)}` : 'Nouvelle pesée'} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (valid) void run(() => saveWeight(date, kg)) }}>
        <div className={edit ? '' : 'grid2'}>
          <label className="field">
            <span>Poids (kg)</span>
            <input className="input num" inputMode="decimal" autoFocus placeholder={weights.length ? formatNum(weights[weights.length - 1].kg) : '75'} value={text} onChange={(e) => setText(e.target.value)} />
          </label>
          {!edit && (
            <label className="field">
              <span>Date</span>
              <input className="input" type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} />
            </label>
          )}
        </div>
        <p className="muted small">{same ? `Remplace la pesée de ce jour (${formatKg(same.kg)} kg).` : 'De préférence le matin à jeun, toujours dans les mêmes conditions.'}</p>
        <button className="btn primary block" disabled={!valid || busy}>Enregistrer</button>
      </form>
      {edit && (
        <button className="btn danger block" style={{ marginTop: 6 }} disabled={busy} onClick={async () => {
          if (await ask('Supprimer cette pesée ?', 'Supprimer')) await run(() => deleteWeight(edit.id))
        }}>Supprimer</button>
      )}
    </Sheet>
  )
}

function TargetsSheet({ profile: p, kg, today, onClose }: { profile: NutritionProfile; kg: number; today: string; onClose: () => void }) {
  const cur = targets(p, kg, today)
  const [kcal, setKcal] = useState(String(cur.kcal))
  const [prot, setProt] = useState(String(cur.proteinG))
  const [fat, setFat] = useState(String(cur.fatG))
  const [busy, setBusy] = useState(false)
  const int = (s: string) => { const n = parseNum(s); return n == null || n < 0 ? null : Math.round(n) }
  const k = int(kcal), pr = int(prot), f = int(fat)
  const v = k != null && pr != null && f != null ? { kcal: k, proteinG: pr, fatG: f } : null
  const carbs = v && carbsOf(v)
  const valid = v && carbs! >= 0 && v.kcal >= 800 && v.kcal <= 8000
  const save = async (custom: NutritionProfile['custom'], newKcal: number) => {
    setBusy(true)
    try { await guard(saveCustomTargets(custom, newKcal !== cur.kcal), 'cibles'); onClose() } finally { setBusy(false) }
  }
  const field = (label: string, value: string, set: (s: string) => void) => (
    <label className="field">
      <span>{label}</span>
      <input className="input num" inputMode="numeric" value={value} onChange={(e) => set(e.target.value)} />
    </label>
  )
  return (
    <Sheet title="Modifier les cibles" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (valid) void save(v, v.kcal) }}>
        {field('Calories (kcal)', kcal, setKcal)}
        <div className="grid2" style={{ marginTop: 14 }}>
          {field('Protéines (g)', prot, setProt)}
          {field('Lipides (g)', fat, setFat)}
        </div>
        <div className="computed">
          <span className="muted">Glucides (le reste)</span>
          <strong className="num">{carbs == null ? '—' : `${carbs} g`}</strong>
        </div>
        {carbs != null && carbs < 0 && <p className="notice small">Protéines et lipides dépassent déjà les calories.</p>}
        {v && carbs! >= 0 && v.kcal < kcalFloor(p.sex) && <p className="notice small">Sous {formatKcal(kcalFloor(p.sex))} kcal par jour, un suivi médical est recommandé.</p>}
        <button className="btn primary block" style={{ marginTop: 16 }} disabled={!valid || busy}>Enregistrer</button>
      </form>
      {p.custom && (
        <button className="btn ghost block" style={{ marginTop: 6 }} disabled={busy} onClick={() => save(null, cur.auto.kcal)}>
          Revenir au calcul ({formatKcal(cur.auto.kcal)} kcal)
        </button>
      )}
    </Sheet>
  )
}
