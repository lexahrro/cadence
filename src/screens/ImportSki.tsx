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
  added: 'Nouvelle séance',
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
  const [summary, setSummary] = useState('')
  const started = useRef(false)

  const run = async (files: File[]) => {
    setBusy(true)
    setSummary('')
    const out: Row[] = []
    const days: SlopesDay[] = []
    let errors = 0
    for (const f of files) {
      try {
        const r = await parseSlopesFile(f)
        days.push(...r.days)
        errors += r.errors
      } catch (e) {
        out.push({ name: f.name, status: (e as Error).message, error: true })
      }
    }
    const fresh = new Set<string>()
    for (const day of days.sort((x, y) => x.start - y.start)) {
      let r = await saveSlopesDay(day)
      if (r.result === 'conflict') {
        const ok = await ask(`Une séance de ski saisie à la main existe déjà le ${formatLong(day.date).toLowerCase()}. La remplacer par la journée Slopes ?`, 'Remplacer', 'Garder l’existante')
        r = ok ? await saveSlopesDay(day, true) : r
      }
      if (r.result !== 'duplicate') fresh.add(day.date)
      if (r.result !== 'duplicate') out.push({ name: day.id, day, id: r.id, status: r.result === 'conflict' ? 'Séance existante gardée' : LABEL[r.result] })
      setRows([...out])
    }
    const parts: string[] = []
    const dates = new Set(days.map((d) => d.date)).size
    const known = dates - fresh.size
    if (dates > 1 || known) parts.push(`${dates} journée${dates > 1 ? 's' : ''} de ski reçue${dates > 1 ? 's' : ''}`)
    if (known) parts.push(`${known} déjà dans Cadence`)
    if (dates && !fresh.size) parts.push('rien de nouveau')
    else if (dates > 1) parts.push(`${fresh.size} ajoutée${fresh.size > 1 ? 's' : ''}`)
    if (errors) parts.push(`${errors} fichier${errors > 1 ? 's' : ''} illisible${errors > 1 ? 's' : ''}`)
    setSummary(parts.join(' · '))
    setRows([...out])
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
      {summary && <div className="card small" style={{ marginBottom: 10 }}>{summary}</div>}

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
      {/* Pas de filtre « accept » : Android ne connaît pas l’extension .slopes et grise ces fichiers. */}
      <input ref={input} type="file" multiple hidden onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; if (f.length) run(f) }} />
      <p className="muted small">
        Dans Slopes, exporte tes données puis partage-les vers Cadence (un fichier .slopes ou le zip de l’export complet). Seules les journées nouvelles sont ajoutées ; plusieurs fichiers du même jour forment une seule séance.
      </p>
    </>
  )
}
