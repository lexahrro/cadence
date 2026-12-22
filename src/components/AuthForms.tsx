import { useState, type FormEvent } from 'react'
import { confirmSignUp, EmailNotConfirmed, resendSignUpCode, resetPassword, sendResetCode, signIn, signUp } from '../data/sync'

type Step = 'login' | 'signup' | 'signup-code' | 'forgot' | 'reset-code'
const MIN_PASSWORD = 8

/**
 * Étape « code » en cours, gardée sur l'appareil : Android peut fermer l'app pendant qu'on va lire
 * l'e-mail. Le mot de passe n'est jamais enregistré.
 */
const PENDING_KEY = 'cadence.pendingAuth'
function readPending(): { step: Step; email: string } | null {
  try {
    const p = JSON.parse(localStorage.getItem(PENDING_KEY) ?? 'null')
    return p && (p.step === 'signup-code' || p.step === 'reset-code') && typeof p.email === 'string' ? p : null
  } catch {
    return null
  }
}

/** Connexion, création de compte et mot de passe oublié. */
export default function AuthForms({ canSignUp = false }: { canSignUp?: boolean }) {
  const [pending] = useState(readPending)
  const [step, setStep] = useState<Step>(pending?.step ?? 'login')
  const [email, setEmail] = useState(pending?.email ?? '')
  const [password, setPassword] = useState('')
  const [firstName, setFirstName] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ text: string; error: boolean } | null>(null)

  const go = (next: Step, text?: string) => {
    if (next === 'signup-code' || next === 'reset-code') localStorage.setItem(PENDING_KEY, JSON.stringify({ step: next, email }))
    else localStorage.removeItem(PENDING_KEY)
    if (next === 'reset-code') setPassword('')
    setCode('')
    setStep(next)
    setMsg(text ? { text, error: false } : null)
  }

  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    setMsg(null)
    try {
      await fn()
    } catch (e) {
      setMsg({ text: (e as Error).message, error: true })
    } finally {
      setBusy(false)
    }
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    void run(async () => {
      if (step === 'login') {
        try {
          await signIn(email, password)
        } catch (err) {
          if (!(err instanceof EmailNotConfirmed)) throw err
          go('signup-code')
          await resendSignUpCode(email)
        }
      } else if (step === 'signup') {
        await signUp(email, password, firstName)
        go('signup-code')
      } else if (step === 'signup-code') {
        await confirmSignUp(email, code, password || undefined)
        localStorage.removeItem(PENDING_KEY)
      } else if (step === 'forgot') {
        await sendResetCode(email)
        go('reset-code')
      } else {
        await resetPassword(email, code, password)
        localStorage.removeItem(PENDING_KEY)
      }
    })
  }

  const isCode = step === 'signup-code' || step === 'reset-code'
  const newPassword = step === 'signup' || step === 'reset-code'
  const ready =
    email.includes('@') &&
    (!isCode || code.length >= 6) &&
    (step !== 'login' || !!password) &&
    (!newPassword || password.length >= MIN_PASSWORD)
  const label = {
    login: ['Se connecter', 'Connexion…'],
    signup: ['Créer mon compte', 'Création…'],
    'signup-code': ['Valider', 'Vérification…'],
    forgot: ['Recevoir un code', 'Envoi…'],
    'reset-code': ['Changer le mot de passe', 'Vérification…'],
  }[step][busy ? 1 : 0]

  return (
    <form onSubmit={submit}>
      {step === 'signup' && (
        <label className="field">
          <span>Prénom</span>
          <input className="input" autoComplete="given-name" value={firstName} onChange={(e) => setFirstName(e.target.value)} />
        </label>
      )}
      {isCode ? (
        <>
          <p className="small" style={{ marginTop: 0 }}>
            {step === 'signup-code' ? 'Un code a été envoyé à ' : 'Si un compte existe, un code a été envoyé à '}
            {email}. Pense à regarder dans les indésirables.
          </p>
          <label className="field">
            <span>Code reçu par e-mail</span>
            <input className="input" inputMode="numeric" autoComplete="one-time-code" maxLength={10} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
          </label>
        </>
      ) : (
        <label className="field">
          <span>Adresse e-mail</span>
          <input className="input" type="email" inputMode="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
      )}
      {(step === 'login' || newPassword) && (
        <label className="field">
          <span>{newPassword ? `${step === 'signup' ? 'Mot de passe' : 'Nouveau mot de passe'} (${MIN_PASSWORD} caractères minimum)` : 'Mot de passe'}</span>
          <input className="input" type="password" autoComplete={newPassword ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
      )}
      <button className="btn primary block" style={{ marginTop: 14 }} disabled={busy || !ready}>{label}</button>
      {msg && <p className="small" style={{ marginBottom: 0, color: msg.error ? 'var(--danger)' : undefined }}>{msg.text}</p>}
      <div style={{ marginTop: 8 }}>
        {step === 'login' && canSignUp && (
          <button type="button" className="btn ghost block" disabled={busy} onClick={() => go('signup')}>Créer un compte</button>
        )}
        {step === 'login' && (
          <button type="button" className="btn ghost block" disabled={busy} onClick={() => go('forgot')}>Mot de passe oublié</button>
        )}
        {isCode && (
          <button type="button" className="btn ghost block" disabled={busy} onClick={() => run(async () => {
            await (step === 'signup-code' ? resendSignUpCode(email) : sendResetCode(email))
            setMsg({ text: 'Nouveau code envoyé.', error: false })
          })}>Renvoyer le code</button>
        )}
        {step !== 'login' && (
          <button type="button" className="btn ghost block" disabled={busy} onClick={() => go('login')}>Retour à la connexion</button>
        )}
      </div>
    </form>
  )
}
