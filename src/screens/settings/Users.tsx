import { useEffect, useState } from 'react'
import Header from '../../components/Header'
import Sheet from '../../components/Sheet'
import { IconChev } from '../../components/Icons'
import { BJ_OWNER } from '../../data/sync'
import { createUser, listUsers, randomPassword, setUserPassword, type AdminUser } from '../../lib/adminUsers'

type Editing = { kind: 'new' } | { kind: 'password'; user: AdminUser }

/** Réglages → Utilisateurs (Alex uniquement) : créer un compte, redonner un mot de passe. */
export default function SettingsUsers() {
  const [users, setUsers] = useState<AdminUser[] | null>(null)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState<Editing | null>(null)

  const load = async () => {
    setError('')
    try {
      setUsers(await listUsers())
    } catch (e) {
      setError((e as Error).message)
    }
  }
  useEffect(() => void load(), [])

  return (
    <>
      <Header title="Utilisateurs" back />
      <button className="btn primary block" onClick={() => setEditing({ kind: 'new' })}>Créer un compte</button>

      <h2 className="section">Comptes</h2>
      {error ? (
        <div className="card">
          <p className="small" style={{ marginTop: 0, color: 'var(--danger)' }}>{error}</p>
          <button className="btn block" onClick={() => void load()}>Réessayer</button>
        </div>
      ) : !users ? (
        <div className="card muted small">Chargement…</div>
      ) : (
        <div className="set-group">
          {users.map((u) => {
            const me = u.id === BJ_OWNER
            const seen = u.lastSignInAt
              ? `Dernière connexion le ${new Date(u.lastSignInAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}`
              : 'Jamais connecté'
            return (
              <button key={u.id} className="set-item" disabled={me} onClick={() => setEditing({ kind: 'password', user: u })}>
                <span className="set-ico avatar">{(u.firstName || u.email).charAt(0).toUpperCase()}</span>
                <span className="grow" style={{ minWidth: 0 }}>
                  <span className="t">{u.firstName || u.email}{me && ' (toi)'}</span>
                  {u.firstName && <span className="s" style={{ overflowWrap: 'anywhere' }}>{u.email}</span>}
                  <span className="s">{seen}</span>
                </span>
                {!me && <IconChev />}
              </button>
            )
          })}
        </div>
      )}

      {editing && <UserSheet editing={editing} onClose={() => setEditing(null)} onSaved={load} />}
    </>
  )
}

function UserSheet({ editing, onClose, onSaved }: { editing: Editing; onClose: () => void; onSaved: () => void }) {
  const isNew = editing.kind === 'new'
  const [firstName, setFirstName] = useState('')
  const [email, setEmail] = useState(isNew ? '' : editing.user.email)
  const [password, setPassword] = useState(randomPassword)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  const [copied, setCopied] = useState(false)

  const submit = async () => {
    setBusy(true)
    setError('')
    try {
      if (isNew) await createUser(email.trim(), password, firstName)
      else await setUserPassword(editing.user.id, password)
      setDone(true)
      onSaved()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (done) {
    const url = location.origin + import.meta.env.BASE_URL
    const access = `Cadence : ${url}\nE-mail : ${email.trim()}\nMot de passe : ${password}`
    return (
      <Sheet title={isNew ? 'Compte créé' : 'Mot de passe changé'} onClose={onClose}>
        <p className="muted small">Transmets ces accès : le mot de passe ne sera plus affiché. Il peut être changé dans Réglages → Compte.</p>
        <div className="card" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', userSelect: 'text' }}>{access}</div>
        <button className="btn primary block" style={{ marginTop: 14 }} onClick={async () => {
          try {
            await navigator.clipboard.writeText(access)
            setCopied(true)
          } catch {
            setError('Copie impossible : sélectionne le texte ci-dessus.')
          }
        }}>{copied ? 'Copié' : 'Copier les accès'}</button>
        {error && <p className="small" style={{ color: 'var(--danger)' }}>{error}</p>}
        <button className="btn ghost block" onClick={onClose}>Fermer</button>
      </Sheet>
    )
  }

  return (
    <Sheet title={isNew ? 'Créer un compte' : `Nouveau mot de passe pour ${editing.user.firstName || editing.user.email}`} onClose={onClose}>
      <form autoComplete="off" onSubmit={(e) => { e.preventDefault(); void submit() }}>
        {isNew && (
          <>
            <label className="field">
              <span>Prénom</span>
              <input className="input" autoComplete="off" value={firstName} onChange={(e) => setFirstName(e.target.value)} />
            </label>
            <label className="field">
              <span>Adresse e-mail</span>
              <input className="input" type="email" inputMode="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
          </>
        )}
        <label className="field">
          <span>Mot de passe provisoire (8 caractères minimum)</span>
          <input className="input" autoComplete="off" autoCapitalize="none" spellCheck={false} value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <button className="btn primary block" style={{ marginTop: 14 }} disabled={busy || !email.includes('@') || password.length < 8}>
          {busy ? 'Enregistrement…' : isNew ? 'Créer le compte' : 'Changer le mot de passe'}
        </button>
        {error && <p className="small" style={{ color: 'var(--danger)' }}>{error}</p>}
        <button type="button" className="btn ghost block" disabled={busy} onClick={onClose}>Annuler</button>
      </form>
    </Sheet>
  )
}
