import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(__dirname, '..')
const OUT_DIR = resolve(ROOT, 'screenshots')
const PORT = 5292
const URL = `http://127.0.0.1:${PORT}/`

await mkdir(OUT_DIR, { recursive: true })

const server = spawn('npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], {
  cwd: ROOT,
  stdio: 'pipe',
})

await new Promise((res, rej) => {
  const timer = setTimeout(() => rej(new Error('Preview server timeout')), 10000)
  server.stdout.on('data', (d) => {
    if (String(d).includes(String(PORT))) {
      clearTimeout(timer)
      res()
    }
  })
})

const browser = await chromium.launch({ headless: true, channel: 'chrome' }).catch(() => chromium.launch({ headless: true }))
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.goto(URL, { waitUntil: 'networkidle' })
  await page.waitForSelector('#start-ride')

  // Start at Seoul Station (index 0) in ride mode so it departs into Seoul urban corridor
  await page.click('#start-ride')
  await page.waitForSelector('#hud-speed')
  await page.waitForTimeout(1000)

  const views = [
    ['cab', '01_cab_station.png'],
    ['passenger', '02_passenger.png'],
    ['window', '03_window.png'],
    ['exterior', '04_exterior.png'],
    ['front', '05_front.png'],
  ]

  for (const [mode, file] of views) {
    await page.evaluate((m) => window.__ktx?.world.setCameraMode(m), mode)
    await page.waitForTimeout(400)
    await page.screenshot({ path: resolve(OUT_DIR, file) })
    console.log('Captured', file)
  }

  // Also jump to HSR open viaduct cruising section (52 km mark) at 285 km/h to verify high-speed scenery!
  await page.evaluate(() => {
    const k = window.__ktx
    if (!k) return
    k.sim.current = k.sim.calls[1]
    k.sim.target = k.sim.calls[2]
    k.sim.position = 52000
    k.sim.speed = 285 / 3.6
    k.sim.phase = 'driving'
    k.sim.notch = 3
    k.world.setCameraMode('cab')
  })
  await page.waitForTimeout(500)
  await page.screenshot({ path: resolve(OUT_DIR, '06_cab_hsr_285kmh.png') })
  console.log('Captured 06_cab_hsr_285kmh.png')
} finally {
  await browser.close()
  server.kill('SIGTERM')
}
