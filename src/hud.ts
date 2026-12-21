import type { Simulation, Phase } from './simulation.ts'
import { notchLabel } from './simulation.ts'
import { clamp, formatClock, formatDelta, formatDistance } from './lines.ts'
import type { ForwardProfile, GradeType } from './grade.ts'
import { renderRouteMinimapSvg } from './minimap.ts'
import type { CameraMode, TimePreset, WeatherPreset } from './scene/world.ts'
import type { BgmTrack } from './audio.ts'

export interface HudCallbacks {
  onNotch: (n: number) => void
  onDoor: () => void
  onCruise: () => void
  onModeToggle: () => void
  onAtcAssistToggle: () => void
  onCamera: (mode: CameraMode) => void
  onRate: (rate: number) => void
  onTime: (preset: TimePreset) => void
  onWeather: (weather: WeatherPreset) => void
  onBgm: (track: BgmTrack) => void
  onMute: () => void
  onMenu: () => void
  onRecover: () => void
  onPlatformWalk: () => void
}

const PHASE_LABELS: Record<Phase, string> = {
  open: '출입문 열림 · 승하차 중',
  closing: '출입문 닫힘 중',
  closed: '출발 대기 (P1~P5 가속)',
  driving: '고속 운행 중',
  stopped: '역 정차 완료',
  opening: '출입문 열림 중',
  missed: '정지 위치 초과 (R 복귀)',
  end: '종착역 도착 완료',
}

const CAMERAS: [CameraMode, string, string][] = [
  ['cab', '1', '운전실'],
  ['passenger', '2', '객실'],
  ['window', '3', '창가'],
  ['exterior', '4', '외부'],
  ['front', '5', '전방'],
  ['trackside', '6', '선로변'],
  ['drone', '7', '드론뷰'],
]

function gradeColor(t: GradeType): string {
  return t === 'UPHILL' ? '#f59e0b' : t === 'DOWNHILL' ? '#38bdf8' : '#94a3b8'
}

function renderGradeSvg(profile: ForwardProfile): string {
  const pts = profile.points
  if (pts.length < 2) return ''
  const w = 220
  const h = 44
  const padL = 8
  const padR = 8
  const padT = 8
  const padB = 8
  let minY = 0
  let maxY = 0
  for (const p of pts) {
    if (p.relElevation < minY) minY = p.relElevation
    if (p.relElevation > maxY) maxY = p.relElevation
  }
  const span = Math.max(16, maxY - minY)
  const mid = (minY + maxY) / 2
  const lo = mid - span * 0.6
  const hi = mid + span * 0.6
  const sx = (offset: number) => padL + (offset / profile.horizon) * (w - padL - padR)
  const sy = (rel: number) => padT + (h - padT - padB) * (1 - (rel - lo) / (hi - lo))

  const y0 = sy(0).toFixed(1)
  let segs = ''
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i]
    const b = pts[i + 1]
    const col = gradeColor(b.type !== 'LEVEL' ? b.type : a.type)
    segs += `<line x1="${sx(a.offset).toFixed(1)}" y1="${sy(a.relElevation).toFixed(1)}" x2="${sx(b.offset).toFixed(1)}" y2="${sy(b.relElevation).toFixed(1)}" stroke="${col}" stroke-width="2.2" stroke-linecap="round"/>`
  }

  return `<svg viewBox="0 0 ${w} ${h}" class="grade-svg">
    <line x1="${padL}" y1="${y0}" x2="${w - padR}" y2="${y0}" stroke="rgba(148,163,184,0.28)" stroke-dasharray="3 3" stroke-width="1"/>
    ${segs}
    <circle cx="${padL}" cy="${y0}" r="3.2" fill="#ffffff" stroke="#0052a4" stroke-width="1.6"/>
  </svg>`
}

export class KtxHud {
  private readonly root: HTMLElement
  private readonly sim: Simulation
  private readonly cb: HudCallbacks
  private lastResultCount = 0

  constructor(container: HTMLElement, sim: Simulation, cb: HudCallbacks) {
    this.root = container
    this.sim = sim
    this.cb = cb
    this.renderShell()
    this.bindEvents()
  }

  private renderShell() {
    const dirLabel = this.sim.plan.dir === 1 ? '하행 · 오송행' : '상행 · 서울행'
    this.root.innerHTML = `
      <div class="hud-top">
        <div class="hud-brand">
          <span class="ktx-badge">KTX-산천</span>
          <div>
            <div class="hud-route">${this.sim.course.route.name} · ${dirLabel}</div>
            <div class="hud-zone" id="hud-zone">-</div>
          </div>
        </div>
        <div class="hud-next">
          <span class="hud-label">다음 정차역</span>
          <strong id="hud-next-name">-</strong>
          <span class="hud-dist" id="hud-next-dist">-</span>
          <span class="hud-delta" id="hud-delta">정시</span>
        </div>
        <div class="hud-tools">
          <button class="tool-btn" id="btn-rate" title="시뮬레이션 배속">1x</button>
          <button class="tool-btn" id="btn-time" title="시간대 전환">주간</button>
          <button class="tool-btn" id="btn-weather" title="날씨 전환">맑음</button>
          <button class="tool-btn" id="btn-bgm" title="배경음악 전환">BGM OFF</button>
          <button class="tool-btn" id="btn-mute" title="음소거 (M)">소리 ON</button>
          <button class="tool-btn danger" id="btn-menu" title="노선 선택으로">메뉴</button>
        </div>
      </div>

      <div class="hud-side-left">
        <div class="tvm-card" id="tvm-card">
          <div class="tvm-header">
            <span>TVM-430 차내신호</span>
            <span class="tvm-status" id="tvm-status">진행</span>
          </div>
          <div class="tvm-main">
            <div class="tvm-box current" id="tvm-permitted">300</div>
            <div class="tvm-arrow">▶</div>
            <div class="tvm-box next" id="tvm-next">300</div>
          </div>
          <div class="tvm-meta">
            <span>선로 제한 <b id="tvm-line">300</b> km/h</span>
            <span>예고 <b id="tvm-dist">-</b></span>
          </div>
        </div>
      </div>

      <div class="hud-side-right">
        <div class="grade-card">
          <div class="grade-header">
            <span>전방 4 km 구배</span>
            <span class="grade-val" id="grade-val">0‰ LEVEL</span>
          </div>
          <div id="grade-graph"></div>
          <div class="grade-meta">
            <span>해발 <b id="grade-elev">28 m</b></span>
            <span id="grade-next">평탄 유지</span>
          </div>
        </div>
        <div class="minimap-card">
          <div class="grade-header">
            <span>실시간 경로 맵</span>
            <span id="minimap-km">0.0 km</span>
          </div>
          <div id="minimap-svg"></div>
        </div>
      </div>

      <div class="hud-toast" id="hud-toast" hidden></div>
      <div class="hud-modal" id="hud-modal" hidden></div>

      <div class="hud-bottom">
        <div class="speed-cluster">
          <svg class="speed-arc" viewBox="0 0 180 118">
            <path d="M 20,104 A 72,72 0 1 1 160,104" fill="none" stroke="rgba(148,163,184,0.22)" stroke-width="10" stroke-linecap="round" pathLength="100"/>
            <path id="speed-limit-arc" d="M 20,104 A 72,72 0 1 1 160,104" fill="none" stroke="rgba(56,189,248,0.38)" stroke-width="10" stroke-linecap="round" pathLength="100" stroke-dasharray="100 100"/>
            <path id="speed-fill-arc" d="M 20,104 A 72,72 0 1 1 160,104" fill="none" stroke="#38bdf8" stroke-width="10" stroke-linecap="round" pathLength="100" stroke-dasharray="0 100"/>
          </svg>
          <div class="speed-readout">
            <div class="speed-num" id="hud-speed">0</div>
            <div class="speed-unit">km/h</div>
            <div class="speed-sub" id="hud-brake-dist">제동거리 0 m</div>
          </div>
        </div>

        <div class="control-cluster">
          <div class="status-row">
            <span class="phase-pill" id="hud-phase">-</span>
            <span class="clock-pill" id="hud-clock">00:00</span>
            <span class="cruise-pill" id="hud-cruise" hidden>정속 -</span>
          </div>
          <div class="notch-row">
            <button class="notch-btn eb" data-notch="-8">EB</button>
            <button class="notch-btn brake" data-notch="-7">B7</button>
            <button class="notch-btn brake" data-notch="-5">B5</button>
            <button class="notch-btn brake" data-notch="-3">B3</button>
            <button class="notch-btn brake" data-notch="-1">B1</button>
            <button class="notch-btn neutral" data-notch="0">N</button>
            <button class="notch-btn power" data-notch="1">P1</button>
            <button class="notch-btn power" data-notch="2">P2</button>
            <button class="notch-btn power" data-notch="3">P3</button>
            <button class="notch-btn power" data-notch="4">P4</button>
            <button class="notch-btn power" data-notch="5">P5</button>
          </div>
          <div class="action-row">
            <button class="act-btn" id="btn-door">출입문 (D)</button>
            <button class="act-btn" id="btn-walk">승강장 하차 (E)</button>
            <button class="act-btn" id="btn-cruise">정속주행 (C)</button>
            <button class="act-btn" id="btn-mode">수동 운전</button>
            <button class="act-btn" id="btn-assist">ATC 보조 OFF</button>
            <button class="act-btn warn" id="btn-recover" hidden>정위치 복귀 (R)</button>
          </div>
        </div>

        <div class="cam-cluster">
          ${CAMERAS.map(
            ([id, key, label]) =>
              `<button class="cam-btn" data-cam="${id}"><span>${key}</span>${label}</button>`
          ).join('')}
        </div>
      </div>
    `
  }

  private bindEvents() {
    this.root.querySelectorAll<HTMLButtonElement>('[data-notch]').forEach((btn) => {
      btn.addEventListener('click', () => this.cb.onNotch(Number(btn.dataset.notch)))
    })
    this.root.querySelectorAll<HTMLButtonElement>('[data-cam]').forEach((btn) => {
      btn.addEventListener('click', () => this.cb.onCamera(btn.dataset.cam as CameraMode))
    })
    this.root.querySelector('#btn-door')?.addEventListener('click', () => this.cb.onDoor())
    this.root.querySelector('#btn-walk')?.addEventListener('click', () => this.cb.onPlatformWalk())
    this.root.querySelector('#btn-cruise')?.addEventListener('click', () => this.cb.onCruise())
    this.root.querySelector('#btn-mode')?.addEventListener('click', () => this.cb.onModeToggle())
    this.root.querySelector('#btn-assist')?.addEventListener('click', () => this.cb.onAtcAssistToggle())
    this.root.querySelector('#btn-recover')?.addEventListener('click', () => this.cb.onRecover())
    this.root.querySelector('#btn-mute')?.addEventListener('click', () => this.cb.onMute())
    this.root.querySelector('#btn-menu')?.addEventListener('click', () => this.cb.onMenu())

    const rates = [1, 2, 4]
    let rateIdx = 0
    this.root.querySelector('#btn-rate')?.addEventListener('click', (e) => {
      rateIdx = (rateIdx + 1) % rates.length
      const r = rates[rateIdx]
      ;(e.currentTarget as HTMLElement).textContent = `${r}x`
      this.cb.onRate(r)
    })

    const times: [TimePreset, string][] = [
      ['day', '주간'],
      ['sunset', '석양'],
      ['night', '야간'],
    ]
    let timeIdx = 0
    this.root.querySelector('#btn-time')?.addEventListener('click', (e) => {
      timeIdx = (timeIdx + 1) % times.length
      const [preset, label] = times[timeIdx]
      ;(e.currentTarget as HTMLElement).textContent = label
      this.cb.onTime(preset)
    })

    const weathers: [WeatherPreset, string][] = [
      ['clear', '맑음'],
      ['rain', '비'],
      ['snow', '눈'],
      ['storm', '폭풍우'],
      ['thunder', '뇌우'],
      ['wind', '강풍'],
    ]
    let weatherIdx = 0
    this.root.querySelector('#btn-weather')?.addEventListener('click', (e) => {
      weatherIdx = (weatherIdx + 1) % weathers.length
      const [preset, label] = weathers[weatherIdx]
      ;(e.currentTarget as HTMLElement).textContent = label
      this.cb.onWeather(preset)
    })

    const bgms: [BgmTrack, string][] = [
      ['off', 'BGM OFF'],
      ['mix', 'BGM 믹스'],
      ['citypop', '시티팝'],
      ['folk', '포크'],
      ['piano', '피아노'],
      ['lofi', '로파이'],
      ['jazz', '재즈'],
      ['sunset', '보사노바'],
      ['orchestra', '오케스트라'],
      ['synthwave', '신스웨이브'],
    ]
    let bgmIdx = 0
    this.root.querySelector('#btn-bgm')?.addEventListener('click', (e) => {
      bgmIdx = (bgmIdx + 1) % bgms.length
      const [track, label] = bgms[bgmIdx]
      ;(e.currentTarget as HTMLElement).textContent = label
      this.cb.onBgm(track)
    })
  }

  toast(msg: string, ms = 2600) {
    const el = this.root.querySelector<HTMLElement>('#hud-toast')
    if (!el) return
    el.textContent = msg
    el.hidden = false
    window.clearTimeout(Number(el.dataset.tid || 0))
    const tid = window.setTimeout(() => {
      el.hidden = true
    }, ms)
    el.dataset.tid = String(tid)
  }

  update(cameraMode: CameraMode, muted: boolean, onPlatform = false) {
    const s = this.sim
    const vKmh = s.velocityKmh
    const atc = s.atc

    const set = (id: string, text: string) => {
      const el = this.root.querySelector('#' + id)
      if (el) el.textContent = text
    }

    set('hud-zone', s.course.zoneLabelAt(s.position))
    set('hud-next-name', `${s.target.stop.name} (${s.target.stop.en})`)
    set('hud-next-dist', formatDistance(Math.max(0, s.remaining)))
    set('hud-delta', formatDelta(s.scheduleDeltaSec))
    set('hud-speed', String(Math.round(vKmh)))
    set('hud-brake-dist', `제동거리 ${formatDistance(s.brakingDistanceM)} · 노치 ${notchLabel(s.notch)}`)
    set('hud-phase', PHASE_LABELS[s.phase])
    set('hud-clock', formatClock(s.elapsed))

    // Speed gauge arc (0..350 km/h)
    const fillArc = this.root.querySelector('#speed-fill-arc')
    const limitArc = this.root.querySelector('#speed-limit-arc')
    if (fillArc) {
      const pct = clamp((vKmh / 350) * 100, 0, 100)
      fillArc.setAttribute('stroke-dasharray', `${pct.toFixed(1)} 100`)
      fillArc.setAttribute('stroke', atc.intervening ? '#ef4444' : atc.overspeedWarn ? '#f59e0b' : '#38bdf8')
    }
    if (limitArc) {
      const lpct = clamp((atc.permittedKmh / 350) * 100, 0, 100)
      limitArc.setAttribute('stroke-dasharray', `${lpct.toFixed(1)} 100`)
    }

    // TVM-430 cab signal
    const tvmCard = this.root.querySelector('#tvm-card')
    if (tvmCard) tvmCard.className = `tvm-card aspect-${atc.aspect}`
    set('tvm-permitted', String(atc.permittedKmh).padStart(3, '0'))
    set('tvm-next', String(atc.nextTargetKmh).padStart(3, '0'))
    set('tvm-line', String(Math.round(s.lineLimitKmh)))
    set('tvm-dist', formatDistance(atc.distanceToNext))
    set(
      'tvm-status',
      atc.intervening ? 'ATC 제동 개입' : atc.overspeedWarn ? '과속 경보' : atc.aspect === 'announce' ? '감속 예고' : '정상 진행'
    )

    // 4 km Forward Grade Profile
    const gs = s.gradeSample
    const gRound = Math.abs(gs.gradientPermille) < 0.5 ? 0 : Math.round(gs.gradientPermille)
    const gEl = this.root.querySelector<HTMLElement>('#grade-val')
    if (gEl) {
      gEl.textContent = `${gRound > 0 ? '+' : ''}${gRound}‰ ${gs.type}`
      gEl.style.color = gradeColor(gs.type)
    }
    set('grade-elev', `${Math.round(gs.elevation)} m`)
    set(
      'grade-next',
      gs.nextChange
        ? `${formatDistance(gs.nextChange.distance)} 앞 ${gs.nextChange.gradientPermille > 0 ? '+' : ''}${Math.round(gs.nextChange.gradientPermille)}‰`
        : '4 km 이내 변동 없음'
    )
    const graph = this.root.querySelector('#grade-graph')
    if (graph) graph.innerHTML = renderGradeSvg(s.course.forwardProfile(s.position, 4000))

    set('minimap-km', `${(s.position / 1000).toFixed(1)} km`)
    const mmap = this.root.querySelector('#minimap-svg')
    if (mmap) mmap.innerHTML = renderRouteMinimapSvg(s)

    // Active notch highlight
    this.root.querySelectorAll<HTMLButtonElement>('[data-notch]').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.notch) === s.notch)
    })
    this.root.querySelectorAll<HTMLButtonElement>('[data-cam]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.cam === cameraMode)
    })

    const cruisePill = this.root.querySelector<HTMLElement>('#hud-cruise')
    if (cruisePill) {
      cruisePill.hidden = s.cruiseKmh === null
      if (s.cruiseKmh !== null) cruisePill.textContent = `정속 ${s.cruiseKmh} km/h`
    }
    const modeBtn = this.root.querySelector<HTMLElement>('#btn-mode')
    if (modeBtn) modeBtn.textContent = s.mode === 'drive' ? '수동 운전 (자동 전환)' : '자동 주행 (수동 전환)'
    const assistBtn = this.root.querySelector<HTMLElement>('#btn-assist')
    if (assistBtn) {
      assistBtn.textContent = s.atcAssist ? 'ATC 보조 ON' : 'ATC 보조 OFF'
      assistBtn.classList.toggle('on', s.atcAssist)
    }
    const muteBtn = this.root.querySelector<HTMLElement>('#btn-mute')
    if (muteBtn) muteBtn.textContent = muted ? '음소거' : '소리 ON'
    const recBtn = this.root.querySelector<HTMLElement>('#btn-recover')
    if (recBtn) recBtn.hidden = s.phase !== 'missed'
    const walkBtn = this.root.querySelector<HTMLElement>('#btn-walk')
    if (walkBtn) {
      walkBtn.hidden = !onPlatform && (!s.stopped || s.doors < 0.5)
      walkBtn.textContent = onPlatform ? '열차 탑승 (E)' : '승강장 하차 (E)'
      walkBtn.classList.toggle('on', onPlatform)
    }

    // Arrival toast or final summary modal
    if (s.results.length > this.lastResultCount) {
      this.lastResultCount = s.results.length
      const r = s.results[s.results.length - 1]
      this.toast(
        `${r.stationName}역 도착 · 오차 ${r.stopErrorM >= 0 ? '+' : ''}${r.stopErrorM.toFixed(1)} m · ${formatDelta(r.scheduleDeltaSec)} · 점수 ${r.score}점`,
        4200
      )
      if (s.current.index === s.final.index) {
        this.showSummaryModal()
      }
    }
  }

  private showSummaryModal() {
    const modal = this.root.querySelector<HTMLElement>('#hud-modal')
    if (!modal) return
    const rows = this.sim.results
      .map(
        (r) => `<tr>
          <td>${r.stationName}</td>
          <td>${r.stopErrorM >= 0 ? '+' : ''}${r.stopErrorM.toFixed(1)} m</td>
          <td>${formatDelta(r.scheduleDeltaSec)}</td>
          <td>${Math.round(r.maxSpeedKmh)} km/h</td>
          <td><b>${r.score}</b></td>
        </tr>`
      )
      .join('')
    modal.innerHTML = `
      <div class="modal-card">
        <h2>경부고속선 운행 완료</h2>
        <p class="modal-avg">종합 평가 점수 <strong>${this.sim.averageScore}</strong> / 100</p>
        <table class="result-table">
          <thead><tr><th>정차역</th><th>정차 오차</th><th>정시성</th><th>최고속도</th><th>점수</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
        <div class="modal-actions">
          <button class="primary-btn" id="modal-menu">노선 선택으로 돌아가기</button>
        </div>
      </div>
    `
    modal.hidden = false
    modal.querySelector('#modal-menu')?.addEventListener('click', () => this.cb.onMenu())
  }
}
