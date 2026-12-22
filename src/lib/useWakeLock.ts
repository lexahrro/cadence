import { useEffect } from 'react'

/** Garde l'écran allumé tant que `active` est vrai et que l'app est affichée. */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    let stopped = false
    const request = async () => {
      if (document.visibilityState !== 'visible') return
      try {
        const l = await navigator.wakeLock.request('screen')
        if (stopped) l.release()
        else lock = l
      } catch { /* refusé, ex. économie d'énergie : l'écran s'éteint normalement */ }
    }
    request()
    // Android relâche le verrou quand l'app passe en arrière-plan
    document.addEventListener('visibilitychange', request)
    return () => {
      stopped = true
      document.removeEventListener('visibilitychange', request)
      lock?.release()
    }
  }, [active])
}
