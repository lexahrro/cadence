// Lecture d'un fichier .slopes (export de l'app Slopes) : un zip qui contient Metadata.xml
// (résumé de l'activité + une ligne par descente/remontée). Tout se fait sur l'appareil.

export interface SlopesDay {
  /** Identifiant Slopes de l'activité (sert à ne pas compter deux fois le même fichier) */
  id: string
  date: string
  start: number
  end: number
  resort: string
  runs: number
  verticalM: number
  distanceKm: number
  topSpeedKmh: number
}

const u16 = (b: DataView, o: number) => b.getUint16(o, true)
const u32 = (b: DataView, o: number) => b.getUint32(o, true)

interface ZipEntry { name: string; read: () => Promise<Uint8Array> }

/** Liste les fichiers d'un zip (méthodes « stocké » et « deflate »). */
function readZip(bytes: Uint8Array): ZipEntry[] {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let eocd = -1
  for (let i = bytes.byteLength - 22; i >= Math.max(0, bytes.byteLength - 65557); i--) {
    if (u32(v, i) === 0x06054b50) { eocd = i; break }
  }
  if (eocd < 0) throw new Error('Ce fichier n’est pas un export Slopes (.slopes ou .zip).')
  let p = u32(v, eocd + 16)
  const count = u16(v, eocd + 10)
  const dec = new TextDecoder()
  const out: ZipEntry[] = []
  for (let n = 0; n < count && u32(v, p) === 0x02014b50; n++) {
    const method = u16(v, p + 10)
    const size = u32(v, p + 20)
    const nameLen = u16(v, p + 28)
    const local = u32(v, p + 42)
    const name = dec.decode(bytes.subarray(p + 46, p + 46 + nameLen))
    p += 46 + nameLen + u16(v, p + 30) + u16(v, p + 32)
    out.push({
      name,
      read: async () => {
        const start = local + 30 + u16(v, local + 26) + u16(v, local + 28)
        const data = bytes.subarray(start, start + size)
        if (method === 0) return data
        if (method !== 8) throw new Error('Compression du fichier non prise en charge.')
        const stream = new Blob([data as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
        return new Uint8Array(await new Response(stream).arrayBuffer())
      },
    })
  }
  return out
}

const attrs = (s: string) => Object.fromEntries([...s.matchAll(/(\w+)="([^"]*)"/g)].map((m) => [m[1], m[2]]))

/** "2025-12-19 10:46:42 +0100" → horodatage */
function parseTime(t: string) {
  const m = t.match(/^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2}) ([+-]\d{2})(\d{2})$/)
  return m ? Date.parse(`${m[1]}T${m[2]}${m[3]}:${m[4]}`) : NaN
}

/** Résumé d'une journée Slopes (mêmes règles que l'import de l'historique). */
export function parseSlopesMetadata(xml: string): SlopesDay {
  const head = xml.match(/<Activity\s([^>]*)>/)
  if (!head) throw new Error('Résumé Slopes introuvable dans le fichier.')
  const a = attrs(head[1])
  const actions = [...xml.matchAll(/<Action\s([^>]*?)\/?>/g)].map((m) => attrs(m[1]))
  const runs = actions.filter((x) => x.type === 'Run')
  const start = parseTime(a.start)
  let end = parseTime(a.end)
  if (!Number.isFinite(start)) throw new Error('Date de la journée illisible.')
  const date = a.start.slice(0, 10)
  // Enregistrement oublié jusqu'au lendemain : on s'arrête à la dernière action.
  if (!Number.isFinite(end) || a.end.slice(0, 10) !== date) {
    const ends = actions.map((x) => parseTime(x.end)).filter(Number.isFinite)
    end = ends.length ? Math.max(...ends) : start
  }
  const sum = (k: string) => runs.reduce((t, x) => t + (Number(x[k]) || 0), 0)
  return {
    id: a.identifier || `${date}T${a.start.slice(11, 19)}`,
    date,
    start,
    end,
    resort: a.locationName ?? '',
    runs: runs.length,
    verticalM: Math.round(sum('vertical')),
    distanceKm: Math.round(sum('distance') / 100) / 10,
    topSpeedKmh: Math.round(Math.max(0, ...runs.map((x) => Number(x.topSpeed) || 0)) * 36) / 10,
  }
}

/**
 * Lit un fichier partagé : une journée (.slopes) ou un zip qui en contient plusieurs
 * (export complet de Slopes). Renvoie les journées trouvées ; les fichiers illisibles sont comptés dans errors.
 */
export async function parseSlopesFile(file: Blob): Promise<{ days: SlopesDay[]; errors: number }> {
  return parseBytes(new Uint8Array(await file.arrayBuffer()), 0)
}

async function parseBytes(bytes: Uint8Array, depth: number): Promise<{ days: SlopesDay[]; errors: number }> {
  const entries = readZip(bytes)
  const meta = entries.find((e) => /(^|\/)Metadata\.xml$/i.test(e.name))
  if (meta) return { days: [parseSlopesMetadata(new TextDecoder().decode(await meta.read()))], errors: 0 }
  const inner = entries.filter((e) => /\.slopes$/i.test(e.name) && !/(^|\/)__MACOSX\//.test(e.name))
  if (!inner.length || depth > 1) throw new Error('Aucune journée Slopes dans ce fichier.')
  const res = { days: [] as SlopesDay[], errors: 0 }
  for (const e of inner) {
    try {
      const r = await parseBytes(await e.read(), depth + 1)
      res.days.push(...r.days)
      res.errors += r.errors
    } catch {
      res.errors++
    }
  }
  return res
}

// ---------- Fichiers reçus par le menu Partager ----------

/** Cache où le service worker (public/share-target.js) dépose les fichiers partagés. */
export const SHARE_CACHE = 'cadence-share'

/** Récupère puis efface les fichiers partagés en attente. */
export async function takeSharedFiles(): Promise<File[]> {
  if (!('caches' in window)) return []
  const cache = await caches.open(SHARE_CACHE)
  const files: File[] = []
  for (const req of await cache.keys()) {
    const res = await cache.match(req)
    if (res) files.push(new File([await res.blob()], decodeURIComponent(res.headers.get('x-name') ?? 'partage.slopes')))
    await cache.delete(req)
  }
  return files
}
