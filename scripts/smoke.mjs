import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(__dirname, '..')
const PORT = 5291
const URL = `http://127.0.0.1:${PORT}/`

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
  server.stderr.on('data', (d) => {
    const s = String(d)
    if (s.includes('Error')) console.error(s)
  })
})

const errors = []
const browser = await chromium.launch({ headless: true, channel: 'chrome' }).catch(() => chromium.launch({ headless: true }))
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })

  await page.goto(URL, { waitUntil: 'networkidle' })
  await page.waitForSelector('#start-ride')

  // Launch auto-ride mode from Gwangmyeong (index 1) so we quickly enter 300 km/h HSR section
  await page.selectOption('#sel-start', '1')
  await page.click('#start-ride')
  await page.waitForSelector('#hud-speed')

  // Speed up simulation rate to verify 300 km/h physics & TVM-430
  await page.evaluate(() => {
    window.__ktx?.setRate(20)
  })
  await page.waitForTimeout(6000)

  const state = await page.evaluate(() => {
    const k = window.__ktx
    if (!k) return null
    return {
      phase: k.sim.phase,
      speedKmh: Math.round(k.sim.velocityKmh),
      positionKm: Number((k.sim.position / 1000).toFixed(2)),
      atcPermitted: k.sim.atc.permittedKmh,
      gradePermille: Number(k.sim.gradePermille.toFixed(1)),
      targetStation: k.sim.target.stop.name,
    }
  })

  console.log('Smoke test state:', state)
  if (!state || state.speedKmh < 120) {
    throw new Error(`Expected KTX to accelerate to high speed, got: ${JSON.stringify(state)}`)
  }
  if (errors.length > 0) {
    throw new Error(`Console/page errors detected:\n${errors.join('\n')}`)
  }
  console.log('KTX Simulator smoke test PASSED!')
} finally {
  await browser.close()
  server.kill('SIGTERM')
}
