import { Component, useEffect, useState, type ReactNode } from 'react'

export const BUILD = __BUILD__

function Report({ message, onClose }: { message: string; onClose?: () => void }) {
  return (
    <div className="card" style={{ border: '1px solid var(--danger)', margin: '0 0 16px' }}>
      <div style={{ color: 'var(--danger)', fontWeight: 600, marginBottom: 6 }}>Erreur</div>
      <pre className="small" style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', margin: 0, fontFamily: 'ui-monospace, monospace' }}>{message}</pre>
      <div className="muted small" style={{ marginTop: 8 }}>Version {BUILD} · {navigator.userAgent}</div>
      <div className="row" style={{ marginTop: 12 }}>
        <button className="btn sm" onClick={() => location.reload()}>Recharger</button>
        {onClose && <button className="btn sm ghost" onClick={onClose}>Fermer</button>}
      </div>
    </div>
  )
}

const fmt = (e: unknown) => (e instanceof Error ? `${e.name}: ${e.message}\n${(e.stack ?? '').split('\n').slice(0, 4).join('\n')}` : String(e))

/** Erreurs hors rendu (clics, promesses) : affichées en haut de l'écran pour pouvoir être capturées. */
export function GlobalErrors() {
  const [msg, setMsg] = useState<string | null>(null)
  useEffect(() => {
    const onErr = (e: ErrorEvent) => setMsg(fmt(e.error ?? e.message))
    const onRej = (e: PromiseRejectionEvent) => setMsg(fmt(e.reason))
    window.addEventListener('error', onErr)
    window.addEventListener('unhandledrejection', onRej)
    return () => {
      window.removeEventListener('error', onErr)
      window.removeEventListener('unhandledrejection', onRej)
    }
  }, [])
  return msg ? <Report message={msg} onClose={() => setMsg(null)} /> : null
}

/** Erreurs de rendu : remplace l'écran au lieu d'une page blanche. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: unknown }> {
  state = { error: null as unknown }
  static getDerivedStateFromError(error: unknown) { return { error } }
  render() {
    return this.state.error ? <Report message={fmt(this.state.error)} /> : this.props.children
  }
}
