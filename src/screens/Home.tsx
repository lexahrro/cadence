import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Header from '../components/Header'
import { IconGear } from '../components/Icons'
import SessionItem from '../components/SessionItem'
import Sheet from '../components/Sheet'
import { sessionTitle, useActiveWorkout, useExercises, useSessions, useSetCounts, useTemplates } from '../data/hooks'
import { startWorkout } from '../data/repo'
import { describeBlocks, SPORT_LABEL, type Sport, type Template } from '../data/types'
import { addDays, dayKey, formatLong, startOfWeek, todayKey } from '../lib/dates'
import { guard } from '../lib/guard'
import { importTennisExtra, importWellpass } from '../lib/ballejaune'

const SPORTS: Sport[] = ['workout', 'run', 'tennis']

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

  return (
    <>
      <Header
        title="Cadence"
        sub={formatLong(todayKey())}
        right={<Link to="/settings" className="icon-btn" aria-label="Réglages"><IconGear /></Link>}
      />

      {importMsg && <div className="card small" style={{ color: 'var(--workout)', marginBottom: 10 }}>{importMsg}</div>}

      {active ? (
        <Link to="/workout" className="live-banner">
          <span className="pulse" />
          <span className="grow">Séance en cours</span>
          <span>Reprendre</span>
        </Link>
      ) : (
        <button className="btn primary block" style={{ height: 56, marginBottom: 10 }} onClick={() => (templates?.length ? setPicking(true) : start())}>
          Démarrer une séance de muscu
        </button>
      )}

      <div className="quick">
        <Link to="/log/run" className="btn"><span className="dot run" />Course</Link>
        <Link to="/tennis" className="btn"><span className="dot tennis" />Tennis</Link>
      </div>

      <h2 className="section">Cette semaine</h2>
      <div className="kpis">
        {SPORTS.map((sp) => (
          <div className="kpi" key={sp}>
            <div className="v">{week.filter((s) => s.sport === sp).length}</div>
            <div className="l"><span className={`dot ${sp}`} />{SPORT_LABEL[sp]}</div>
          </div>
        ))}
      </div>

      <h2 className="section">Dernières séances</h2>
      {sessions && sessions.length === 0 && <div className="empty">Aucune séance pour l'instant.</div>}
      {sessions?.slice(0, 6).map((s) => (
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
