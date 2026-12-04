import { Navigate, useNavigate, useParams } from 'react-router-dom'
import Header from '../components/Header'
import SessionForm from '../components/SessionForm'
import { addSession } from '../data/repo'
import { guard } from '../lib/guard'

export default function LogForm() {
  const { sport } = useParams()
  const nav = useNavigate()
  if (sport !== 'run' && sport !== 'tennis') return <Navigate to="/" replace />
  return (
    <>
      <Header title={sport === 'run' ? 'Nouvelle course' : 'Tennis'} back />
      <SessionForm
        key={sport}
        sport={sport}
        submitLabel="Enregistrer"
        onSubmit={async (v) => {
          await guard(addSession({ sport, status: 'done', ...v }), 'enregistrer')
          nav('/', { replace: true })
        }}
      />
    </>
  )
}
