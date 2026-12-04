import { useRef, useState } from 'react'
import Header from '../components/Header'
import { BUILD } from '../components/ErrorReport'
import { useExercises } from '../data/hooks'
import { deleteExercise, exerciseUsage, exportAll, importAll, renameExercise, setBodyweight } from '../data/repo'
import { IconX } from '../components/Icons'
import { todayKey } from '../lib/dates'
import { useConfirm } from '../components/Confirm'

export default function Settings() {
  const file = useRef<HTMLInputElement>(null)
  const exercises = useExercises()
  const [msg, setMsg] = useState('')
  const ask = useConfirm()
  const [exMsg, setExMsg] = useState('')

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
        <div className="row" key={e.id} style={{ marginBottom: 8, gap: 6 }}>
          <input
            key={e.name}
            className="input grow"
            defaultValue={e.name}
            onBlur={async (ev) => {
              const v = ev.target.value
              if (!v.trim() || v.trim() === e.name) return
              if (!(await renameExercise(e.id, v))) {
                ev.target.value = e.name
                setExMsg(`« ${v.trim()} » existe déjà.`)
              }
            }}
          />
          <button className={`chip ${e.bodyweight ? 'on' : ''}`} onClick={() => setBodyweight(e.id, !e.bodyweight)}>PDC</button>
          <button className="icon-btn" style={{ background: 'transparent' }} aria-label={`Supprimer ${e.name}`} onClick={async () => {
            const n = await exerciseUsage(e.id)
            const txt = n ? `Supprimer « ${e.name} » ? Ses ${n} série${n > 1 ? 's' : ''} restent dans l'historique.` : `Supprimer « ${e.name} » ?`
            if (await ask(txt, 'Supprimer')) await deleteExercise(e.id)
          }}><IconX /></button>
        </div>
      ))}
      {exMsg && <div className="small" style={{ marginBottom: 6, color: 'var(--danger)' }}>{exMsg}</div>}
      {!!exercises?.length && <div className="muted small">PDC : exercice au poids de corps, la charge saisie est un lest.</div>}
      <div className="muted small" style={{ marginTop: 28 }}>Version {BUILD}</div>
    </>
  )
}
