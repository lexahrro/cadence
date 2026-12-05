import { useEffect, useMemo, useState } from 'react'
import Sheet from './Sheet'
import { bjPlanningUrl, bookBj, fetchBjMembers, getRecentPartners, type BjMember, type BjSlot } from '../lib/ballejaune'
import { addDays, dayKey, formatLong } from '../lib/dates'

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Feuille de réservation d'un créneau : choix du partenaire puis réservation. */
export default function BookSheet({ slot, offset, group, onClose, onBooked }: {
  slot: BjSlot
  offset: number
  group: string
  onClose: () => void
  onBooked: () => void
}) {
  const recent = useMemo(getRecentPartners, [])
  const [members, setMembers] = useState<BjMember[] | null>(null)
  const [loadErr, setLoadErr] = useState('')
  const [q, setQ] = useState('')
  const [partner, setPartner] = useState<BjMember | null>(recent[0] ?? null)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null)

  useEffect(() => {
    fetchBjMembers(slot, offset).then(setMembers).catch((e: Error) => setLoadErr(e.message))
  }, [slot, offset])

  const found = q.trim().length >= 2 && members
    ? members.filter((m) => norm(m.name).includes(norm(q.trim()))).slice(0, 30)
    : []

  const book = async () => {
    if (!partner || busy) return
    setBusy(true)
    setResult(null)
    try {
      const r = await bookBj(slot, offset, partner)
      setResult(r)
      if (r.ok) onBooked()
    } catch (e) {
      setResult({ ok: false, message: `${(e as Error).message} Vérifie sur Balle Jaune avant de réessayer.` })
    } finally {
      setBusy(false)
    }
  }

  const pick = (m: BjMember) => (
    <button key={m.id} className={`pick ${partner?.id === m.id ? 'on' : ''}`} onClick={() => setPartner(m)} disabled={busy}>
      {m.name}
    </button>
  )

  return (
    <Sheet title="Réserver" onClose={() => !busy && onClose()}>
      <div className="card" style={{ marginBottom: 14 }}>
        <strong>{slot.court}</strong>
        <div className="muted small tabular">{formatLong(dayKey(addDays(new Date(), offset)))} · {slot.start}–{slot.end}</div>
      </div>

      {result?.ok ? (
        <>
          <div className="card" style={{ color: 'var(--tennis)' }}>{result.message} avec {partner?.name}.</div>
          <button className="btn primary block" style={{ marginTop: 14 }} onClick={onClose}>Fermer</button>
        </>
      ) : (
        <>
          <div className="muted small" style={{ marginBottom: 6 }}>Partenaire</div>
          {recent.length > 0 && <div className="stack" style={{ marginBottom: 10 }}>{recent.map(pick)}</div>}
          <input
            className="input"
            placeholder={members ? `Rechercher parmi ${members.length} membres` : 'Chargement des membres…'}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            disabled={!members || busy}
          />
          {loadErr && <div className="small" style={{ color: 'var(--danger)', marginTop: 6 }}>{loadErr}</div>}
          {found.length > 0 && <div style={{ marginTop: 8 }}>{found.map(pick)}</div>}
          {q.trim().length >= 2 && members && found.length === 0 && <div className="muted small" style={{ marginTop: 8 }}>Aucun membre trouvé.</div>}

          {result && !result.ok && <div className="card small" style={{ color: 'var(--danger)', marginTop: 14 }}>{result.message}</div>}

          <button className="btn primary block" style={{ marginTop: 16 }} disabled={!partner || busy} onClick={book}>
            {busy ? 'Réservation…' : partner ? `Réserver avec ${partner.name}` : 'Choisis un partenaire'}
          </button>
          <a className="btn ghost block" style={{ marginTop: 6 }} href={bjPlanningUrl(offset, group)} target="_blank" rel="noreferrer">
            Ouvrir dans Balle Jaune
          </a>
        </>
      )}
    </Sheet>
  )
}
