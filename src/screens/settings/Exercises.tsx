import { useState } from 'react'
import Header from '../../components/Header'
import { useExercises } from '../../data/hooks'
import { deleteExercise, exerciseUsage, renameExercise, setBodyweight } from '../../data/repo'
import { IconX } from '../../components/Icons'
import { useConfirm } from '../../components/Confirm'

export default function SettingsExercises() {
  const exercises = useExercises()
  const ask = useConfirm()
  const [exMsg, setExMsg] = useState('')
  return (
    <>
      <Header title="Exercices" back />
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
    </>
  )
}
