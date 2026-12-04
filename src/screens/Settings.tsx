import { useRef, useState } from 'react'
import Header from '../components/Header'
import { useExercises } from '../data/hooks'
import { exportAll, importAll, renameExercise } from '../data/repo'
import { todayKey } from '../lib/dates'

export default function Settings() {
  const file = useRef<HTMLInputElement>(null)
  const exercises = useExercises()
  const [msg, setMsg] = useState('')

  const doExport = async () => {
    const data = await exportAll()
    const blob = new Blob([JSON.stringify(data)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `cadence-${todayKey()}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const doImport = async (f: File) => {
    try {
      await importAll(JSON.parse(await f.text()))
      setMsg('Sauvegarde importée.')
    } catch (e) {
      setMsg(`Import impossible : ${(e as Error).message}`)
    }
  }

  return (
    <>
      <Header title="Réglages" back />

      <h2 className="section">Données</h2>
      <div className="card">
        <p className="muted small" style={{ marginTop: 0 }}>
          Les données sont stockées uniquement sur cet appareil. Exportez-les régulièrement pour les sauvegarder ou les transférer.
        </p>
        <div className="grid2">
          <button className="btn" onClick={doExport}>Exporter</button>
          <button className="btn" onClick={() => file.current?.click()}>Importer</button>
        </div>
        <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && doImport(e.target.files[0])} />
        {msg && <p className="small" style={{ marginBottom: 0 }}>{msg}</p>}
      </div>

      <h2 className="section">Exercices</h2>
      {exercises?.length === 0 && <div className="empty">Les exercices créés pendant les séances apparaîtront ici.</div>}
      {exercises?.map((e) => (
        <input
          key={e.id}
          className="input"
          style={{ marginBottom: 8 }}
          defaultValue={e.name}
          onBlur={(ev) => ev.target.value.trim() && ev.target.value.trim() !== e.name && renameExercise(e.id, ev.target.value)}
        />
      ))}
    </>
  )
}
