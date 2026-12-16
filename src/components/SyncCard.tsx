import { useState, useSyncExternalStore } from 'react'
import { changePassword, getSyncState, pushNow, restore, signIn, signOut, subscribeSync } from '../data/sync'
import { useConfirm } from './Confirm'
import { useNow } from '../lib/useNow'

function ago(ts: number, now: number) {
  const m = Math.floor((now - ts) / 60000)
  if (m < 1) return "à l'instant"
  if (m < 60) return `il y a ${m} min`
  const h = Math.floor(m / 60)
  if (h < 24) return `il y a ${h} h`
  return new Date(ts).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
}

/** Réglages → Sauvegarde en ligne : connexion (e-mail + mot de passe), état, sauvegarde et restauration. */
export default function SyncCard() {
  const s = useSyncExternalStore(subscribeSync, getSyncState)
  const now = useNow(30000)
  const ask = useConfirm()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [newPw, setNewPw] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true)
    setMsg('')
    try {
      await fn()
    } catch (e) {
      setMsg((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (s.email === undefined) return <div className="card muted small">Chargement…</div>

  if (!s.email)
    return (
      <div className="card">
        <p className="muted small" style={{ marginTop: 0 }}>
          Connecte-toi pour sauvegarder automatiquement tes séances en ligne. Une seule fois par appareil.
        </p>
        <form onSubmit={(e) => { e.preventDefault(); void run(() => signIn(email, password)) }}>
          <label className="field">
            <span>Adresse e-mail</span>
            <input className="input" type="email" inputMode="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="field" style={{ marginTop: 10 }}>
            <span>Mot de passe</span>
            <input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          <button className="btn primary block" style={{ marginTop: 14 }} disabled={busy || !email.includes('@') || !password}>
            {busy ? 'Connexion…' : 'Se connecter'}
          </button>
        </form>
        {msg && <p className="small" style={{ marginBottom: 0, color: 'var(--danger)' }}>{msg}</p>}
      </div>
    )

  return (
    <div className="card">
      <p className="small" style={{ marginTop: 0 }}>Connecté : {s.email}</p>
      <p className="muted small">
        {s.busy ? 'Sauvegarde en cours…' : s.lastAt ? `Dernière sauvegarde : ${ago(s.lastAt, now)}` : 'Pas encore sauvegardé.'}
      </p>
      {s.error && <p className="small" style={{ color: 'var(--danger)' }}>{s.error}</p>}
      <div className="grid2">
        <button className="btn" disabled={busy || s.busy} onClick={() => run(() => pushNow())}>Sauvegarder</button>
        <button className="btn" disabled={busy || s.busy} onClick={async () => {
          if (!(await ask('Récupérer la sauvegarde en ligne ? Pour chaque élément, la version la plus récente est gardée ; rien de plus récent sur ce téléphone ne sera écrasé.', 'Restaurer'))) return
          await run(async () => setMsg(`${await restore()} éléments récupérés.`))
        }}>Restaurer</button>
      </div>
      {newPw === null ? (
        <button className="btn ghost block" disabled={busy} onClick={() => { setNewPw(''); setMsg('') }}>Changer de mot de passe</button>
      ) : (
        <form style={{ marginTop: 10 }} onSubmit={(e) => {
          e.preventDefault()
          void run(async () => { await changePassword(newPw); setNewPw(null); setMsg('Mot de passe changé.') })
        }}>
          <label className="field">
            <span>Nouveau mot de passe</span>
            <input className="input" type="password" autoComplete="new-password" value={newPw} onChange={(e) => setNewPw(e.target.value)} />
          </label>
          <div className="grid2" style={{ marginTop: 10 }}>
            <button type="button" className="btn ghost" disabled={busy} onClick={() => setNewPw(null)}>Annuler</button>
            <button className="btn" disabled={busy || newPw.length < 6}>Valider</button>
          </div>
        </form>
      )}
      <button className="btn ghost block" disabled={busy} onClick={async () => {
        if (await ask('Se déconnecter ? Les données restent sur ce téléphone, mais ne seront plus sauvegardées.', 'Se déconnecter')) await run(signOut)
      }}>Se déconnecter</button>
      {msg && <p className="small" style={{ marginBottom: 0 }}>{msg}</p>}
    </div>
  )
}
