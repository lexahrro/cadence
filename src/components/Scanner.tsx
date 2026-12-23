import { useEffect, useRef, useState } from 'react'
import { validBarcode } from '../lib/food'
import Sheet from './Sheet'

interface Detector { detect(src: HTMLVideoElement): Promise<{ rawValue: string }[]> }
const FORMATS = ['ean_13', 'ean_8', 'upc_a'] as const

/** Lecteur du navigateur (Android), sinon version embarquée (iPhone), chargée seulement dans ce cas. */
async function createDetector(): Promise<Detector> {
  const Native = (window as any).BarcodeDetector
  if (Native) {
    try {
      if ((await Native.getSupportedFormats()).includes('ean_13')) return new Native({ formats: [...FORMATS] })
    } catch { /* lecteur présent mais inutilisable */ }
  }
  const [{ BarcodeDetector, prepareZXingModule }, wasm] = await Promise.all([
    import('barcode-detector/ponyfill'),
    import('zxing-wasm/reader/zxing_reader.wasm?url'),
  ])
  prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasm.default : prefix + path) } })
  return new BarcodeDetector({ formats: [...FORMATS] })
}

const cameraError = (e: unknown) => {
  const n = (e as Error)?.name
  if (n === 'NotAllowedError') return 'Caméra refusée. Autorise-la pour Cadence dans les réglages du navigateur, ou saisis le numéro.'
  if (n === 'NotFoundError') return 'Aucune caméra trouvée. Saisis le numéro.'
  return 'Caméra indisponible. Saisis le numéro.'
}

/** Scan d'un code-barres, avec saisie du numéro en secours. */
export default function Scanner({ onCode, onClose }: { onCode: (code: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const found = useRef(onCode)
  found.current = onCode
  const [error, setError] = useState('')
  const [text, setText] = useState('')
  const code = text.replace(/\s/g, '')

  useEffect(() => {
    let stream: MediaStream | undefined
    let timer: ReturnType<typeof setTimeout>
    let stop = false
    void (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error()
        const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } }, audio: false })
        if (stop) return s.getTracks().forEach((t) => t.stop())
        stream = s
        const v = video.current!
        v.srcObject = s
        await v.play()
        const detector = await createDetector()
        const tick = async () => {
          if (stop) return
          const list = v.readyState >= 2 ? await detector.detect(v).catch(() => []) : []
          if (stop) return
          const hit = list.find((b) => validBarcode(b.rawValue))
          if (hit) {
            stop = true
            navigator.vibrate?.(60)
            found.current(hit.rawValue)
          } else timer = setTimeout(tick, 150)
        }
        void tick()
      } catch (e) {
        if (!stop) setError(cameraError(e))
      }
    })()
    return () => {
      stop = true
      clearTimeout(timer)
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [])

  return (
    <Sheet title="Scanner un code-barres" onClose={onClose}>
      {error ? <p className="notice small" style={{ marginTop: 0 }}>{error}</p> : (
        <div className="scanner"><video ref={video} muted playsInline /><i /></div>
      )}
      <form className="row" style={{ marginTop: 14, alignItems: 'flex-end' }} onSubmit={(e) => { e.preventDefault(); if (validBarcode(code)) onCode(code) }}>
        <label className="field grow">
          <span>Ou saisis le numéro</span>
          <input className="input num" inputMode="numeric" placeholder="3017620422003" value={text} onChange={(e) => setText(e.target.value)} />
        </label>
        <button className="btn primary" disabled={!validBarcode(code)}>Chercher</button>
      </form>
      {code.length >= 13 && !validBarcode(code) && <p className="err">Numéro à vérifier.</p>}
      <button className="btn ghost block" style={{ marginTop: 8 }} onClick={onClose}>Fermer</button>
    </Sheet>
  )
}
