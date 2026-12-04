// Génère les icônes PNG de la PWA à partir d'un SVG (nécessite Playwright).
import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'

const out = (f) => fileURLToPath(new URL(`../public/${f}`, import.meta.url))
const svg = (pad) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#0E1114"/><g transform="translate(${pad} ${pad}) scale(${(64 - 2 * pad) / 64})"><path d="M12 36h9l5-12 8 22 6-14 3 4h9" fill="none" stroke="#85CED1" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></g></svg>`
const jobs = [
  ['icon-192.png', 192, 0],
  ['icon-512.png', 512, 0],
  ['icon-maskable-512.png', 512, 10],
  ['apple-touch-icon.png', 180, 4],
]
const browser = await chromium.launch()
const page = await browser.newPage()
for (const [file, size, pad] of jobs) {
  await page.setViewportSize({ width: size, height: size })
  await page.setContent(`<style>*{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg(pad)}`)
  await page.screenshot({ path: out(file) })
}
await browser.close()
