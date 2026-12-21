import { clamp } from './lines.ts'
import type { EventName, Simulation } from './simulation.ts'

/**
 * Real recorded train field audio engine + KTX-Sancheon HSR acoustics:
 * - Decodes real studio-recorded train atlas (`/audio/field.mp3` + `/audio/regions.json`):
 *   rail rolling, high-speed corridor/tunnel roar, aerodynamic draft, HVAC/platform ambience,
 *   distance-synced rail joint clacks ("덜컹-덜컹"), real air-brake hiss & door chimes/slides
 * - Soft background BGM (volume 0.10) so authentic train acoustics remain front and center
 */
export type BgmTrack = 'off' | 'mix' | 'citypop' | 'folk' | 'piano' | 'lofi' | 'jazz' | 'sunset' | 'orchestra' | 'synthwave'

const BGM_VOLUME = 0.10

const BGM_PLAYLIST: { id: Exclude<BgmTrack, 'off' | 'mix'>; label: string; url: string }[] = [
  { id: 'citypop', label: '시티팝 드라이브', url: '/audio/bgm_citypop_drive.mp3' },
  { id: 'folk', label: '어쿠스틱 포크', url: '/audio/bgm_acoustic_folk.mp3' },
  { id: 'piano', label: '클래식 피아노', url: '/audio/bgm_classical_piano.mp3' },
  { id: 'lofi', label: '로파이 카페', url: '/audio/bgm_lofi_cafe.mp3' },
  { id: 'jazz', label: '재즈 라운지', url: '/audio/bgm_jazz_lounge.mp3' },
  { id: 'sunset', label: '선셋 보사노바', url: '/audio/bgm_bossa_sunset.mp3' },
  { id: 'orchestra', label: '오케스트라', url: '/audio/bgm_orchestral_hope.mp3' },
  { id: 'synthwave', label: '신스웨이브', url: '/audio/bgm_synthwave_night.mp3' },
]

interface RegionsAtlas {
  rate: number
  regions: Record<string, [number, number]>
}

interface LoopLayer {
  src: AudioBufferSourceNode
  gain: GainNode
}

export class KtxAudio {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private motorOsc: OscillatorNode | null = null
  private motorGain: GainNode | null = null

  // Real recorded train audio layers from field.mp3
  private fieldBuf: AudioBuffer | null = null
  private regions: RegionsAtlas | null = null
  private railLayer: LoopLayer | null = null
  private rollLayer: LoopLayer | null = null
  private roarLayer: LoopLayer | null = null
  private draftLayer: LoopLayer | null = null
  private ventLayer: LoopLayer | null = null
  private platformLayer: LoopLayer | null = null
  private roarFilter: BiquadFilterNode | null = null
  private lastSeamPos = 0
  private seamToggle = 0

  private bgmEl: HTMLAudioElement | null = null
  private bgmTrack: BgmTrack = 'off'
  private mixIndex = 0
  onTrackChange: (label: string) => void = () => {}
  private muted = false
  private started = false
  private lastWarnAt = 0

  get isMuted(): boolean {
    return this.muted
  }

  init() {
    if (this.started) {
      if (this.ctx?.state === 'suspended') void this.ctx.resume()
      return
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return

    const ctx = new AudioCtx()
    this.ctx = ctx
    const master = ctx.createGain()
    master.gain.value = this.muted ? 0 : 0.68
    master.connect(ctx.destination)
    this.master = master

    // Subtle IGBT traction motor harmonic whine (KTX-Sancheon VVVF inverter)
    const motorOsc = ctx.createOscillator()
    motorOsc.type = 'triangle'
    motorOsc.frequency.value = 95
    const motorGain = ctx.createGain()
    motorGain.gain.value = 0.0001
    motorOsc.connect(motorGain)
    motorGain.connect(master)
    motorOsc.start()

    this.motorOsc = motorOsc
    this.motorGain = motorGain
    this.started = true

    void this.loadRealTrainFieldAudio(ctx, master)
  }

  private async loadRealTrainFieldAudio(ctx: AudioContext, master: GainNode) {
    try {
      const [regRes, mp3Res] = await Promise.all([fetch('/audio/regions.json'), fetch('/audio/field.mp3')])
      if (!regRes.ok || !mp3Res.ok) return
      const atlas = (await regRes.json()) as RegionsAtlas
      const arr = await mp3Res.arrayBuffer()
      const decoded = await ctx.decodeAudioData(arr)
      if (!this.ctx || !this.started) return
      this.regions = atlas
      this.fieldBuf = decoded

      const makeLoop = (name: string, dest: AudioNode = master): LoopLayer | null => {
        const span = atlas.regions[name]
        if (!span) return null
        const [startSample, lenSample] = span
        const startSec = startSample / atlas.rate
        const endSec = (startSample + lenSample) / atlas.rate
        const src = ctx.createBufferSource()
        src.buffer = decoded
        src.loop = true
        src.loopStart = startSec + 0.04
        src.loopEnd = Math.max(startSec + 0.2, endSec - 0.04)
        const gain = ctx.createGain()
        gain.gain.value = 0.0001
        src.connect(gain)
        gain.connect(dest)
        src.start(0, src.loopStart)
        return { src, gain }
      }

      // Filter for tunnel/open-air roar shaping
      const roarFilter = ctx.createBiquadFilter()
      roarFilter.type = 'lowpass'
      roarFilter.frequency.value = 1800
      roarFilter.connect(master)
      this.roarFilter = roarFilter

      this.railLayer = makeLoop('rail', master)
      this.rollLayer = makeLoop('roll', master)
      this.roarLayer = makeLoop('roar', roarFilter)
      this.draftLayer = makeLoop('draft', roarFilter)
      this.ventLayer = makeLoop('vent', master)
      this.platformLayer = makeLoop('platform', master)
    } catch {
      // Non-fatal: fallback gracefully if audio decode is blocked
    }
  }

  private playOneShot(name: string, vol = 0.45, rate = 1.0) {
    if (!this.ctx || !this.master || !this.fieldBuf || !this.regions) return
    const span = this.regions.regions[name]
    if (!span) return
    const [startSample, lenSample] = span
    const startSec = startSample / this.regions.rate
    const durSec = lenSample / this.regions.rate

    const src = this.ctx.createBufferSource()
    src.buffer = this.fieldBuf
    src.playbackRate.value = rate
    const g = this.ctx.createGain()
    g.gain.value = vol
    src.connect(g)
    g.connect(this.master)
    src.start(0, startSec, durSec)
  }

  setMuted(muted: boolean) {
    this.muted = muted
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.68, this.ctx.currentTime, 0.05)
    }
    if (this.bgmEl) this.bgmEl.muted = muted
  }

  setBgm(track: BgmTrack) {
    this.bgmTrack = track
    if (this.bgmEl) {
      this.bgmEl.pause()
      this.bgmEl = null
    }
    if (track === 'off') return
    if (track === 'mix') {
      this.playMixNext()
      return
    }
    const item = BGM_PLAYLIST.find((p) => p.id === track)
    if (!item) return
    this.playUrl(item.url, item.label, false)
  }

  private playMixNext() {
    const item = BGM_PLAYLIST[this.mixIndex % BGM_PLAYLIST.length]
    this.mixIndex = (this.mixIndex + 1 + Math.floor(Math.random() * 2)) % BGM_PLAYLIST.length
    this.playUrl(item.url, item.label, true)
  }

  private playUrl(url: string, label: string, autoNext: boolean) {
    if (this.bgmEl) {
      this.bgmEl.pause()
      this.bgmEl = null
    }
    const el = new Audio(url)
    el.loop = !autoNext
    el.volume = BGM_VOLUME
    el.muted = this.muted
    if (autoNext) {
      el.addEventListener('ended', () => {
        if (this.bgmTrack === 'mix') this.playMixNext()
      })
    }
    void el.play().catch(() => {})
    this.bgmEl = el
    this.onTrackChange(label)
  }

  get currentBgm(): BgmTrack {
    return this.bgmTrack
  }

  update(sim: Simulation) {
    if (!this.started || !this.ctx || !this.motorOsc || !this.motorGain) return
    const now = this.ctx.currentTime
    const vKmh = sim.velocityKmh
    const vFrac = clamp(vKmh / 300, 0, 1.15)
    const moving = vKmh > 1.2
    const inTunnel = sim.course.isTunnel(sim.position)

    // 1) Real recorded wheel-on-rail & bogie rolling layers
    if (this.railLayer) {
      const targetRail = moving ? clamp(0.14 + vFrac * 0.58, 0, 0.72) : 0.0001
      this.railLayer.gain.gain.setTargetAtTime(targetRail, now, 0.1)
      this.railLayer.src.playbackRate.setTargetAtTime(0.76 + vFrac * 0.85, now, 0.12)
    }
    if (this.rollLayer) {
      const targetRoll = moving ? clamp(0.18 + vFrac * 0.42, 0, 0.58) : 0.0001
      this.rollLayer.gain.gain.setTargetAtTime(targetRoll, now, 0.1)
      this.rollLayer.src.playbackRate.setTargetAtTime(0.82 + vFrac * 0.72, now, 0.12)
    }

    // 2) Real high-speed corridor & NATM tunnel aerodynamic roar
    if (this.roarLayer && this.draftLayer && this.roarFilter) {
      const roarAmt = vFrac * vFrac * (inTunnel ? 0.88 : 0.48)
      const draftAmt = Math.pow(vFrac, 1.6) * (inTunnel ? 0.65 : 0.42)
      this.roarLayer.gain.gain.setTargetAtTime(Math.max(0.0001, roarAmt), now, 0.12)
      this.draftLayer.gain.gain.setTargetAtTime(Math.max(0.0001, draftAmt), now, 0.12)
      this.roarLayer.src.playbackRate.setTargetAtTime(0.85 + vFrac * 0.52, now, 0.14)
      this.roarFilter.frequency.setTargetAtTime(inTunnel ? 620 + vFrac * 680 : 1400 + vFrac * 2200, now, 0.12)
    }

    // 3) Real cabin HVAC hum & station platform ambient when doors are open
    if (this.ventLayer) {
      this.ventLayer.gain.gain.setTargetAtTime(0.16, now, 0.2)
    }
    if (this.platformLayer) {
      const atPlatform = sim.doors > 0.2 && vKmh < 3
      this.platformLayer.gain.gain.setTargetAtTime(atPlatform ? 0.34 : 0.0001, now, 0.25)
    }

    // 4) Distance-synced real rail joint clacks ("덜컹-덜컹") every ~28m (stronger on conventional Seoul line <120 km/h)
    if (moving && Math.abs(sim.position - this.lastSeamPos) >= 28) {
      this.lastSeamPos = sim.position
      const seamVol = (vKmh < 130 ? 0.32 : 0.18) * clamp(vKmh / 45, 0.25, 1.0)
      const seamName = this.seamToggle % 3 === 0 ? 'seam1' : this.seamToggle % 3 === 1 ? 'seam2' : 'seam3'
      this.seamToggle++
      this.playOneShot(seamName, seamVol, 0.92 + vFrac * 0.38)
    }

    // 5) Subtle KTX-Sancheon IGBT traction motor whine during power/regenerative braking
    const effort = sim.notch !== 0 && sim.speed > 0.3 ? Math.abs(sim.notch) / 6 : 0
    const motorFreq = 90 + vKmh * 2.2
    this.motorOsc.frequency.setTargetAtTime(motorFreq, now, 0.06)
    this.motorGain.gain.setTargetAtTime(effort * 0.032 * (1 - 0.55 * vFrac), now, 0.08)

    // 6) Periodic TVM-430 overspeed warning beep
    if (sim.atc.overspeedWarn && now - this.lastWarnAt > 0.85) {
      this.lastWarnAt = now
      this.beep(1240, 0.09, 0.14)
    }
  }

  handleEvent(name: EventName) {
    if (!this.started || !this.ctx || !this.master) return
    if (name === 'tunnel_enter') {
      this.boom()
      this.playOneShot('thump', 0.55, 0.72)
    } else if (name === 'depart') {
      this.playOneShot('shut', 0.42, 1.0)
      this.playOneShot('release', 0.38, 1.0)
      this.chime([523.25, 659.25, 783.99])
    } else if (name === 'approach') {
      this.chime([659.25, 587.33, 523.25, 783.99])
    } else if (name === 'arrival') {
      this.playOneShot('valve', 0.36, 1.0)
      this.playOneShot('open', 0.42, 1.0)
      this.chime([523.25, 659.25, 1046.5])
    } else if (name === 'brake') {
      this.playOneShot('friction', 0.32, 1.0)
      this.beep(880, 0.18, 0.18)
    }
  }

  private beep(freq: number, dur: number, vol: number) {
    if (!this.ctx || !this.master) return
    const now = this.ctx.currentTime
    const osc = this.ctx.createOscillator()
    const g = this.ctx.createGain()
    osc.type = 'sine'
    osc.frequency.value = freq
    g.gain.setValueAtTime(vol, now)
    g.gain.exponentialRampToValueAtTime(0.001, now + dur)
    osc.connect(g)
    g.connect(this.master)
    osc.start(now)
    osc.stop(now + dur + 0.02)
  }

  private boom() {
    if (!this.ctx || !this.master) return
    const now = this.ctx.currentTime
    const osc = this.ctx.createOscillator()
    const g = this.ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(88, now)
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.38)
    g.gain.setValueAtTime(0.32, now)
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.42)
    osc.connect(g)
    g.connect(this.master)
    osc.start(now)
    osc.stop(now + 0.45)
  }

  private chime(notes: number[]) {
    if (!this.ctx || !this.master) return
    const base = this.ctx.currentTime
    notes.forEach((freq, idx) => {
      const t = base + idx * 0.16
      const osc = this.ctx!.createOscillator()
      const g = this.ctx!.createGain()
      osc.type = 'sine'
      osc.frequency.value = freq
      g.gain.setValueAtTime(0.001, t)
      g.gain.linearRampToValueAtTime(0.11, t + 0.02)
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.34)
      osc.connect(g)
      g.connect(this.master!)
      osc.start(t)
      osc.stop(t + 0.36)
    })
  }

  dispose() {
    if (this.bgmEl) {
      this.bgmEl.pause()
      this.bgmEl = null
    }
    if (this.ctx) {
      void this.ctx.close()
      this.ctx = null
    }
    this.started = false
  }
}
