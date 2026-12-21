import { clamp } from './lines.ts'
import type { EventName, Simulation } from './simulation.ts'

/**
 * Zero-asset procedural Web Audio engine tailored for KTX-Sancheon (300 km/h HSR):
 * - Speed-proportional aerodynamic wind rush (boosted & low-passed in tunnels)
 * - IGBT traction motor harmonic whine
 * - Tunnel entry pressure wave ("boom")
 * - TVM-430 overspeed warning chime & Korail-style station approach melody
 */
export type BgmTrack = 'off' | 'mix' | 'citypop' | 'folk' | 'piano' | 'lofi' | 'jazz' | 'sunset' | 'orchestra' | 'synthwave'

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

export class KtxAudio {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private windGain: GainNode | null = null
  private windFilter: BiquadFilterNode | null = null
  private motorOsc: OscillatorNode | null = null
  private motorGain: GainNode | null = null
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
    master.gain.value = this.muted ? 0 : 0.42
    master.connect(ctx.destination)
    this.master = master

    // 1) Aerodynamic wind & rail rolling noise
    const bufLen = ctx.sampleRate * 2
    const noiseBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate)
    const data = noiseBuf.getChannelData(0)
    let b0 = 0
    for (let i = 0; i < bufLen; i++) {
      const white = Math.random() * 2 - 1
      b0 = 0.96 * b0 + white * 0.04
      data[i] = b0 * 3.5 + white * 0.15
    }
    const noise = ctx.createBufferSource()
    noise.buffer = noiseBuf
    noise.loop = true

    const windFilter = ctx.createBiquadFilter()
    windFilter.type = 'bandpass'
    windFilter.frequency.value = 180
    windFilter.Q.value = 0.7

    const windGain = ctx.createGain()
    windGain.gain.value = 0.001

    noise.connect(windFilter)
    windFilter.connect(windGain)
    windGain.connect(master)
    noise.start()

    this.windFilter = windFilter
    this.windGain = windGain

    // 2) IGBT traction motor harmonic oscillator
    const motorOsc = ctx.createOscillator()
    motorOsc.type = 'triangle'
    motorOsc.frequency.value = 90
    const motorGain = ctx.createGain()
    motorGain.gain.value = 0.0001
    motorOsc.connect(motorGain)
    motorGain.connect(master)
    motorOsc.start()

    this.motorOsc = motorOsc
    this.motorGain = motorGain
    this.started = true
  }

  setMuted(muted: boolean) {
    this.muted = muted
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.42, this.ctx.currentTime, 0.05)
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
    el.volume = 0.28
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
    if (!this.started || !this.ctx || !this.windGain || !this.windFilter || !this.motorOsc || !this.motorGain) return
    const now = this.ctx.currentTime
    const vFrac = clamp(sim.velocityKmh / 300, 0, 1.1)
    const inTunnel = sim.course.isTunnel(sim.position)

    // Wind & rail roar scales strongly at high speed
    const targetWindGain = vFrac * vFrac * (inTunnel ? 0.58 : 0.34) + vFrac * 0.05
    const targetWindFreq = inTunnel ? 130 + vFrac * 320 : 180 + vFrac * 780
    this.windGain.gain.setTargetAtTime(targetWindGain, now, 0.08)
    this.windFilter.frequency.setTargetAtTime(targetWindFreq, now, 0.08)

    // Traction motor whine during power/regenerative braking
    const effort = sim.notch !== 0 && sim.speed > 0.3 ? Math.abs(sim.notch) / 6 : 0
    const motorFreq = 85 + sim.velocityKmh * 2.4
    this.motorOsc.frequency.setTargetAtTime(motorFreq, now, 0.06)
    this.motorGain.gain.setTargetAtTime(effort * 0.055 * (1 - 0.5 * vFrac), now, 0.08)

    // Periodic TVM-430 overspeed warning beep
    if (sim.atc.overspeedWarn && now - this.lastWarnAt > 0.85) {
      this.lastWarnAt = now
      this.beep(1240, 0.09, 0.16)
    }
  }

  handleEvent(name: EventName) {
    if (!this.started || !this.ctx || !this.master) return
    if (name === 'tunnel_enter') {
      // Low-frequency aerodynamic pressure boom
      this.boom()
    } else if (name === 'depart') {
      this.chime([523.25, 659.25, 783.99])
    } else if (name === 'approach') {
      // Korail-inspired gentle 4-note arrival chime
      this.chime([659.25, 587.33, 523.25, 783.99])
    } else if (name === 'arrival') {
      this.chime([523.25, 659.25, 1046.5])
    } else if (name === 'brake') {
      this.beep(880, 0.18, 0.22)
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
    g.gain.setValueAtTime(0.35, now)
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
      g.gain.linearRampToValueAtTime(0.14, t + 0.02)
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
