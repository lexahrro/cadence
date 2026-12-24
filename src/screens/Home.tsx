import { useEffect, useState, useSyncExternalStore } from 'react'
import { getSyncState, isBjOwner, subscribeSync } from '../data/sync'
import { Link, useNavigate } from 'react-router-dom'
import { IconGear, IconLogo, IconSport } from '../components/Icons'
import SessionItem from '../components/SessionItem'
import Sheet from '../components/Sheet'
import StreakDots from '../components/StreakDots'
import { sessionTitle, useActiveWorkout, useExercises, useSessions, useSetCounts, useTemplates } from '../data/hooks'
import { startWorkout } from '../data/repo'
import { describeBlocks, SPORT_LABEL, SPORTS, type Sport, type Template } from '../data/types'
import { addDays, dayKey, sinceDay, startOfWeek } from '../lib/dates'
import { guard } from '../lib/guard'
import { streak } from '../lib/streak'
import { importSki, importTennisExtra, importWellpass } from '../lib/ballejaune'


export default function Home() {
  const nav = useNavigate()
  const sessions = useSessions()
  const templates = useTemplates()
  const active = useActiveWorkout()
  const counts = useSetCounts()
  const [picking, setPicking] = useState(false)
  const [importMsg, setImportMsg] = useState('')

  // Import automatique des passages en salle Wellpass via le relais (silencieux en cas d'erreur).
  useEffect(() => {
    importWellpass()
      .then((n) => n > 0 && setImportMsg(`${n} séance${n > 1 ? 's' : ''} de muscu importée${n > 1 ? 's' : ''} depuis Wellpass.`))
      .catch(() => {})
    // Séances de tennis d'autres clubs (secret TENNIS_CSV du relais).
    importTennisExtra()
      .then((n) => n > 0 && setImportMsg(`${n} séance${n > 1 ? 's' : ''} de tennis importée${n > 1 ? 's' : ''}.`))
      .catch(() => {})
    // Journées de ski exportées de Slopes (secret SKI_CSV du relais).
    importSki()
      .then((n) => n > 0 && setImportMsg(`${n} journée${n > 1 ? 's' : ''} de ski importée${n > 1 ? 's' : ''} depuis Slopes.`))
      .catch(() => {})
  }, [])
  const exercises = useExercises()
  const names = new Map((exercises ?? []).map((e) => [e.id, e.name]))

  const weekStart = dayKey(startOfWeek(new Date()))
  const weekEnd = dayKey(addDays(startOfWeek(new Date()), 6))
  const week = (sessions ?? []).filter((s) => s.date >= weekStart && s.date <= weekEnd && s.status === 'done')

  const start = async (t?: Template) => {
    await guard(startWorkout(t), 'démarrer')
    nav('/workout')
  }

  const sync = useSyncExternalStore(subscribeSync, getSyncState)
  const firstName = sync.firstName || (isBjOwner() ? 'Alexandre' : '')
  const bj = isBjOwner()
  const goal = sync.weeklyGoal ?? 1
  const st = streak((sessions ?? []).filter((s) => s.status === 'done'), goal)

  const lastLabel = (sp: Sport) => {
    const last = (sessions ?? []).find((s) => s.sport === sp && s.status === 'done')
    return last ? sinceDay(last.date) : 'Aucune séance'
  }
  const open = (sp: Sport) => {
    if (sp === 'workout') {
      if (active) nav('/workout')
      else if (templates?.length) setPicking(true)
      else void start()
    } else if (sp === 'tennis' && bj) nav('/tennis')
    else nav(`/log/${sp}`)
  }

  return (
    <>
      <div className="topbar">
        <div className="brand"><IconLogo />Cadence</div>
        <Link to="/settings" className="icon-btn" aria-label="Réglages"><IconGear /></Link>
      </div>

      <div className="welcome">
        <h1>Bienvenue{firstName ? ` ${firstName}` : ''}</h1>
        <p>On fait quoi aujourd'hui ?</p>
      </div>

      {importMsg && <div className="card small" style={{ color: 'var(--workout)', marginBottom: 10 }}>{importMsg}</div>}

      {active && (
        <Link to="/workout" className="live-banner">
          <span className="pulse" />
          <span className="grow">Séance en cours</span>
          <span>Reprendre</span>
        </Link>
      )}

      <div className="sports">
        {SPORTS.map((sp) => (
          <button key={sp} className="sport-tile" style={{ ['--c' as string]: `var(--${sp})` }} onClick={() => open(sp)}>
            <span className="ic"><IconSport sport={sp} /></span>
            <span>
              <strong>{SPORT_LABEL[sp]}</strong>
              <small>{lastLabel(sp)}</small>
            </span>
          </button>
        ))}
      </div>

      <h2 className="section">Cette semaine</h2>
      <div className="kpis four">
        {SPORTS.map((sp) => (
          <div className="kpi" key={sp}>
            <div className="v">{week.filter((s) => s.sport === sp).length}</div>
            <div className="l"><span className={`dot ${sp}`} />{SPORT_LABEL[sp]}</div>
          </div>
        ))}
      </div>

      <h2 className="section">Régularité</h2>
      <Link to="/stats" className="card streak-card">
        <div className="row" style={{ alignItems: 'baseline', gap: 8 }}>
          <span className="v num">{st.current}</span>
          <span className="muted small grow">semaine{st.current > 1 ? 's' : ''} d’affilée</span>
          <span className="muted small">cette semaine <b className="num">{Math.min(st.last[11].n, goal)}/{goal}</b></span>
        </div>
        <StreakDots weeks={st.last} goal={goal} />
      </Link>

      <h2 className="section">Dernières séances</h2>
      {sessions && sessions.length === 0 && <div className="empty">Aucune séance pour l'instant.</div>}
      {sessions?.slice(0, 3).map((s) => (
        <SessionItem key={s.id} s={s} title={sessionTitle(s, templates)} setCount={counts?.get(s.id) ?? 0} />
      ))}

      {picking && (
        <Sheet title="Démarrer une séance" onClose={() => setPicking(false)}>
          <button className="pick" onClick={() => start()}>
            <strong>Séance libre</strong>
            <div className="muted small">Ajouter les exercices au fur et à mesure</div>
          </button>
          {templates?.map((t) => (
            <button key={t.id} className="pick" onClick={() => start(t)}>
              <strong>{t.name}</strong>
              <div className="muted small ellipsis">{describeBlocks(t.blocks, names) || 'Aucun exercice'}</div>
            </button>
          ))}
        </Sheet>
      )}
    </>
  )
}
