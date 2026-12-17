import { Link, useNavigate } from 'react-router-dom'
import Header from '../components/Header'
import { IconChev } from '../components/Icons'
import { useActiveWorkout, useExercises, useTemplates } from '../data/hooks'
import { startWorkout } from '../data/repo'
import { describeBlocks } from '../data/types'
import { guard } from '../lib/guard'

export default function Templates() {
  const nav = useNavigate()
  const templates = useTemplates()
  const exercises = useExercises()
  const active = useActiveWorkout()
  const names = new Map((exercises ?? []).map((e) => [e.id, e.name]))

  return (
    <>
      <Header title="Modèles" back right={<Link to="/templates/new" className="btn sm primary">+ Nouveau</Link>} />
      {templates && templates.length === 0 && (
        <div className="empty">Aucun modèle. Créez-en un ici ou depuis une séance terminée.</div>
      )}
      {templates?.map((t) => (
        <div className="card" key={t.id}>
          <Link to={`/templates/${t.id}`} className="row">
            <div className="grow">
              <div style={{ fontWeight: 600 }}>{t.name}</div>
              <div className="muted small ellipsis">{describeBlocks(t.blocks, names) || 'Aucun exercice'}</div>
            </div>
            <IconChev />
          </Link>
          <button
            className="btn sm block"
            style={{ marginTop: 12 }}
            disabled={!!active}
            onClick={async () => { await guard(startWorkout(t), 'démarrer'); nav('/workout') }}
          >
            {active ? 'Une séance est déjà en cours' : 'Démarrer'}
          </button>
        </div>
      ))}
    </>
  )
}
