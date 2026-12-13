import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import Header from '../components/Header'
import { useConfirm } from '../components/Confirm'
import { saveSlopesDay } from '../data/repo'
import { formatLong } from '../lib/dates'
import { formatDuration, formatNum, formatVertical } from '../lib/format'
import { parseSlopesFile, takeSharedFiles, type SlopesDay } from '../lib/slopes'

interface Row { name: string; day?: SlopesDay; id?: string; status: string; error?: boolean }

const LABEL = {
  added: 'Séance ajoutée',
  merged: 'Ajoutée à la journée existante',
  duplicate: 'Déjà importée',
} as const

/**
 * Import de fichiers Slopes : reçus par le menu Partager d'Android (via le service worker)
 * ou choisis à la main. Chaque fichier devient la séance de ski de son jour.
 */
export default function ImportSki() {
  const [params] = useSearchParams()
  const ask = useConfirm()
  const input = useRef<HTMLInputElement>(null)
  const [rows, setRows] = useState<Row[]>([])
  const [busy, setBusy] = useState(false)
  const started = useRef(false)

  const run = async (files: File[]) => {
    setBusy(true)
    const out: Row[] = []
    for (const f of files) {
      try {
        const day = await parseSlopesFile(f)
        let r = await saveSlopesDay(day)
        if (r.result === 'conflict') {
          const ok = await ask(`Une séance de ski existe déjà le ${formatLong(day.date).toLowerCase()}. La remplacer par ce fichier Slopes ?`, 'Remplacer', 'Garder l’existante')
          r = ok ? await saveSlopesDay(day, true) : r
        }
        out.push({ name: f.name, day, id: r.id, status: r.result === 'conflict' ? 'Séance existante gardée' : LABEL[r.result] })
      } catch (e) {
        out.push({ name: f.name, status: (e as Error).message, error: true })
      }
      setRows([...out])
    }
    setBusy(false)
  }

  useEffect(() => {
    if (started.current) return
    started.current = true
    takeSharedFiles()
      .then((files) => { if (files.length) return run(files) })
      .catch((e) => setRows([{ name: 'Partage', status: (e as Error).message, error: true }]))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const shareProblem = params.get('error') ? 'Le fichier partagé n’a pas pu être lu.' : params.get('empty') ? 'Aucun fichier reçu : dans Slopes, partage l’export de la journée (fichier .slopes).' : ''

  return (
    <>
      <Header title="Importer de Slopes" back />
      {shareProblem && !rows.length && <div className="card small" style={{ color: 'var(--danger)' }}>{shareProblem}</div>}
      {busy && !rows.length && <div className="empty">Lecture du fichier…</div>}

      {rows.map((r, i) => (
        <div className="card" key={i} style={{ marginBottom: 10 }}>
          <div className="small" style={{ color: r.error ? 'var(--danger)' : 'var(--ski)', fontWeight: 600 }}>{r.status}</div>
          {r.day ? (
            <>
              <div style={{ fontWeight: 600, marginTop: 4 }}>{formatLong(r.day.date)} · {r.day.resort || 'Ski'}</div>
              <div className="muted small num" style={{ marginTop: 2 }}>
                {[
                  formatDuration(Math.round((r.day.end - r.day.start) / 60000)),
                  `${r.day.runs} descente${r.day.runs > 1 ? 's' : ''}`,
                  formatVertical(r.day.verticalM),
                  `${formatNum(r.day.distanceKm)} km`,
                  `${formatNum(Math.round(r.day.topSpeedKmh))} km/h max`,
                ].join(' · ')}
              </div>
              {r.id && <Link to={`/session/${r.id}`} className="btn block" style={{ marginTop: 10 }}>Voir la séance</Link>}
            </>
          ) : (
            <div className="muted small ellipsis">{r.name}</div>
          )}
        </div>
      ))}

      <button className="btn block" style={{ marginTop: 6 }} disabled={busy} onClick={() => input.current?.click()}>
        Choisir un fichier Slopes
      </button>
      <input ref={input} type="file" accept=".slopes,application/zip,application/octet-stream" multiple hidden onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; if (f.length) run(f) }} />
      <p className="muted small">
        Dans Slopes, ouvre ta journée, puis Exporter et Partager, et choisis Cadence. Plusieurs fichiers du même jour sont regroupés en une séance.
      </p>
    </>
  )
}
