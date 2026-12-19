import { useState, useSyncExternalStore } from 'react'
import Header from '../components/Header'
import Sheet from '../components/Sheet'
import { getSyncState, setWeeklyGoal, subscribeSync } from '../data/sync'
import { guard } from '../lib/guard'
import { useSessions } from '../data/hooks'
import { SPORT_LABEL, SPORTS, type Session } from '../data/types'
import { addDays, addMonths, dayKey, formatMonthShort, isoWeek, parseKey, startOfWeek, todayKey } from '../lib/dates'

type Mode = 'week' | 'month' | 'year' | 'custom'

interface Range { from: string; to: string }
interface Bucket extends Range { label: string }

const MODES: [Mode, string][] = [['week', 'Semaine'], ['month', 'Mois'], ['year', 'Année'], ['custom', 'Perso']]

const fmtDM = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' })
const fmtDMY = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })
const fmtMonthYear = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' })
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const dm = (k: string) => fmtDM.format(parseKey(k))
const dmy = (k: string) => fmtDMY.format(parseKey(k))

/** Nombre de jours de from à to inclus */
const daysBetween = (from: string, to: string) => Math.round((parseKey(to).getTime() - parseKey(from).getTime()) / 86400000) + 1

const clip = (b: Bucket, r: Range): Bucket => ({ ...b, from: b.from < r.from ? r.from : b.from, to: b.to > r.to ? r.to : b.to })

function weekRange(offset: number): Range {
  const s = addDays(startOfWeek(new Date()), 7 * offset)
  return { from: dayKey(s), to: dayKey(addDays(s, 6)) }
}
function monthRange(offset: number): Range {
  const m = addMonths(new Date(), offset)
  return { from: dayKey(m), to: dayKey(addDays(addMonths(m, 1), -1)) }
}
function yearRange(offset: number): Range {
  const y = new Date().getFullYear() + offset
  return { from: `${y}-01-01`, to: `${y}-12-31` }
}

/** Découpage du graphique pour une plage libre : jour ≤ 31 j, semaine ≤ ~4 mois, sinon mois */
function customBuckets(r: Range): { bs: Bucket[]; unit: string } {
  const n = daysBetween(r.from, r.to)
  const end = parseKey(r.to)
  const bs: Bucket[] = []
  if (n <= 31) {
    for (let d = parseKey(r.from); d <= end; d = addDays(d, 1)) bs.push({ label: String(d.getDate()), from: dayKey(d), to: dayKey(d) })
    return { bs, unit: 'Par jour' }
  }
  if (n <= 124) {
    for (let s = startOfWeek(parseKey(r.from)); s <= end; s = addDays(s, 7))
      bs.push(clip({ label: `S${isoWeek(s)}`, from: dayKey(s), to: dayKey(addDays(s, 6)) }, r))
    return { bs, unit: 'Par semaine' }
  }
  if (n > 3 * 366) {
    for (let y = Number(r.from.slice(0, 4)); y <= end.getFullYear(); y++)
      bs.push(clip({ label: String(y), from: `${y}-01-01`, to: `${y}-12-31` }, r))
    return { bs, unit: 'Par année' }
  }
  for (let m = addMonths(parseKey(r.from), 0); m <= end; m = addMonths(m, 1))
    bs.push(clip({ label: formatMonthShort(m), from: dayKey(m), to: dayKey(addDays(addMonths(m, 1), -1)) }, r))
  return { bs, unit: 'Par mois' }
}

/** Semaines d'affilée (lun.–dim., au moins `goal` séances) : série actuelle, record, 12 dernières semaines.
 *  La semaine en cours non atteinte ne casse pas la série. */
function streak(sessions: Session[], goal: number) {
  const count = new Map<string, number>()
  for (const s of sessions) {
    const k = dayKey(startOfWeek(parseKey(s.date)))
    count.set(k, (count.get(k) ?? 0) + 1)
  }
  const ok = (k: string) => (count.get(k) ?? 0) >= goal
  const cw = startOfWeek(new Date())
  let current = 0
  for (let w = ok(dayKey(cw)) ? cw : addDays(cw, -7); ok(dayKey(w)); w = addDays(w, -7)) current++
  let best = 0, run = 0, prev = ''
  for (const k of [...count.keys()].filter(ok).sort()) {
    run = prev && dayKey(addDays(parseKey(prev), 7)) === k ? run + 1 : 1
    best = Math.max(best, run)
    prev = k
  }
  const last = Array.from({ length: 12 }, (_, i) => {
    const w = addDays(cw, -7 * (11 - i))
    const n = count.get(dayKey(w)) ?? 0
    return { key: dayKey(w), label: `S${isoWeek(w)}`, n, fill: Math.min(1, n / goal) }
  })
  return { current, best, last }
}

const IconEdit = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
  </svg>
)

function GoalSheet({ value, onClose }: { value: number; onClose: () => void }) {
  const [n, setN] = useState(value)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const save = async () => {
    setBusy(true); setErr(null)
    try { await guard(setWeeklyGoal(n), 'objectif', 8000); onClose() }
    catch (e) { setErr((e as Error).message) }
    finally { setBusy(false) }
  }
  return (
    <Sheet title="Objectif de régularité" onClose={onClose}>
      <p className="muted small" style={{ marginTop: 0 }}>Une semaine compte quand tu atteins ce nombre de séances, tous sports confondus.</p>
      <div className="goal-stepper">
        <button type="button" aria-label="moins" disabled={n <= 1} onClick={() => setN(n - 1)}>−</button>
        <div className="grow"><div className="v num">{n}</div><div className="muted small">séance{n > 1 ? 's' : ''} par semaine</div></div>
        <button type="button" aria-label="plus" disabled={n >= 7} onClick={() => setN(n + 1)}>+</button>
      </div>
      <p className="muted small">Série et record sont recalculés avec ce nouvel objectif.</p>
      {err && <p className="small" style={{ color: 'var(--danger)' }}>{err}</p>}
      <button className="btn primary block" disabled={busy} onClick={save}>{busy ? 'Enregistrement…' : 'Enregistrer'}</button>
    </Sheet>
  )
}

const Chevron = ({ dir }: { dir: 'l' | 'r' }) => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={dir === 'l' ? 'm15 18-6-6 6-6' : 'm9 18 6-6-6-6'} />
  </svg>
)

export default function Stats() {
  const all = useSessions()
  const [mode, setMode] = useState<Mode>('week')
  const [offset, setOffset] = useState(0)
  const sync = useSyncExternalStore(subscribeSync, getSyncState)
  const goal = sync.weeklyGoal ?? 1
  const [editGoal, setEditGoal] = useState(false)
  const [custom, setCustom] = useState<Range>(() => ({ from: dayKey(addDays(new Date(), -29)), to: todayKey() }))
  const sessions = (all ?? []).filter((s) => s.status === 'done')
  const inRange = (s: Session, r: Range) => s.date >= r.from && s.date <= r.to

  const pick = (m: Mode) => { setMode(m); setOffset(0) }

  // Période affichée, période précédente, graphique
  let cur: Range, prev: Range, bs: Bucket[], label: string, sub = '', vsLabel: string, chartTitle: string
  if (mode === 'week') {
    cur = weekRange(offset); prev = weekRange(offset - 1)
    bs = Array.from({ length: 8 }, (_, i) => { const r = weekRange(offset - 7 + i); return { ...r, label: `S${isoWeek(parseKey(r.from))}` } })
    label = offset === 0 ? 'Cette semaine' : `Semaine ${isoWeek(parseKey(cur.from))}`
    sub = `${dm(cur.from)} – ${dm(cur.to)}`
    vsLabel = 'sem. précédente'
    chartTitle = offset === 0 ? '8 dernières semaines' : `8 semaines jusqu’à S${isoWeek(parseKey(cur.from))}`
  } else if (mode === 'month') {
    cur = monthRange(offset); prev = monthRange(offset - 1)
    bs = Array.from({ length: 6 }, (_, i) => { const r = monthRange(offset - 5 + i); return { ...r, label: formatMonthShort(parseKey(r.from)) } })
    label = offset === 0 ? 'Ce mois-ci' : cap(fmtMonthYear.format(parseKey(cur.from)))
    vsLabel = 'mois précédent'
    chartTitle = offset === 0 ? '6 derniers mois' : `6 mois jusqu’à ${formatMonthShort(parseKey(cur.from))}`
  } else if (mode === 'year') {
    cur = yearRange(offset); prev = yearRange(offset - 1)
    const y = Number(cur.from.slice(0, 4))
    bs = Array.from({ length: 12 }, (_, i) => {
      const m = new Date(y, i, 1)
      return { label: formatMonthShort(m), from: dayKey(m), to: dayKey(addDays(addMonths(m, 1), -1)) }
    })
    label = `En ${y}`
    sub = '1 janv. – 31 déc.'
    vsLabel = String(y - 1)
    chartTitle = 'Par mois'
  } else {
    const r = custom.from <= custom.to ? custom : { from: custom.to, to: custom.from }
    const n = daysBetween(r.from, r.to)
    cur = r
    prev = { from: dayKey(addDays(parseKey(r.from), -n)), to: dayKey(addDays(parseKey(r.from), -1)) }
    const cb = customBuckets(r)
    bs = cb.bs
    label = `Du ${dm(r.from)} au ${dm(r.to)} · ${n} jour${n > 1 ? 's' : ''}`
    if (r.from.slice(0, 4) !== r.to.slice(0, 4)) label = `Du ${dmy(r.from)} au ${dmy(r.to)} · ${n} j`
    vsLabel = `${n} j. avant`
    chartTitle = cb.unit
  }

  const curList = sessions.filter((s) => inRange(s, cur))
  const diff = curList.length - sessions.filter((s) => inRange(s, prev)).length
  const series = bs.map((b) => SPORTS.map((sp) => sessions.filter((s) => s.sport === sp && inRange(s, b)).length))
  const max = Math.max(1, ...series.map((c) => c.reduce((a, b) => a + b, 0)))
  const today = todayKey()
  const atEnd = mode !== 'custom' && cur.to >= today
  // Étiquettes : une sur n quand il y a beaucoup de barres
  const every = bs.length > 16 ? Math.ceil(bs.length / 8) : 1
  const st = streak(sessions, goal)
  const first = sessions.reduce<string | null>((a, s) => (a === null || s.date < a ? s.date : a), null)

  return (
    <>
      <Header title="Stats" />

      <div className="seg full">
        {MODES.map(([m, l]) => (
          <button key={m} className={mode === m ? 'on' : ''} onClick={() => pick(m)}>{l}</button>
        ))}
      </div>

      {mode !== 'custom' ? (
        <div className="period-nav">
          <button aria-label="Période précédente" onClick={() => setOffset(offset - 1)}><Chevron dir="l" /></button>
          <div className="grow">
            <div className="t">{mode === 'week' ? `Semaine ${isoWeek(parseKey(cur.from))}` : mode === 'month' ? cap(fmtMonthYear.format(parseKey(cur.from))) : cur.from.slice(0, 4)}</div>
            {sub && <div className="s">{sub}</div>}
          </div>
          <button aria-label="Période suivante" disabled={atEnd} onClick={() => setOffset(offset + 1)}><Chevron dir="r" /></button>
        </div>
      ) : (
        <>
          <div className="range-fields">
            <label className="field"><span>Du</span><input className="input" type="date" value={custom.from} max={custom.to} onChange={(e) => e.target.value && setCustom({ ...custom, from: e.target.value })} /></label>
            <label className="field"><span>Au</span><input className="input" type="date" value={custom.to} min={custom.from} onChange={(e) => e.target.value && setCustom({ ...custom, to: e.target.value })} /></label>
          </div>
          {first && (
            <button className="link-btn" onClick={() => setCustom({ from: first, to: today })}>Depuis le début</button>
          )}
        </>
      )}

      <div className="card" style={{ marginTop: 12 }}>
        <div className="muted small">{label}</div>
        <div className="row" style={{ alignItems: 'baseline', gap: 10, marginTop: 4 }}>
          <span className="num" style={{ fontSize: 40, fontWeight: 650, letterSpacing: '-0.03em' }}>{curList.length}</span>
          <span className="muted">séance{curList.length > 1 ? 's' : ''}</span>
          <span className="grow" />
          <span className="small num" style={{ color: diff > 0 ? 'var(--accent)' : 'var(--muted)' }}>
            {diff > 0 ? '+' : ''}{diff} vs {vsLabel}
          </span>
        </div>
      </div>

      <div className="kpis four" style={{ marginTop: 10 }}>
        {SPORTS.map((sp) => (
          <div className="kpi" key={sp}>
            <div className="v">{curList.filter((s) => s.sport === sp).length}</div>
            <div className="l"><span className={`dot ${sp}`} />{SPORT_LABEL[sp]}</div>
          </div>
        ))}
      </div>

      <h2 className="section">
        <button className="section-btn" onClick={() => setEditGoal(true)} aria-label="Modifier l’objectif de régularité">
          <span>Régularité{goal > 1 ? ` · ${goal} séances/sem.` : ''}</span><span className="grow" /><IconEdit />
        </button>
      </h2>
      <div className="card">
        <div className="row" style={{ alignItems: 'baseline', gap: 10 }}>
          <span className="num" style={{ fontSize: 40, fontWeight: 650, letterSpacing: '-0.03em', color: 'var(--accent)' }}>{st.current}</span>
          <span className="muted">semaine{st.current > 1 ? 's' : ''} d’affilée</span>
          <span className="grow" />
          <span className="small muted">Record <b className="num" style={{ color: 'var(--text)' }}>{st.best}</b></span>
        </div>
        <div className="streak-dots">
          {st.last.map((w, i) => (
            <span key={w.key} title={`${w.label} : ${w.n}/${goal}`} className={i === st.last.length - 1 ? 'now' : ''}>
              {w.fill > 0 && <i className={w.fill >= 1 ? 'on' : ''} style={{ width: `${w.fill * 100}%` }} />}
            </span>
          ))}
        </div>
        <div className="row between small muted" style={{ fontSize: 11, marginTop: 8 }}>
          <span>{st.last[0].label}</span><span>cette semaine{goal > 1 && <> <b className="num" style={{ color: 'var(--text)' }}>{Math.min(st.last[11].n, goal)}/{goal}</b></>}</span>
        </div>
      </div>

      <h2 className="section">{chartTitle}</h2>
      <div className="card">
        <div className={`bars${bs.length > 10 ? ' dense' : ''}`}>
          {bs.map((b, i) => {
            const total = series[i].reduce((a, c) => a + c, 0)
            const isCur = mode === 'year' ? b.from <= today && b.to >= today : mode !== 'custom' && b.from === cur.from
            return (
              <div className="bar-col" key={b.from}>
                <div className="tot">{bs.length <= 16 && total ? total : ''}</div>
                <div className="bar-stack">
                  {SPORTS.map((sp, j) =>
                    series[i][j] ? <div key={sp} style={{ height: `${(series[i][j] / max) * 100}%`, background: `var(--${sp})` }} /> : null,
                  )}
                </div>
                <div className="lbl" style={isCur ? { color: 'var(--text)' } : undefined}>{i % every === 0 ? b.label : '\u00a0'}</div>
              </div>
            )
          })}
        </div>
        <div className="legend">
          {SPORTS.map((sp) => <span key={sp}><span className={`dot ${sp}`} />{SPORT_LABEL[sp]}</span>)}
        </div>
      </div>
      {editGoal && <GoalSheet value={goal} onClose={() => setEditGoal(false)} />}
    </>
  )
}
