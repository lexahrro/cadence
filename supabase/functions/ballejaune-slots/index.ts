// Relais Cadence → Balle Jaune : créneaux libres du jour, liste des membres, réservation.
// Secrets (supabase secrets set …) : BJ_USERNAME, BJ_PASSWORD, BJ_CLUB (ex. tclafrette), CADENCE_KEY.
// Déploiement : supabase functions deploy ballejaune-slots --no-verify-jwt
//   (l'accès est protégé par l'en-tête x-cadence-key, pas par le JWT Supabase).
//
// Appels autorisés : page club, connexion, /reservation/day, /reservation/switch (ouvre le formulaire),
// /reservation/switch/get-members (liste), /reservation/process avec action_type=create (réserve),
// /account/bookings-logs/index (mes réservations, historique) et /booking/cancel (annule, uniquement via action=cancel,
// pour une réservation à venir de la liste, après confirmation dans Cadence).
// Ne JAMAIS appeler /reservation/switch/users-favorites (un GET bascule un favori).
// Une réservation n'est jamais relancée automatiquement (risque de doublon).

import { DOMParser } from 'npm:linkedom@0.18.15'

// ---------- Lecture du HTML Balle Jaune (à ajuster si le site change) ----------

interface Slot {
  court: string
  courtId: string
  start: string // "HH:MM"
  end: string
  startMin: number
  duration: number
}

const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

/** Créneaux libres et réservables (ni passés, ni désactivés), triés par heure puis terrain. */
function parseFreeSlots(doc: Document): Slot[] {
  const out: Slot[] = []
  for (const table of Array.from(doc.querySelectorAll('table.schedule-table-slots'))) {
    const courtId = table.getAttribute('data-schedule') ?? ''
    const container = table.closest('.schedule-container')
    const court = container?.querySelector('.schedule-header-name .media-body')?.textContent?.replace(/\s+/g, ' ').trim() || `Terrain ${courtId}`
    for (const a of Array.from(table.querySelectorAll('a.slot.slot-free'))) {
      const cls = a.getAttribute('class') ?? ''
      if (/\bslot-(disabled|expired)\b/.test(cls)) continue
      const startMin = Number(a.getAttribute('data-timestart'))
      const duration = Number(a.getAttribute('data-duration'))
      if (!Number.isFinite(startMin) || !Number.isFinite(duration) || duration <= 0) continue
      out.push({ court, courtId, startMin, duration, start: hhmm(startMin), end: hhmm(startMin + duration) })
    }
  }
  return out.sort((x, y) => x.startMin - y.startMin || x.court.localeCompare(y.court, 'fr', { numeric: true }))
}

/** Le HTML contient-il un planning ? (sinon : session expirée / page de connexion). */
const hasPlanning = (doc: Document) => doc.querySelector('table.schedule-table-slots') != null

/** Groupes de terrains proposés par le club (Tennis Extérieur, Intérieur, Padel…). */
function parseGroups(doc: Document): { id: string; name: string }[] {
  const seen = new Map<string, string>()
  for (const a of Array.from(doc.querySelectorAll('a[data-schedule-group-id]'))) {
    const id = a.getAttribute('data-schedule-group-id') ?? ''
    if (!id || id === '0' || seen.has(id)) continue
    const name = a.querySelector('.hidden-phone')?.textContent?.trim() || a.textContent?.replace(/\s+/g, ' ').trim() || id
    seen.set(id, name)
  }
  return [...seen].map(([id, name]) => ({ id, name }))
}

/** Champs du formulaire de connexion de la page club (club_id + jeton CSRF). */
function parseLoginForm(doc: Document): { action: string; fields: Record<string, string> } | null {
  const form = Array.from(doc.querySelectorAll('form')).find((f) => (f.getAttribute('action') ?? '').includes('/auth/login'))
  if (!form) return null
  const fields: Record<string, string> = {}
  for (const i of Array.from(form.querySelectorAll('input[type="hidden"]'))) {
    const n = i.getAttribute('name')
    if (n) fields[n] = i.getAttribute('value') ?? ''
  }
  return { action: form.getAttribute('action') ?? '', fields }
}


/** Membres (partenaires possibles) d'une page de /reservation/switch/get-members. */
function parseMembers(doc: Document): { id: string; name: string }[] {
  const out: { id: string; name: string }[] = []
  for (const tr of Array.from(doc.querySelectorAll('tr[data-rowid]'))) {
    const id = tr.getAttribute('data-rowid') ?? ''
    const name = tr.querySelector('.reservation-users-list-fullname')?.textContent?.replace(/\s+/g, ' ').trim()
    if (/^\d+$/.test(id) && name) out.push({ id, name })
  }
  return out
}

/** Réservations à venir de /account/bookings-logs/index (lignes dont le statut n'est ni « Annulée » ni « Terminée »). */
function parseMyBookings(doc: Document): { id: string; court: string; when: string; players: string }[] {
  const out: { id: string; court: string; when: string; players: string }[] = []
  for (const tr of Array.from(doc.querySelectorAll('tr[data-rowid]'))) {
    const id = tr.getAttribute('data-rowid') ?? ''
    const td = Array.from(tr.children).map((c) => c.textContent?.replace(/\s+/g, ' ').trim() ?? '')
    const status = tr.children[3]?.querySelector('.badge')?.textContent?.replace(/\s+/g, ' ').trim() ?? td[3] ?? ''
    if (!/^\d+$/.test(id) || td.length < 4 || /annul|termin/i.test(status)) continue
    out.push({ id, players: td[0], court: td[1], when: td[2] })
  }
  return out
}

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']

/** Séances terminées de /account/bookings-logs/index, avec date ISO et partenaires (sans le titulaire du compte). */
function parseHistory(doc: Document, myName = ''): { id: string; date: string; start: string; end: string; durationMin: number; court: string; partners: string[] }[] {
  const rows: { id: string; date: string; start: string; end: string; durationMin: number; court: string; players: string[] }[] = []
  for (const tr of Array.from(doc.querySelectorAll('tr[data-rowid]'))) {
    const id = tr.getAttribute('data-rowid') ?? ''
    const cells = Array.from(tr.children)
    const status = cells[3]?.querySelector('.badge')?.textContent?.replace(/\s+/g, ' ').trim() ?? ''
    if (!/^\d+$/.test(id) || !/termin/i.test(status)) continue
    const when = cells[2]?.textContent?.replace(/\s+/g, ' ').trim() ?? ''
    const m = when.match(/(\d{1,2}) (\S+) (\d{4}) (\d{2}):(\d{2}) - (\d{2}):(\d{2})/)
    const month = m ? MONTHS.indexOf(m[2].toLowerCase()) + 1 : 0
    if (!m || !month) continue
    const pad = (n: number | string) => String(n).padStart(2, '0')
    const durationMin = (Number(m[6]) * 60 + Number(m[7])) - (Number(m[4]) * 60 + Number(m[5]))
    const players = Array.from(cells[0]?.querySelectorAll('.media-body') ?? []).map((e) => e.textContent?.replace(/\s+/g, ' ').trim() ?? '').filter(Boolean)
    rows.push({ id, date: `${m[3]}-${pad(month)}-${pad(m[1])}`, start: `${m[4]}:${m[5]}`, end: `${m[6]}:${m[7]}`, durationMin: durationMin > 0 ? durationMin : 60, court: cells[1]?.textContent?.replace(/\s+/g, ' ').trim() ?? '', players })
  }
  // Titulaire du compte : « Alexandre Herrero » dans l'en-tête, « HERRERO Alexandre » dans la liste → mêmes mots.
  const key = (n: string) => n.toLowerCase().split(/[\s-]+/).filter(Boolean).sort().join(' ')
  const me = myName ? key(myName) : ''
  return rows.map(({ players, ...r }) => ({ ...r, partners: players.filter((n) => key(n) !== me) }))
}

/** Nom du titulaire du compte, affiché dans l'en-tête des pages connectées. */
function parseMyName(doc: Document): string {
  return doc.querySelector('span.hidden-phone.hidden-tablet.text-ellipsis.inline-block')?.textContent?.replace(/\s+/g, ' ').trim() ?? ''
}

/** Champs du formulaire de réservation tels qu'un navigateur les enverrait (cases non cochées exclues). */
function serializeBookingForm(doc: Document): [string, string][] | null {
  const form = doc.querySelector('form#reservation-form')
  if (!form) return null
  const out: [string, string][] = []
  for (const el of Array.from(form.querySelectorAll('input[name], select[name], textarea[name]'))) {
    const name = el.getAttribute('name')!
    const tag = el.tagName.toLowerCase()
    const type = (el.getAttribute('type') ?? '').toLowerCase()
    if (tag === 'select') {
      const opt = el.querySelector('option[selected]') ?? el.querySelector('option')
      out.push([name, opt?.getAttribute('value') ?? opt?.textContent ?? ''])
    } else if (tag === 'textarea') {
      out.push([name, el.textContent ?? ''])
    } else if (type === 'checkbox' || type === 'radio') {
      if (el.hasAttribute('checked')) out.push([name, el.getAttribute('value') ?? 'on'])
    } else if (type !== 'submit' && type !== 'button') {
      out.push([name, el.getAttribute('value') ?? ''])
    }
  }
  return out
}

// deno-lint-ignore no-explicit-any
const alertText = (a: any) => [a.title, a.html && stripHtml(String(a.html)), a.text].filter(Boolean).join(' — ')
const stripHtml = (s: string) => s.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()

// ---------- Relais ----------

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
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    Vary: 'Origin',
  }
  if (origin && ALLOWED_ORIGINS.includes(origin)) h['Access-Control-Allow-Origin'] = origin
  return h
}

const int = (v: unknown, min: number, max: number) => {
  const n = Number(v)
  if (!Number.isInteger(n) || n < min || n > max) throw new BadRequest()
  return n
}
class BadRequest extends Error {
  constructor() { super('Paramètres invalides') }
}

/** Exécute `fn` avec une session ; se reconnecte une fois si elle renvoie null (session expirée). */
async function withSession<T>(fn: () => Promise<T | null>): Promise<T | null> {
  if (jar.size) {
    const r = await fn()
    if (r != null) return r
  }
  await login()
  return fn()
}

async function slots(q: URLSearchParams) {
  const offset = int(q.get('date') ?? 0, 0, 14)
  const group = q.get('group') ?? '-1'
  if (!/^-?\d+$/.test(group)) throw new BadRequest()
  const doc = await withSession(() => day(offset, group))
  if (!doc) return { status: 502, body: { error: 'Planning indisponible après connexion (identifiants ou format du site ?)' } }
  const date = new Date(Date.now() + offset * 86400000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' })
  return { status: 200, body: { date, groups: parseGroups(doc), slots: parseFreeSlots(doc) } }
}

type SlotRef = { date: number; schedule: number; timestart: number; duration: number }
const slotRef = (o: Record<string, unknown>): SlotRef => ({
  date: int(o.date, 0, 14),
  schedule: int(o.schedule, 1, 1e9),
  timestart: int(o.timestart, 0, 1439),
  duration: int(o.duration, 1, 600),
})
const slotParams = (s: SlotRef) => ({ date: String(s.date), schedule: String(s.schedule), timestart: String(s.timestart), duration: String(s.duration), row: '' })

// Liste des membres gardée tant que l'instance est chaude (elle change rarement).
let membersCache: { at: number; list: { id: string; name: string }[] } | null = null

async function members(q: URLSearchParams) {
  if (membersCache && Date.now() - membersCache.at < 6 * 3600_000) return { status: 200, body: { members: membersCache.list } }
  const s = slotRef(Object.fromEntries(q))
  const page = async (p: number) => {
    const res = await bj(`/reservation/switch/get-members?${new URLSearchParams({ page: String(p), ajaxtable: 'true', ...slotParams(s) })}`, {}, true)
    if (!res.ok || !(res.headers.get('content-type') ?? '').includes('json')) return null
    const j = await res.json()
    return { list: parseMembers(parse(`<table><tbody>${j.items ?? ''}</tbody></table>`)), last: Number(j.paginator?.last ?? 1) }
  }
  const first = await withSession(() => page(1))
  if (!first) return { status: 502, body: { error: 'Liste des membres indisponible' } }
  const list = [...first.list]
  for (let p = 2; p <= Math.min(first.last, 20); p++) list.push(...((await page(p))?.list ?? []))
  const seen = new Set<string>()
  const uniq = list.filter((m) => !seen.has(m.id) && seen.add(m.id)).sort((a, b) => a.name.localeCompare(b.name, 'fr'))
  membersCache = { at: Date.now(), list: uniq }
  return { status: 200, body: { members: uniq } }
}

async function book(body: Record<string, unknown>) {
  const s = slotRef(body)
  const partner = String(int(body.partner, 1, 1e12))
  // 1. Ouvre le formulaire (lecture seule) : jeton CSRF et champs par défaut. Peut être relancé après reconnexion.
  //    Si la résa est impossible (quota atteint…), Balle Jaune répond ici en JSON avec success:false.
  const opened = await withSession(async (): Promise<{ fields: [string, string][] } | { refused: string } | null> => {
    const res = await bj('/reservation/switch', {
      method: 'POST',
      body: new URLSearchParams(slotParams(s)),
      headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
    }, true)
    if (!res.ok) return null
    if ((res.headers.get('content-type') ?? '').includes('json')) {
      const j = await res.json().catch(() => null)
      return j && j.success === false && j.alert ? { refused: alertText(j.alert) || 'Réservation impossible.' } : null
    }
    const f = serializeBookingForm(parse(await res.text()))
    return f && f.some(([k]) => k === 'csrf_reservation') ? { fields: f } : null
  })
  if (!opened) return { status: 409, body: { ok: false, message: 'Créneau indisponible ou formulaire introuvable.' } }
  if ('refused' in opened) return { status: 200, body: { ok: false, message: opened.refused } }
  const fields = opened.fields
  // 2. Valide (une seule fois, jamais relancé).
  const form = new URLSearchParams(fields.filter(([k]) => !['action_type', 'choice', 'with_member[]'].includes(k)))
  form.set('action_type', 'create')
  form.set('choice', 'with_member')
  form.append('with_member[]', partner)
  const res = await bj('/reservation/process', {
    method: 'POST',
    body: form,
    headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
  }, true)
  const j = await res.json().catch(() => null)
  if (!j) return { status: 502, body: { ok: false, message: `Réponse inattendue de Balle Jaune (HTTP ${res.status}). Vérifie sur Balle Jaune avant de réessayer.` } }
  const message = alertText(j.alert ?? {}) || (j.success ? 'Réservation ajoutée' : 'Réservation refusée')
  const formErrors = j.form_errors ? stripHtml(JSON.stringify(j.form_errors).replace(/[{}\[\]"]/g, ' ')) : ''
  return { status: 200, body: { ok: j.success === true, message: formErrors ? `${message} (${formErrors})` : message } }
}

async function myBookings() {
  const list = await withSession(async () => {
    const res = await bj('/account/bookings-logs/index?page=1&ajaxtable=true', {}, true)
    if (!res.ok || !(res.headers.get('content-type') ?? '').includes('json')) return null
    const j = await res.json()
    return parseMyBookings(parse(`<table><tbody>${j.items ?? ''}</tbody></table>`))
  })
  if (!list) return { status: 502, body: { error: 'Réservations indisponibles' } }
  return { status: 200, body: { bookings: list } }
}

async function history() {
  const list = await withSession(async () => {
    // datetype=last12month : période par défaut de Balle Jaune (le filtre est mémorisé côté serveur).
    const res = await bj('/account/bookings-logs/index?page=1&ajaxtable=true&datetype=last12month', {}, true)
    if (!res.ok || !(res.headers.get('content-type') ?? '').includes('json')) return null
    const j = await res.json()
    const page = await bj('/reservation/')
    const myName = page.ok ? parseMyName(parse(await page.text())) : ''
    return parseHistory(parse(`<table><tbody>${j.items ?? ''}</tbody></table>`), myName)
  })
  if (!list) return { status: 502, body: { error: 'Historique indisponible' } }
  return { status: 200, body: { sessions: list } }
}

// Passages en salle Wellpass (pas d'API) : liste saisie par Alex dans le secret WELLPASS_CSV,
// une entrée par ligne ou séparée par « ; » : « AAAA-MM-JJ,HH:MM,Salle » (en-tête et guillemets tolérés).
function wellpass() {
  const raw = Deno.env.get('WELLPASS_CSV') ?? ''
  const re = /(\d{4}-\d{2}-\d{2})[\s,;T]+(\d{1,2}:\d{2})[\s,]+"?([^;\n\r"]+)"?/g
  const sessions = [...raw.matchAll(re)].map((m) => ({ date: m[1], time: m[2].padStart(5, '0'), gym: m[3].trim() }))
  return { status: 200, body: { sessions } }
}

// Séances de tennis hors Balle Jaune actuel (ex. autre club, août 2026) : secret TENNIS_CSV,
// une entrée par ligne ou séparée par « ; » : « AAAA-MM-JJ,HH:MM,durée en min,Note ».
function tennisExtra() {
  const raw = Deno.env.get('TENNIS_CSV') ?? ''
  const re = /(\d{4}-\d{2}-\d{2})[\s,T]+(\d{1,2}:\d{2})[\s,]+(\d{1,3})[\s,]+"?([^;\n\r"]*)"?/g
  const sessions = [...raw.matchAll(re)].map((m) => ({ date: m[1], time: m[2].padStart(5, '0'), durationMin: Number(m[3]), note: m[4].trim() }))
  return { status: 200, body: { sessions } }
}

// Journées de ski (résumés de l'export Slopes, pas d'API) : secret SKI_CSV, une entrée par ligne
// ou séparée par « ; » : « AAAA-MM-JJ,HH:MM,durée min,descentes,dénivelé m,distance km,vitesse max km/h,Station ».
function ski() {
  const raw = Deno.env.get('SKI_CSV') ?? ''
  const n = '(\\d+(?:\\.\\d+)?)'
  const re = new RegExp(`(\\d{4}-\\d{2}-\\d{2})[\\s,T]+(\\d{1,2}:\\d{2})${`[\\s,]+${n}`.repeat(5)}[\\s,]+"?([^;\\n\\r"]*)"?`, 'g')
  const sessions = [...raw.matchAll(re)].map((m) => ({
    date: m[1],
    time: m[2].padStart(5, '0'),
    durationMin: Number(m[3]),
    runs: Number(m[4]),
    verticalM: Number(m[5]),
    distanceKm: Number(m[6]),
    topSpeedKmh: Number(m[7]),
    resort: m[8].trim(),
  }))
  return { status: 200, body: { sessions } }
}

async function cancel(body: Record<string, unknown>) {
  const id = String(int(body.id, 1, 1e12))
  // Sécurité : n'annule qu'une réservation à venir de ma liste.
  const mine = await myBookings()
  const bookings = (mine.body as { bookings?: { id: string }[] }).bookings
  if (!bookings) return mine
  if (!bookings.some((b) => b.id === id)) return { status: 404, body: { ok: false, message: 'Réservation introuvable ou déjà passée/annulée.' } }
  // 1. Demande d'annulation : Balle Jaune répond par une demande de confirmation (rien n'est annulé ici).
  const ask = await bj(`/booking/cancel/rowid/${id}?context=user`, {}, true)
  const a = await ask.json().catch(() => null)
  const confirm = a?.alert
  if (!a?.success || !confirm?._confirm || confirm._confirm_url !== '/booking/cancel' || String(confirm._confirm_params?.rowid) !== id) {
    return { status: 200, body: { ok: false, message: (a?.alert && alertText(a.alert)) || 'Annulation refusée par Balle Jaune.' } }
  }
  // 2. Confirmation (une seule fois).
  const params = new URLSearchParams(Object.entries(confirm._confirm_params as Record<string, unknown>).map(([k, v]) => [k, String(v)]))
  const res = await bj('/booking/cancel', {
    method: 'POST',
    body: params,
    headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
  }, true)
  const j = await res.json().catch(() => null)
  if (!j) return { status: 502, body: { ok: false, message: `Réponse inattendue (HTTP ${res.status}). Vérifie sur Balle Jaune.` } }
  return { status: 200, body: { ok: j.success === true, message: (j.alert && alertText(j.alert)) || (j.success ? 'Réservation annulée' : 'Annulation refusée') } }
}

Deno.serve(async (req) => {
  const headers = cors(req.headers.get('origin'))
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers })
  const json = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), { status, headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' } })

  const key = Deno.env.get('CADENCE_KEY')
  if (!key || req.headers.get('x-cadence-key') !== key) return json({ error: 'Clé invalide' }, 401)

  const q = new URL(req.url).searchParams
  const action = q.get('action') ?? 'slots'
  try {
    let r: { status: number; body: unknown }
    if (action === 'slots') r = await slots(q)
    else if (action === 'members') r = await members(q)
    else if (action === 'book' && req.method === 'POST') r = await book(await req.json().catch(() => ({})))
    else if (action === 'mine') r = await myBookings()
    else if (action === 'history') r = await history()
    else if (action === 'wellpass') r = wellpass()
    else if (action === 'tennis-extra') r = tennisExtra()
    else if (action === 'ski') r = ski()
    else if (action === 'cancel' && req.method === 'POST') r = await cancel(await req.json().catch(() => ({})))
    else return json({ error: 'Action inconnue' }, 400)
    return json(r.body, r.status)
  } catch (e) {
    if (e instanceof BadRequest) return json({ error: e.message }, 400)
    return json({ error: (e as Error).message }, 502)
  }
})
