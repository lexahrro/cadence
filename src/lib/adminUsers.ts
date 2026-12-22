// Gestion des comptes (Alex uniquement) via la fonction Supabase supabase/functions/admin-users.

export interface AdminUser { id: string; email: string; firstName: string | null; lastSignInAt: string | null }

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const { supabase } = await import('./supabase') // à la demande, comme dans sync.ts
  const { data, error } = await supabase.functions.invoke('admin-users', { body })
  if (!error) return data as T
  const res = (error as { context?: unknown }).context
  if (!(res instanceof Response)) throw new Error('Serveur injoignable. Vérifie le réseau et réessaie.')
  const detail = await res.json().catch(() => null)
  if (detail?.error) throw new Error(detail.error)
  throw new Error(res.status === 404 ? "La fonction « admin-users » n'est pas encore en ligne dans Supabase." : `Erreur du serveur (HTTP ${res.status}).`)
}

export const listUsers = async () => (await call<{ users: AdminUser[] }>({ action: 'list' })).users
export const createUser = async (email: string, password: string, firstName: string) =>
  (await call<{ user: AdminUser }>({ action: 'create', email, password, firstName })).user
export const setUserPassword = async (id: string, password: string) =>
  (await call<{ user: AdminUser }>({ action: 'password', id, password })).user

/** Mot de passe provisoire facile à dicter : pas de caractères ambigus (0/o, 1/l/i). */
export function randomPassword() {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789' // 31 caractères
  const out: string[] = []
  while (out.length < 12) {
    const [b] = crypto.getRandomValues(new Uint8Array(1))
    if (b < 248) out.push(chars[b % 31]) // 248 = 8 × 31 : tirage uniforme
  }
  return out.join('').replace(/(.{4})(?=.)/g, '$1-')
}
