import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Header from '../components/Header'
import BookSheet from '../components/BookSheet'
import { fetchBjDay, getBjConfig, getBjGroup, setBjGroup, type BjDay, type BjSlot } from '../lib/ballejaune'
import { addDays, dayKey, formatLong } from '../lib/dates'

/** Créneaux libres du club (Balle Jaune), regroupés par heure. */
export default function Tennis() {
  const configured = !!getBjConfig().url
  const [offset, setOffset] = useState(0)
  const [group, setGroup] = useState(getBjGroup)
  const [data, setData] = useState<BjDay | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [reload, setReload] = useState(0)
  const [booking, setBooking] = useState<BjSlot | null>(null)

  useEffect(() => {
    if (!configured) return
    const ctrl = new AbortController()
    setLoading(true)
    setError('')
    fetchBjDay(offset, group, ctrl.signal)
      .then(setData)
      .catch((e: Error) => !ctrl.signal.aborted && setError(e.message))
      .finally(() => !ctrl.signal.aborted && setLoading(false))
    return () => ctrl.abort()
  }, [configured, offset, group, reload])

  const pickGroup = (g: string) => {
    setBjGroup(g)
    setGroup(g)
  }

  const byHour = new Map<string, BjSlot[]>()
  for (const s of data?.slots ?? []) {
    const k = `${s.start}–${s.end}`
    byHour.set(k, [...(byHour.get(k) ?? []), s])
  }

  return (
    <>
      <Header title="Tennis" sub={formatLong(dayKey(addDays(new Date(), offset)))} back />

      {!configured ? (
        <div className="empty">
          Relais Balle Jaune non configuré.
          <div style={{ marginTop: 12 }}><Link to="/settings" className="btn sm">Ouvrir les réglages</Link></div>
        </div>
      ) : (
        <>
          <div className="row between" style={{ marginBottom: 10 }}>
            <div className="seg">
              <button className={offset === 0 ? 'on' : ''} onClick={() => setOffset(0)}>Aujourd'hui</button>
              <button className={offset === 1 ? 'on' : ''} onClick={() => setOffset(1)}>Demain</button>
            </div>
            <button className="btn sm ghost" disabled={loading} onClick={() => setReload((n) => n + 1)}>
              {loading ? 'Chargement…' : 'Actualiser'}
            </button>
          </div>

          <div className="opts" style={{ marginBottom: 14 }}>
            <button className={`chip ${group === '-1' ? 'on' : ''}`} onClick={() => pickGroup('-1')}>Tous</button>
            {data?.groups.map((g) => (
              <button key={g.id} className={`chip ${group === g.id ? 'on' : ''}`} onClick={() => pickGroup(g.id)}>{g.name}</button>
            ))}
          </div>

          {error && <div className="card small" style={{ color: 'var(--danger)', marginBottom: 10 }}>{error}</div>}
          {!error && data && !loading && byHour.size === 0 && <div className="empty">Aucun créneau libre.</div>}
          {!data && loading && <div className="empty">Chargement des créneaux…</div>}

          {[...byHour].map(([hour, slots]) => (
            <div className="card" key={hour} style={{ opacity: loading ? 0.5 : 1 }}>
              <div className="row between">
                <strong className="tabular">{hour}</strong>
                <span className="muted small">{slots.length} terrain{slots.length > 1 ? 's' : ''}</span>
              </div>
              <div className="opts">
                {slots.map((s) => (
                  <button key={s.courtId} className="chip" onClick={() => setBooking(s)}>{s.court}</button>
                ))}
              </div>
            </div>
          ))}

          {data && <p className="muted small">Toucher un terrain pour le réserver.</p>}
        </>
      )}

      {booking && (
        <BookSheet
          slot={booking}
          offset={offset}
          group={group}
          onClose={() => setBooking(null)}
          onBooked={() => setReload((n) => n + 1)}
        />
      )}

      <Link to="/log/tennis" className="btn block" style={{ marginTop: 20 }}>Enregistrer une séance de tennis</Link>
    </>
  )
}
