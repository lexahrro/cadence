import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react'
import Sheet from './Sheet'

type Ask = (message: string, ok?: string) => Promise<boolean>
const Ctx = createContext<Ask>(async () => false)

/** Confirmation dans l'app (remplace window.confirm, peu fiable dans une PWA installée). */
export const useConfirm = () => useContext(Ctx)

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ message: string; ok: string } | null>(null)
  const resolver = useRef<(v: boolean) => void>(() => {})
  const ask = useCallback<Ask>((message, ok = 'Confirmer') => {
    resolver.current(false)
    setState({ message, ok })
    return new Promise((res) => (resolver.current = res))
  }, [])
  const done = (v: boolean) => {
    resolver.current(v)
    resolver.current = () => {}
    setState(null)
  }
  return (
    <Ctx.Provider value={ask}>
      {children}
      {state && (
        <Sheet title={state.message} onClose={() => done(false)}>
          <div className="grid2">
            <button className="btn" onClick={() => done(false)}>Annuler</button>
            <button className="btn primary" style={{ background: 'var(--danger)' }} onClick={() => done(true)}>{state.ok}</button>
          </div>
        </Sheet>
      )}
    </Ctx.Provider>
  )
}
