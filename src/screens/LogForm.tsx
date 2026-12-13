import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import Header from '../components/Header'
import SessionForm from '../components/SessionForm'
import { addSession } from '../data/repo'
import { guard } from '../lib/guard'

const TITLE = { run: 'Nouvelle course', tennis: 'Tennis', workout: 'Séance de muscu', ski: 'Ski' } as const

/**
 * Saisie manuelle d'une séance. ?date=AAAA-MM-JJ préremplit la date (venue du calendrier) :
 * on y revient après l'enregistrement. La muscu n'est saisissable ainsi que depuis le calendrier.
 */
export default function LogForm() {
  const { sport } = useParams()
  const [params] = useSearchParams()
  const nav = useNavigate()
  const date = params.get('date') ?? undefined
  if (sport !== 'run' && sport !== 'tennis' && sport !== 'workout' && sport !== 'ski') return <Navigate to="/" replace />
  return (
    <>
      <Header title={TITLE[sport]} back />
      {sport === 'ski' && (
        <Link to="/import-ski" className="btn block" style={{ marginBottom: 16 }}><span className="dot ski" />Importer un fichier Slopes</Link>
      )}
      <SessionForm
        key={sport}
        sport={sport}
        initialDate={date}
        submitLabel="Enregistrer"
        onSubmit={async (v) => {
          await guard(addSession({ sport, status: 'done', ...v }), 'enregistrer')
          if (date) nav(-1)
          else nav('/', { replace: true })
        }}
      />
    </>
  )
}
