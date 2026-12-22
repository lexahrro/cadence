import { LoginForm } from '../components/SyncCard'

/** Écran affiché tant qu'aucun compte n'est connecté sur cet appareil. */
export default function Login() {
  return (
    <div style={{ minHeight: '80vh', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
      <img src={`${import.meta.env.BASE_URL}icon-192.png`} alt="" width={64} height={64} style={{ borderRadius: 16, marginBottom: 16 }} />
      <h1 style={{ fontSize: 28, fontWeight: 650, letterSpacing: '-0.02em', margin: '0 0 6px' }}>Cadence</h1>
      <p className="muted" style={{ margin: '0 0 24px' }}>Connecte-toi pour retrouver tes séances.</p>
      <div className="card">
        <LoginForm />
      </div>
      <p className="muted small">Pas de compte ? Demande à Alex de t'en créer un.</p>
    </div>
  )
}
