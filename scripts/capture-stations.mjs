import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(__dirname, '..')
const OUT_DIR = resolve(ROOT, 'screenshots')
const PORT = 5293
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
  await page.waitForSelector('#start-drive')
  await page.waitForTimeout(700)

  // 1) New metro2-style Launcher Screen
  await page.screenshot({ path: resolve(OUT_DIR, '00_launcher.png') })
  console.log('Captured 00_launcher.png')

  // Launch manual drive at Seoul Station (doors open, stopped)
  await page.click('#start-drive')
  await page.waitForSelector('#hud-speed')
  await page.waitForTimeout(1500)

  // 2) All 4 KTX Stations in exterior view
  const stationFiles = [
    [0, 'station_01_seoul.png'],
    [1, 'station_02_gwangmyeong.png'],
    [2, 'station_03_cheonan.png'],
    [3, 'station_04_osong.png'],
  ]
  for (const [idx, file] of stationFiles) {
    await page.evaluate((i) => {
      const k = window.__ktx
      if (!k) return
      const st = k.sim.course.stations[i]
      k.sim.position = st.d
      k.sim.speed = 0
      k.sim.phase = 'open'
      k.sim.doors = 1
      k.world.setCameraMode('exterior')
    }, idx)
    await page.waitForTimeout(600)
    await page.screenshot({ path: resolve(OUT_DIR, file) })
    console.log('Captured', file)
  }

  // 3) 1st-person Platform Walking View at Seoul Station (looking along platform at KTX, Storyway, GLB passengers!)
  await page.evaluate(() => {
    const k = window.__ktx
    if (!k) return
    k.sim.position = k.sim.course.stations[0].d
    k.sim.speed = 0
    k.sim.phase = 'open'
    k.sim.doors = 1
    k.world.togglePlatformWalk()
  })
  await page.waitForTimeout(600)
  await page.screenshot({ path: resolve(OUT_DIR, 'station_05_platform_walk.png') })
  console.log('Captured station_05_platform_walk.png')
} finally {
  await browser.close()
  server.kill('SIGTERM')
}
