import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Header from '../components/Header'
import BookSheet from '../components/BookSheet'
import { useConfirm } from '../components/Confirm'
import { cancelBj, importBjHistory, fetchMyBookings, fetchBjDay, getBjConfig, getBjGroup, setBjGroup, type BjBooking, type BjDay, type BjSlot } from '../lib/ballejaune'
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
  const [mine, setMine] = useState<BjBooking[] | null>(null)
  const [mineMsg, setMineMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [cancelling, setCancelling] = useState('')
  const ask = useConfirm()
  const [importMsg, setImportMsg] = useState('')

  // Import automatique des séances jouées sur Balle Jaune (silencieux en cas d'erreur).
  useEffect(() => {
    if (!configured) return
    importBjHistory()
      .then((n) => n > 0 && setImportMsg(`${n} séance${n > 1 ? 's' : ''} de tennis importée${n > 1 ? 's' : ''} depuis Balle Jaune.`))
      .catch(() => {})
  }, [configured])

  useEffect(() => {
    if (!configured) return
    let alive = true
    fetchMyBookings()
      .then((b) => alive && setMine(b))
      .catch((e: Error) => alive && setMineMsg({ ok: false, text: e.message }))
    return () => { alive = false }
  }, [configured, reload])

  const cancel = async (b: BjBooking) => {
    if (cancelling) return
    if (!(await ask(`Annuler ${b.court}, ${b.when} ?`, 'Oui, annuler', 'Garder'))) return
    setCancelling(b.id)
    setMineMsg(null)
    try {
      const r = await cancelBj(b)
      setMineMsg({ ok: r.ok, text: r.message })
      if (r.ok) setReload((n) => n + 1)
    } catch (e) {
      setMineMsg({ ok: false, text: `${(e as Error).message} Vérifie sur Balle Jaune.` })
    } finally {
      setCancelling('')
    }
  }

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
          <div style={{ marginTop: 12 }}><Link to="/settings/ballejaune" className="btn sm">Ouvrir les réglages</Link></div>
        </div>
      ) : (
        <>
          {importMsg && <div className="card small" style={{ color: 'var(--tennis)', marginBottom: 10 }}>{importMsg}</div>}
          {mine && mine.length > 0 && (
            <>
              <h2 className="section" style={{ marginTop: 0 }}>Mes réservations</h2>
              {mine.map((b) => (
                <div className="card row between" key={b.id}>
                  <div className="grow">
                    <strong>{b.court}</strong>
                    <div className="muted small">{b.when}</div>
                    <div className="muted small ellipsis">{b.players}</div>
                  </div>
                  <button className="btn sm danger" disabled={!!cancelling} onClick={() => cancel(b)}>
                    {cancelling === b.id ? 'Annulation…' : 'Annuler'}
                  </button>
                </div>
              ))}
            </>
          )}
          {mineMsg && <div className="card small" style={{ color: mineMsg.ok ? 'var(--tennis)' : 'var(--danger)', margin: '10px 0' }}>{mineMsg.text}</div>}
          {mine && mine.length > 0 && <h2 className="section">Créneaux libres</h2>}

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
