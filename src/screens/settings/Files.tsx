import { useRef, useState } from 'react'
import Header from '../../components/Header'
import { exportAll, importAll } from '../../data/repo'
import { todayKey } from '../../lib/dates'
import { pushNow } from '../../data/sync'

export default function SettingsFiles() {
  const file = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState('')
  const doExport = async () => {
    const data = await exportAll()
    const blob = new Blob([JSON.stringify(data)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `cadence-${todayKey()}.json`
    a.click()
    // Révocation différée : sur Android, une révocation immédiate peut annuler le téléchargement.
    setTimeout(() => URL.revokeObjectURL(a.href), 60000)
  }

  const doImport = async (f: File) => {
    try {
      await importAll(JSON.parse(await f.text()))
      setMsg('Sauvegarde importée.')
      // Les éléments importés gardent leur date d'origine : on renvoie tout en ligne.
      void pushNow(true)
    } catch (e) {
      setMsg(`Import impossible : ${(e as Error).message}`)
    }
  }

  return (
    <>
      <Header title="Import / export" back />
      <div className="card">
        <p className="muted small" style={{ marginTop: 0 }}>
          Les données sont stockées sur cet appareil. L'export en fichier reste possible pour les transférer ou les garder à part.
        </p>
        <div className="grid2">
          <button className="btn" onClick={doExport}>Exporter</button>
          <button className="btn" onClick={() => file.current?.click()}>Importer</button>
        </div>
        <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && doImport(e.target.files[0])} />
        {msg && <p className="small" style={{ marginBottom: 0 }}>{msg}</p>}
      </div>
    </>
  )
}
