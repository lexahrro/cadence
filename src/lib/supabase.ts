// Client Supabase (sauvegarde en ligne). Chargé à la demande pour ne pas alourdir le démarrage.
// L'URL et la clé publishable sont publiques par conception : l'accès aux données est protégé
// par la connexion et les règles RLS (supabase/migrations/001_records.sql).
import { createClient } from '@supabase/supabase-js'

export const SUPABASE_URL = 'https://nndlmcqcemvcywxsdvfb.supabase.co'
const PUBLISHABLE_KEY = 'sb_publishable__nkE2d4bRZIthD5wpdj8fQ_rND4xsmF'

/** Aucune requête ne reste suspendue plus de 20 s (réseau mobile instable). */
const fetchWithTimeout: typeof fetch = (input, init) => {
  const timeout = AbortSignal.timeout(20000)
  const signal = init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout
  return fetch(input, { ...init, signal })
}

export const supabase = createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'cadence.auth' },
  global: { fetch: fetchWithTimeout },
})
