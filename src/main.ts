import './style.css'
import { loadRouteData, type Dir, type Journey, type RouteData } from './lines.ts'
import { Course } from './course.ts'
import { Simulation, type Mode } from './simulation.ts'
import { KtxWorld, type CameraMode, type TimePreset, type WeatherPreset } from './scene/world.ts'
import { KtxHud } from './hud.ts'
import { KtxAudio, type BgmTrack } from './audio.ts'
import { KTX_SANCHEON } from './train/fleet.ts'

declare global {
  interface Window {
    __ktx?: {
      sim: Simulation
      world: KtxWorld
      setRate: (r: number) => void
    }
  }
}

const app = document.querySelector<HTMLElement>('#app')!
let activeCleanup: (() => void) | null = null

async function bootstrap() {
  const route = await loadRouteData()
  showLauncher(route)
}

function showLauncher(route: RouteData) {
  activeCleanup?.()
  activeCleanup = null

  const stopOptions = route.stops
    .map((s, i) => `<option value="${i}">${s.name} (${s.en}) · ${(s.d / 1000).toFixed(1)} km</option>`)
    .join('')

  app.innerHTML = `
    <div class="launcher">
      <div class="launcher-card">
        <div class="launcher-header">
          <img src="/mark.svg" alt="KTX" width="54" height="54" />
          <div>
            <h1>KTX-산천 3D 고속철도 시뮬레이터</h1>
            <p>경부고속선 서울 – 광명 – 천안아산 – 오송 (${(route.length / 1000).toFixed(1)} km) MVP</p>
          </div>
        </div>

        <div class="spec-strip">
          <div class="spec-item"><small>차량 모델</small><strong>${KTX_SANCHEON.name}</strong></div>
          <div class="spec-item"><small>편성 / 총장</small><strong>${KTX_SANCHEON.carCount}량 · ${KTX_SANCHEON.totalLength} m</strong></div>
          <div class="spec-item"><small>정격 출력</small><strong>${KTX_SANCHEON.ratedPowerKw.toLocaleString()} kW</strong></div>
          <div class="spec-item"><small>최고 영업속도</small><strong>${KTX_SANCHEON.maxSpeedKmh} km/h (TVM-430)</strong></div>
        </div>

        <div class="route-preview">
          <div class="station-dots">
            ${route.stops.map((s) => `<span class="station-dot">${s.name}</span>`).join('<span>→</span>')}
          </div>
          <span>최대 구배 24‰ · 장대터널 · 고가교</span>
        </div>

        <div class="form-grid">
          <div class="field">
            <label for="sel-dir">운행 방향</label>
            <select id="sel-dir">
              <option value="1">하행 (서울 → 오송)</option>
              <option value="-1">상행 (오송 → 서울)</option>
            </select>
          </div>
          <div class="field">
            <label for="sel-start">출발역</label>
            <select id="sel-start">${stopOptions}</select>
          </div>
          <div class="field">
            <label for="sel-time">시간대</label>
            <select id="sel-time">
              <option value="day">주간 (맑음)</option>
              <option value="sunset">석양 (노을)</option>
              <option value="night">야간 (전조등)</option>
            </select>
          </div>
          <div class="field">
            <label for="sel-assist">운전 보조</label>
            <select id="sel-assist">
              <option value="off">수동 제어 (기관사 직접 감속)</option>
              <option value="on">ATC 감속 보조 ON</option>
            </select>
          </div>
        </div>

        <div class="launcher-actions">
          <button class="primary-btn" id="start-drive">기관사 수동 운전 시작</button>
          <button class="secondary-btn" id="start-ride">자동 주행 (승객 모드)</button>
        </div>

        <div class="key-hints">
          <span><b>W / ↑</b> 가속 (P1~P5)</span>
          <span><b>S / ↓</b> 제동 (B1~B7)</span>
          <span><b>Space</b> 비상제동 (EB)</span>
          <span><b>C</b> 정속주행</span>
          <span><b>D</b> 출입문</span>
          <span><b>1~5</b> 시점 전환</span>
          <span><b>마우스 드래그</b> 시선 이동</span>
        </div>
      </div>
    </div>
  `

  const dirSel = app.querySelector<HTMLSelectElement>('#sel-dir')!
  const startSel = app.querySelector<HTMLSelectElement>('#sel-start')!
  const timeSel = app.querySelector<HTMLSelectElement>('#sel-time')!
  const assistSel = app.querySelector<HTMLSelectElement>('#sel-assist')!

  dirSel.addEventListener('change', () => {
    const dir = Number(dirSel.value) as Dir
    startSel.value = dir === 1 ? '0' : String(route.stops.length - 1)
  })

  const launch = (mode: Mode) => {
    const dir = Number(dirSel.value) as Dir
    const chosen = Number(startSel.value)
    const endIndex = dir === 1 ? route.stops.length - 1 : 0
    const startIndex = chosen === endIndex ? (dir === 1 ? 0 : route.stops.length - 1) : chosen
    const journey: Journey = { route, startIndex, endIndex, dir }
    startGame(journey, mode, timeSel.value as TimePreset, assistSel.value === 'on')
  }

  app.querySelector('#start-drive')!.addEventListener('click', () => launch('drive'))
  app.querySelector('#start-ride')!.addEventListener('click', () => launch('ride'))
}

function startGame(journey: Journey, mode: Mode, initialTime: TimePreset, atcAssist: boolean) {
  activeCleanup?.()

  app.innerHTML = `
    <div id="game-wrap">
      <canvas id="view"></canvas>
      <div id="hud"></div>
    </div>
  `

  const canvas = app.querySelector<HTMLCanvasElement>('#view')!
  const hudEl = app.querySelector<HTMLElement>('#hud')!

  const course = new Course(journey.route, journey.dir)
  const sim = new Simulation(course, journey, mode)
  sim.atcAssist = atcAssist

  const world = new KtxWorld(canvas, sim)
  world.applyLighting(initialTime)
  const audio = new KtxAudio()
  audio.init()

  let simRate = 1
  const abort = new AbortController()
  const { signal } = abort

  const hud = new KtxHud(hudEl, sim, {
    onNotch: (n) => {
      audio.init()
      sim.setNotch(n)
    },
    onDoor: () => {
      audio.init()
      sim.useDoor()
    },
    onCruise: () => {
      audio.init()
      sim.toggleCruise()
      if (sim.cruiseKmh !== null) hud.toast(`정속주행 설정: ${sim.cruiseKmh} km/h`, 1800)
      else hud.toast('정속주행 해제', 1400)
    },
    onModeToggle: () => {
      sim.switchMode()
      hud.toast(sim.mode === 'drive' ? '기관사 수동 운전 모드' : '자동 주행(승객) 모드', 1800)
    },
    onAtcAssistToggle: () => {
      sim.atcAssist = !sim.atcAssist
    },
    onCamera: (cam: CameraMode) => world.setCameraMode(cam),
    onRate: (r: number) => {
      simRate = r
      hud.toast(`시뮬레이션 배속: ${r}x`, 1200)
    },
    onTime: (t: TimePreset) => world.applyLighting(t),
    onWeather: (w: WeatherPreset) => {
      world.setWeather(w)
      const names: Record<WeatherPreset, string> = {
        clear: '맑음',
        rain: '비 (와이퍼 작동)',
        snow: '눈 (3D 강설)',
        storm: '폭풍우',
        thunder: '뇌우 (번개)',
        wind: '강풍',
      }
      hud.toast(`날씨: ${names[w]}`, 1800)
    },
    onBgm: (track: BgmTrack) => {
      audio.init()
      audio.onTrackChange = (label) => hud.toast(`BGM 재생: ${label}`, 2200)
      audio.setBgm(track)
    },
    onMute: () => audio.setMuted(!audio.isMuted),
    onMenu: () => showLauncher(journey.route),
    onRecover: () => sim.recover(),
    onPlatformWalk: () => {
      const walked = world.togglePlatformWalk()
      if (walked) hud.toast('승강장 하차 · WASD 이동 / 마우스 드래그 시선 / E 열차 탑승', 3200)
      else hud.toast('KTX 열차로 탑승했습니다', 1600)
    },
  })

  sim.onEvent = (name) => {
    audio.handleEvent(name)
    if (name === 'approach') {
      hud.toast(`잠시 후 ${sim.target.stop.name}역에 도착합니다. 감속을 준비하세요.`, 3400)
    } else if (name === 'tunnel_enter') {
      hud.toast(`터널 진입 · ${sim.course.zoneLabelAt(sim.position)}`, 1600)
    }
  }

  // Keyboard controls + platform WASD walking state
  const heldKeys = new Set<string>()
  window.addEventListener(
    'keyup',
    (e) => {
      heldKeys.delete(e.code)
    },
    { signal }
  )
  window.addEventListener(
    'keydown',
    (e) => {
      audio.init()
      heldKeys.add(e.code)
      if (e.code === 'KeyE') {
        const walked = world.togglePlatformWalk()
        if (walked) hud.toast('승강장 하차 · WASD 이동 / 마우스 드래그 시선 / E 열차 탑승', 3200)
        else if (!world.onPlatform) hud.toast('KTX 열차로 탑승했습니다', 1600)
        return
      }
      if (world.onPlatform) return
      if (e.code === 'KeyW' || e.code === 'ArrowUp') {
        e.preventDefault()
        sim.setNotch(sim.notch + 1)
      } else if (e.code === 'KeyS' || e.code === 'ArrowDown') {
        e.preventDefault()
        sim.setNotch(sim.notch - 1)
      } else if (e.code === 'Space') {
        e.preventDefault()
        sim.setNotch(-8)
      } else if (e.code === 'KeyN') {
        sim.setNotch(0)
      } else if (e.code === 'KeyD') {
        sim.useDoor()
      } else if (e.code === 'KeyC') {
        sim.toggleCruise()
      } else if (e.code === 'KeyR') {
        sim.recover()
      } else if (e.code === 'KeyM') {
        audio.setMuted(!audio.isMuted)
      } else if (e.code === 'KeyH') {
        hudEl.style.opacity = hudEl.style.opacity === '0' ? '1' : '0'
      } else if (e.key === '1') world.setCameraMode('cab')
      else if (e.key === '2') world.setCameraMode('passenger')
      else if (e.key === '3') world.setCameraMode('window')
      else if (e.key === '4') world.setCameraMode('exterior')
      else if (e.key === '5') world.setCameraMode('front')
      else if (e.key === '6') world.setCameraMode('trackside')
      else if (e.key === '7') world.setCameraMode('drone')
    },
    { signal }
  )

  // Drag to look around
  let dragging = false
  let lastX = 0
  let lastY = 0
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      audio.init()
      dragging = true
      lastX = e.clientX
      lastY = e.clientY
    },
    { signal }
  )
  window.addEventListener(
    'pointermove',
    (e) => {
      if (!dragging) return
      world.nudgeLook(e.clientX - lastX, e.clientY - lastY)
      lastX = e.clientX
      lastY = e.clientY
    },
    { signal }
  )
  window.addEventListener('pointerup', () => { dragging = false }, { signal })
  window.addEventListener('resize', () => world.resize(), { signal })

  // Expose debug handle for automated smoke tests
  window.__ktx = {
    sim,
    world,
    setRate: (r: number) => {
      simRate = r
    },
  }

  let raf = 0
  let lastT = performance.now()
  let lastHudT = 0

  const frame = (t: number) => {
    raf = requestAnimationFrame(frame)
    const dt = Math.min(0.1, Math.max(0, (t - lastT) / 1000))
    lastT = t

    if (world.onPlatform) {
      const fwd = (heldKeys.has('KeyW') || heldKeys.has('ArrowUp') ? 1 : 0) - (heldKeys.has('KeyS') || heldKeys.has('ArrowDown') ? 1 : 0)
      const str = (heldKeys.has('KeyD') || heldKeys.has('ArrowRight') ? 1 : 0) - (heldKeys.has('KeyA') || heldKeys.has('ArrowLeft') ? 1 : 0)
      if (fwd !== 0 || str !== 0) world.walkOnPlatform(fwd, str, dt)
    }

    sim.step(dt * simRate)
    audio.update(sim)
    world.render()

    if (t - lastHudT > 50) {
      lastHudT = t
      hud.update(world.cameraMode, audio.isMuted, world.onPlatform)
    }
  }

  hud.update(world.cameraMode, audio.isMuted, world.onPlatform)
  raf = requestAnimationFrame(frame)

  activeCleanup = () => {
    cancelAnimationFrame(raf)
    abort.abort()
    audio.dispose()
    world.dispose()
    delete window.__ktx
  }
}

bootstrap().catch((err) => {
  app.innerHTML = `<div style="padding:32px;color:#fca5a5">초기화 오류: ${String(err)}</div>`
})
