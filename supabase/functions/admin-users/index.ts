// Gestion des comptes Cadence par Alex : liste, création, nouveau mot de passe.
// Aucun secret à ajouter : Supabase fournit l'URL et la clé secrète aux fonctions.
// Déploiement : supabase functions deploy admin-users --no-verify-jwt
//   (la fonction vérifie elle-même la session et n'accepte que le compte ADMIN_ID).
// Les inscriptions publiques restent fermées : seule cette fonction crée des comptes.

import { createClient, type User } from 'npm:@supabase/supabase-js@2'

/** Compte d'Alex (même identifiant que BJ_OWNER dans src/data/sync.ts). */
const ADMIN_ID = '37bad6d8-9db4-43f7-a6a3-0233ec6529ef'
const MIN_PASSWORD = 8

const secretKey = () => {
  const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}')
  return keys.default ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
}

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info, x-supabase-api-version',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json; charset=utf-8',
}
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers })

const summary = (u: User) => ({
  id: u.id,
  email: u.email ?? '',
  firstName: u.user_metadata?.first_name ?? null,
  lastSignInAt: u.last_sign_in_at ?? null,
})

function frError(message: string) {
  if (/already (been )?registered|already exists/i.test(message)) return 'Un compte existe déjà avec cet e-mail.'
  if (/invalid format|validate email/i.test(message)) return 'Adresse e-mail invalide.'
  if (/weak|easy to guess|at least/i.test(message)) return 'Mot de passe trop simple, choisis-en un autre.'
  return message
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers })
  if (req.method !== 'POST') return json({ error: 'Méthode non autorisée' }, 405)
  try {
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, secretKey(), {
      auth: { persistSession: false, autoRefreshToken: false },
    })

    const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? ''
    const { data: caller } = token ? await sb.auth.getUser(token) : { data: { user: null } }
    if (!caller.user) return json({ error: 'Session expirée : reconnecte-toi.' }, 401)
    if (caller.user.id !== ADMIN_ID) return json({ error: 'Réservé à Alex.' }, 403)

    const body = await req.json().catch(() => ({}))
    const password = typeof body.password === 'string' ? body.password : ''

    if (body.action === 'list') {
      const { data, error } = await sb.auth.admin.listUsers({ page: 1, perPage: 200 })
      if (error) return json({ error: frError(error.message) }, 400)
      return json({ users: data.users.map(summary) })
    }

    if (body.action !== 'create' && body.action !== 'password') return json({ error: 'Action inconnue' }, 400)
    if (password.length < MIN_PASSWORD) return json({ error: `Mot de passe trop court (${MIN_PASSWORD} caractères minimum).` }, 400)

    if (body.action === 'create') {
      const email = typeof body.email === 'string' ? body.email.trim() : ''
      const firstName = typeof body.firstName === 'string' ? body.firstName.trim() : ''
      if (!email.includes('@')) return json({ error: 'Adresse e-mail invalide.' }, 400)
      const { data, error } = await sb.auth.admin.createUser({
        email,
        password,
        email_confirm: true, // pas d'envoi d'e-mail : le compte est utilisable tout de suite
        user_metadata: { first_name: firstName || null },
      })
      if (error) return json({ error: frError(error.message) }, 400)
      return json({ user: summary(data.user) })
    }

    // Alex change le sien dans Réglages → Compte.
    if (typeof body.id !== 'string' || body.id === ADMIN_ID) return json({ error: 'Compte invalide' }, 400)
    const { data, error } = await sb.auth.admin.updateUserById(body.id, { password })
    if (error) return json({ error: frError(error.message) }, 400)
    return json({ user: summary(data.user) })
  } catch (e) {
    console.error(e)
    return json({ error: 'Erreur du serveur, réessaie.' }, 500)
  }
})
