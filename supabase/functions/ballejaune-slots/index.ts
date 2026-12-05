// Relais Cadence → Balle Jaune : renvoie les créneaux libres d'un jour, en lecture seule.
// Secrets (supabase secrets set …) : BJ_USERNAME, BJ_PASSWORD, BJ_CLUB (ex. tclafrette), CADENCE_KEY.
// Déploiement : supabase functions deploy ballejaune-slots --no-verify-jwt
//   (l'accès est protégé par l'en-tête x-cadence-key, pas par le JWT Supabase).
//
// N'appelle QUE la page club, le formulaire de connexion et /reservation/day.
// Ne jamais appeler /reservation/switch, /booking/* (une simple requête GET /booking/cancel/... annule une résa).

import { DOMParser } from 'npm:linkedom@0.18.15'
import { hasPlanning, parseFreeSlots, parseGroups, parseLoginForm } from './parse.ts'

const BASE = 'https://ballejaune.com'
const UA = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36'
const ALLOWED_ORIGINS = ['https://lexahrro.github.io', 'http://localhost:5173', 'http://localhost:4173']

const env = (k: string) => {
  const v = Deno.env.get(k)
  if (!v) throw new Error(`Secret manquant : ${k}`)
  return v
}

// Cookies de session gardés tant que l'instance reste chaude (évite de se reconnecter à chaque appel).
let jar = new Map<string, string>()
const cookieHeader = () => [...jar].map(([k, v]) => `${k}=${v}`).join('; ')
const keep = (res: Response) => {
  for (const c of res.headers.getSetCookie()) {
    const [pair] = c.split(';')
    const i = pair.indexOf('=')
    if (i > 0) jar.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim())
  }
}

async function bj(path: string, init: RequestInit = {}, xhr = false): Promise<Response> {
  let url = new URL(path, BASE).toString()
  let opts: RequestInit = init
  for (let hop = 0; hop < 6; hop++) {
    const headers = new Headers(opts.headers)
    headers.set('User-Agent', UA)
    headers.set('Accept-Language', 'fr-FR,fr;q=0.9')
    if (jar.size) headers.set('Cookie', cookieHeader())
    if (xhr) headers.set('X-Requested-With', 'XMLHttpRequest')
    const res = await fetch(url, { ...opts, headers, redirect: 'manual' })
    keep(res)
    const loc = res.headers.get('location')
    if (res.status >= 300 && res.status < 400 && loc) {
      await res.body?.cancel()
      url = new URL(loc, url).toString()
      opts = { method: 'GET' }
      continue
    }
    return res
  }
  throw new Error('Trop de redirections')
}

const parse = (html: string) => new DOMParser().parseFromString(html, 'text/html') as unknown as Document

async function login() {
  jar = new Map()
  const club = env('BJ_CLUB')
  const page = await bj(`/club/${encodeURIComponent(club)}`)
  if (!page.ok) throw new Error(`Page club inaccessible (HTTP ${page.status})`)
  const form = parseLoginForm(parse(await page.text()))
  if (!form) throw new Error('Formulaire de connexion introuvable')
  const body = new URLSearchParams({
    ...form.fields,
    username: env('BJ_USERNAME'),
    password: env('BJ_PASSWORD'),
    cookie_enabled: '1',
    remember: '1',
  })
  const res = await bj(form.action, {
    method: 'POST',
    body,
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Origin: BASE, Referer: `${BASE}/club/${club}` },
  })
  await res.body?.cancel()
  if (res.status >= 400) throw new Error(`Connexion refusée (HTTP ${res.status})`)
}

async function day(offset: number, group: string) {
  const res = await bj(`/reservation/day?date=${offset}&group=${encodeURIComponent(group)}`, {}, true)
  if (!res.ok) return null
  const doc = parse(await res.text())
  return hasPlanning(doc) ? doc : null
}

function cors(origin: string | null) {
  const h: Record<string, string> = {
    'Access-Control-Allow-Headers': 'x-cadence-key, content-type',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    Vary: 'Origin',
  }
  if (origin && ALLOWED_ORIGINS.includes(origin)) h['Access-Control-Allow-Origin'] = origin
  return h
}

Deno.serve(async (req) => {
  const headers = cors(req.headers.get('origin'))
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers })
  const json = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), { status, headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' } })

  if (req.headers.get('x-cadence-key') !== Deno.env.get('CADENCE_KEY')) return json({ error: 'Clé invalide' }, 401)

  const q = new URL(req.url).searchParams
  const offset = Math.max(0, Math.min(14, Number(q.get('date') ?? 0) || 0))
  const group = q.get('group') ?? '-1'

  try {
    let doc = jar.size ? await day(offset, group) : null
    if (!doc) {
      await login()
      doc = await day(offset, group)
    }
    if (!doc) return json({ error: 'Planning indisponible après connexion (identifiants ou format du site ?)' }, 502)
    const date = new Date(Date.now() + offset * 86400000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' })
    return json({ date, groups: parseGroups(doc), slots: parseFreeSlots(doc) })
  } catch (e) {
    return json({ error: (e as Error).message }, 502)
  }
})
