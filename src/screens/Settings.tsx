import { useRef, useState } from 'react'
import Header from '../components/Header'
import { BUILD } from '../components/ErrorReport'
import { useExercises } from '../data/hooks'
import { deleteExercise, exerciseUsage, exportAll, importAll, renameExercise, setBodyweight } from '../data/repo'
import { IconX } from '../components/Icons'
import { todayKey } from '../lib/dates'
import { useConfirm } from '../components/Confirm'
import { getBjConfig, setBjConfig } from '../lib/ballejaune'
import SyncCard from '../components/SyncCard'
import { isBjOwner, pushNow } from '../data/sync'

export default function Settings() {
  const file = useRef<HTMLInputElement>(null)
  const exercises = useExercises()
  const [msg, setMsg] = useState('')
  const ask = useConfirm()
  const [exMsg, setExMsg] = useState('')
  const [bj, setBj] = useState(getBjConfig)
  const [bjSaved, setBjSaved] = useState(false)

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
      <Header title="Réglages" back />

      <h2 className="section">Compte</h2>
      <SyncCard />

      <h2 className="section">Fichier</h2>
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

      {isBjOwner() && (
        <>
      <h2 className="section">Balle Jaune</h2>
      <div className="card">
        <label className="field">
          <span>Adresse du relais</span>
          <input className="input" inputMode="url" placeholder="https://….supabase.co/functions/v1/ballejaune-slots" value={bj.url} onChange={(e) => { setBj({ ...bj, url: e.target.value }); setBjSaved(false) }} />
        </label>
        <label className="field">
          <span>Clé Cadence</span>
          <input className="input" type="password" autoComplete="off" value={bj.key} onChange={(e) => { setBj({ ...bj, key: e.target.value }); setBjSaved(false) }} />
        </label>
        <button className="btn block" style={{ marginTop: 14 }} onClick={() => { setBjConfig(bj); setBjSaved(true) }}>{bjSaved ? 'Enregistré' : 'Enregistrer'}</button>
        <p className="muted small" style={{ marginBottom: 0 }}>Gardés sur cet appareil uniquement, jamais exportés. Tes identifiants Balle Jaune restent dans le relais.</p>
      </div>
        </>
      )}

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
