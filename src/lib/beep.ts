let ctx: AudioContext | null = null

/** Double bip de fin de repos. Muet si le navigateur bloque le son (aucun toucher depuis l'ouverture). */
export async function beep() {
  try {
    const asked = Date.now()
    ctx ??= new AudioContext()
    const c = ctx
    await c.resume()
    // resume() peut rester en attente jusqu'au prochain toucher : ne pas biper en retard
    if (Date.now() - asked > 1000) return void c.suspend()
    let last: OscillatorNode | null = null
    for (const delay of [0, 0.25]) {
      const t = c.currentTime + 0.05 + delay
      const osc = c.createOscillator()
      const gain = c.createGain()
      osc.frequency.value = 880
      gain.gain.setValueAtTime(0, t)
      gain.gain.linearRampToValueAtTime(0.5, t + 0.01)
      gain.gain.setValueAtTime(0.5, t + 0.13)
      gain.gain.linearRampToValueAtTime(0, t + 0.16)
      osc.connect(gain).connect(c.destination)
      osc.start(t)
      osc.stop(t + 0.17)
      last = osc
    }
    // Libère la sortie audio entre deux repos
    last!.onended = () => { c.suspend() }
  } catch { /* son indisponible : la vibration reste */ }
}
