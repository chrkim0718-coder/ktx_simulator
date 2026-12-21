import { clamp, type Journey } from './lines.ts'
import type { Course, CourseStation } from './course.ts'
import { gradeAcceleration, type GradeSample } from './grade.ts'
import { evaluateAtc, type AtcState } from './atc.ts'

export type Phase = 'open' | 'closing' | 'closed' | 'driving' | 'stopped' | 'opening' | 'missed' | 'end'
export type Mode = 'drive' | 'ride'
export type EventName = 'close' | 'lock' | 'unlock' | 'opened' | 'depart' | 'arrival' | 'brake' | 'miss' | 'approach' | 'atc_warn' | 'tunnel_enter'

export interface StopResult {
  stationName: string
  stopErrorM: number
  scheduleDeltaSec: number
  maxSpeedKmh: number
  atcPenaltySec: number
  score: number
  automatic: boolean
}

export const notchLabel = (n: number): string =>
  n === -8 ? 'EB' : n < 0 ? 'B' + -n : n > 0 ? 'P' + n : 'N'

export const ARRIVAL_WINDOW = 2.5 // ±2.5 m stop tolerance for 201m HSR platform

/**
 * KTX-Sancheon High-Speed Rail Physics Simulation.
 * SI units throughout (meters, seconds, m/s, m/s²).
 * Longitudinal position = center of the 10-car (201 m) formation.
 */
export class Simulation {
  readonly course: Course
  readonly plan: Journey
  mode: Mode
  phase: Phase = 'open'
  position = 0
  speed = 0 // m/s
  accel = 0 // m/s²
  notch = 0 // -8 (EB), -7..-1 (Service Brake B7..B1), 0 (N), 1..5 (Power P1..P5)
  doors = 1 // 0 closed .. 1 open
  dwell = 6
  elapsed = 0
  stage = 0

  /** Cruise control (정속주행) target speed in km/h (null = disabled) */
  cruiseKmh: number | null = null
  /** Driver ATC assist (auto-obey braking curve in manual mode) */
  atcAssist = false

  current: CourseStation
  target: CourseStation
  calls: CourseStation[]
  final: CourseStation
  results: StopResult[] = []

  atc: AtcState
  wasInTunnel = false
  distanceTravelled = 0
  lastError = 0
  onEvent: (name: EventName) => void = () => {}

  private legStartElapsed = 0
  private legMaxSpeedKmh = 0
  private legAtcOverSec = 0
  private legEbUsed = false
  private announcedApproach = false
  private manualLeg = true

  constructor(course: Course, plan: Journey, mode: Mode) {
    this.course = course
    this.plan = plan
    this.mode = mode

    const s0 = plan.dir === 1 ? plan.startIndex : course.stations.length - 1 - plan.startIndex
    const s1 = plan.dir === 1 ? plan.endIndex : course.stations.length - 1 - plan.endIndex
    const startIdx = Math.min(s0, s1)
    const endIdx = Math.max(s0, s1)

    this.calls = course.stations.slice(startIdx, endIdx + 1)
    this.current = this.calls[0]
    this.target = this.calls[1] ?? this.calls[0]
    this.final = this.calls[this.calls.length - 1]
    this.position = this.current.d
    this.elapsed = this.current.stop.scheduleSec
    this.legStartElapsed = this.elapsed
    this.manualLeg = mode === 'drive'
    this.wasInTunnel = course.isTunnel(this.position)
    this.atc = evaluateAtc(course, this.position, this.remaining, 0)
  }

  get velocityKmh(): number {
    return this.speed * 3.6
  }

  get lineLimitKmh(): number {
    return this.course.limitAt(this.position)
  }

  get remaining(): number {
    return this.target.d - this.position
  }

  get totalRemaining(): number {
    return this.final.d - this.position
  }

  get stopped(): boolean {
    return this.phase !== 'driving' && this.phase !== 'missed'
  }

  get gradePermille(): number {
    return this.course.gradePermille(this.position)
  }

  get gradeSample(): GradeSample {
    return this.course.gradeSample(this.position, 4000)
  }

  get scheduleDeltaSec(): number {
    // Compare elapsed time against linear schedule progress between current and target
    const segLen = Math.max(1, this.target.d - this.current.d)
    const frac = clamp((this.position - this.current.d) / segLen, 0, 1)
    const expectedSec =
      this.current.stop.scheduleSec +
      (this.target.stop.scheduleSec - this.current.stop.scheduleSec) * frac
    return this.elapsed - expectedSec
  }

  get brakingDistanceM(): number {
    const service = this.course.train.maxServiceBrakeMs2
    const effBrake = Math.max(0.28, service - gradeAcceleration(this.gradePermille))
    return (this.speed * this.speed) / (2 * effBrake) + this.speed * 1.2
  }

  get averageScore(): number {
    if (!this.results.length) return 0
    return Math.round(this.results.reduce((s, r) => s + r.score, 0) / this.results.length)
  }

  private setPhase(p: Phase) {
    this.phase = p
    this.stage = 0
  }

  private nextStop(): CourseStation {
    const idx = this.calls.findIndex((c) => c.index === this.current.index)
    return this.calls[Math.min(idx + 1, this.calls.length - 1)]
  }

  switchMode() {
    this.mode = this.mode === 'ride' ? 'drive' : 'ride'
    this.notch = 0
    this.cruiseKmh = null
    if (this.mode === 'ride') {
      this.manualLeg = false
      if (this.phase === 'open') this.dwell = 2.0
    }
  }

  toggleCruise() {
    if (this.mode !== 'drive' || this.phase !== 'driving') return
    if (this.cruiseKmh !== null) {
      this.cruiseKmh = null
    } else if (this.velocityKmh >= 40) {
      this.cruiseKmh = Math.min(this.atc.permittedKmh, Math.round(this.velocityKmh / 5) * 5)
    }
  }

  setNotch(n: number) {
    if (this.mode === 'ride') return
    if (this.phase !== 'closed' && this.phase !== 'driving') return
    this.notch = clamp(Math.round(n), -8, 5)
    if (this.notch < 0) this.cruiseKmh = null
    if (this.notch === -8) {
      this.legEbUsed = true
      this.onEvent('brake')
    }
    if (this.phase === 'closed' && this.notch > 0) {
      this.depart()
    }
  }

  useDoor() {
    if (this.speed > 0.05) return
    if (this.phase === 'open') {
      this.notch = 0
      this.setPhase('closing')
      this.onEvent('close')
    } else if (this.phase === 'closed' || this.phase === 'stopped') {
      this.setPhase('opening')
      this.onEvent('unlock')
    }
  }

  depart() {
    if (this.current.index >= this.final.index) return
    this.target = this.nextStop()
    this.setPhase('driving')
    this.legStartElapsed = this.elapsed
    this.legMaxSpeedKmh = 0
    this.legAtcOverSec = 0
    this.legEbUsed = false
    this.announcedApproach = false
    this.manualLeg = this.mode === 'drive'
    this.onEvent('depart')
  }

  recover() {
    if (this.phase === 'missed' || (this.phase === 'driving' && this.speed < 0.1 && Math.abs(this.remaining) < 40)) {
      this.arrive(true)
    }
  }

  private arrive(recovered = false) {
    this.lastError = this.position - this.target.d
    const delta = this.elapsed - this.target.stop.scheduleSec
    // Score out of 100: stop precision (40) + punctuality (25) + ATC compliance (25) + comfort (10)
    let score = 0
    if (!recovered) {
      const stopPts = Math.max(0, 40 - Math.max(0, Math.abs(this.lastError) - 0.5) * 14)
      const timePts = Math.max(0, 25 - Math.max(0, Math.abs(delta) - 30) * 0.25)
      const atcPts = Math.max(0, 25 - this.legAtcOverSec * 3)
      const comfortPts = this.legEbUsed ? 0 : 10
      score = Math.round(stopPts + timePts + atcPts + comfortPts)
    }
    this.results.push({
      stationName: this.target.stop.name,
      stopErrorM: this.lastError,
      scheduleDeltaSec: delta,
      maxSpeedKmh: this.legMaxSpeedKmh,
      atcPenaltySec: this.legAtcOverSec,
      score,
      automatic: !this.manualLeg,
    })
    this.speed = 0
    this.accel = 0
    this.notch = 0
    this.cruiseKmh = null
    this.position = this.target.d
    this.current = this.target
    this.target = this.nextStop()
    this.setPhase('stopped')
    this.onEvent('arrival')
  }

  step(dt: number) {
    if (!Number.isFinite(dt) || dt <= 0) return
    const substeps = Math.max(1, Math.ceil(dt * 60))
    const h = dt / substeps
    for (let i = 0; i < substeps; i++) this.integrate(h)
  }

  private integrate(dt: number) {
    if (this.phase === 'end') return
    this.elapsed += dt
    this.stage += dt
    const auto = this.mode === 'ride'

    switch (this.phase) {
      case 'open':
        if (auto && (this.dwell -= dt) <= 0) this.useDoor()
        return
      case 'closing':
        this.doors = clamp(1 - this.stage / 2.2, 0, 1)
        if (this.stage >= 2.5) {
          this.setPhase('closed')
          this.onEvent('lock')
        }
        return
      case 'closed':
        if (auto && this.stage > 0.8) this.depart()
        return
      case 'opening':
        this.doors = clamp(this.stage / 1.8, 0, 1)
        if (this.stage >= 2.0) {
          this.dwell = 5.0
          this.setPhase(this.current.index === this.final.index ? 'end' : 'open')
          this.onEvent('opened')
        }
        return
      case 'stopped':
        if (auto && this.stage > 0.8) this.useDoor()
        return
      case 'missed':
        if (auto && this.stage > 1.5) this.recover()
        return
    }

    const v = this.speed
    const spec = this.course.train
    const inTunnel = this.course.isTunnel(this.position)
    if (inTunnel && !this.wasInTunnel && v > 20) {
      this.onEvent('tunnel_enter')
    }
    this.wasInTunnel = inTunnel

    const dist = this.remaining
    this.atc = evaluateAtc(this.course, this.position, dist, v * 3.6)

    // 1) Real-world KTX-Sancheon traction force curve (constant torque up to ~115 km/h, constant power 8,800 kW above)
    const massKg = spec.massTonnes * 1000
    const powerW = spec.ratedPowerKw * 1000 * 0.88 // ~88% wheel efficiency
    const maxAccel = Math.min(spec.startAccelMs2, powerW / (massKg * Math.max(v, 8)))

    // 2) Davis aerodynamic & rolling resistance: a_drag = c0 + c1*v + c2*v²
    // Calibrated for sleek 10-car HSR (~0.008 + 0.00014*v + 0.000018*v², x1.35 aerodynamic drag in tunnels)
    const tunnelMult = inTunnel ? 1.35 : 1.0
    const drag = 0.0085 + 0.00014 * v + 0.0000185 * tunnelMult * v * v
    const gradeA = gradeAcceleration(this.gradePermille)
    const passiveA = -drag + gradeA

    // 3) Compute commanded acceleration
    let a = passiveA
    if (this.notch > 0) {
      a = (maxAccel * this.notch) / 5 + passiveA
    } else if (this.notch === -8) {
      a = -spec.emergencyBrakeMs2 + passiveA
    } else if (this.notch < 0) {
      a = (this.notch / 7) * spec.maxServiceBrakeMs2 + passiveA
    }

    // 4) Cruise control (정속주행) in manual drive
    if (!auto && this.cruiseKmh !== null && this.notch >= 0) {
      const targetV = Math.min(this.cruiseKmh, this.atc.permittedKmh) / 3.6
      const err = targetV - v
      const cmd = clamp(err * 0.45, -spec.maxServiceBrakeMs2 * 0.5, maxAccel)
      a = cmd
    }

    // 5) Automatic drive (ride mode) or ATC driver assist
    const stopApproach = dist < Math.max(6, (v * v) / (2 * 0.56) + v * 0.6)
    if (auto || this.atcAssist) {
      const targetV = Math.min(this.atc.curveLimitKmh, this.atc.permittedKmh) / 3.6
      const brakeForStop = (stopApproach && v > 0.1) || dist < 1.2
      const demandBrake = (v * v) / (2 * Math.max(0.1, dist))
      let cmd = brakeForStop
        ? -Math.min(spec.maxServiceBrakeMs2 * 1.05, demandBrake)
        : clamp((targetV - v) * 0.65, -spec.maxServiceBrakeMs2, maxAccel)
      if (!brakeForStop && v < targetV - 0.5) cmd = Math.max(0.08, cmd)
      if (auto || (a > cmd && (brakeForStop || v >= targetV - 0.2))) {
        a = clamp(cmd, -spec.emergencyBrakeMs2, maxAccel)
        if (auto) {
          const net = a - passiveA
          this.notch =
            net < -0.05
              ? -clamp(Math.round((-net / spec.maxServiceBrakeMs2) * 7), 1, 7)
              : net > 0.04
                ? clamp(Math.round((net / maxAccel) * 5), 1, 5)
                : 0
        }
      }
    }

    // 6) TVM-430 ATC overspeed intervention
    if (this.atc.overspeedWarn) {
      this.legAtcOverSec += dt
    }
    if (this.atc.intervening && !auto) {
      a = Math.min(a, -spec.maxServiceBrakeMs2 * 0.95 + passiveA)
      this.notch = -7
    }

    // Overshot platform emergency brake
    if (dist < -ARRIVAL_WINDOW) {
      a = -spec.emergencyBrakeMs2
      this.notch = -8
    }

    // Station approach announcement (~3.5 km before station)
    if (v > 5 && dist < 3500 && !this.announcedApproach) {
      this.announcedApproach = true
      this.onEvent('approach')
    }

    // Smooth jerk limiting (ride comfort)
    const maxJerk = this.notch === -8 ? 3.5 : 1.4
    if ((auto || this.atcAssist) && stopApproach && dist < 20) {
      this.accel = a
    } else {
      this.accel += clamp(a - this.accel, -maxJerk * dt, maxJerk * dt)
    }

    if (v < 0.01 && this.notch <= 0 && !auto && this.accel < 0) this.accel = 0

    this.speed = clamp(v + this.accel * dt, 0, (spec.designSpeedKmh + 5) / 3.6)
    if (!auto && this.notch <= 0 && v < 0.01 && this.accel <= 0) this.speed = 0

    const dx = ((v + this.speed) * 0.5) * dt
    this.position += dx
    this.distanceTravelled += dx
    this.legMaxSpeedKmh = Math.max(this.legMaxSpeedKmh, this.velocityKmh)

    // Arrival or overshoot detection
    if (this.remaining < -ARRIVAL_WINDOW) {
      if (this.speed <= 0.05 || this.remaining < -160) {
        this.speed = 0
        this.accel = 0
        this.setPhase('missed')
        this.onEvent('miss')
      }
    } else if (
      (this.speed < 0.08 && this.remaining <= ARRIVAL_WINDOW) ||
      ((auto || this.atcAssist) && this.remaining < 0.3 && this.remaining >= -0.5 && this.speed < 0.8)
    ) {
      this.arrive(false)
    }
  }

  /** Jump directly to a specific station (helpful for quick testing/exploration) */
  get legElapsed(): number {
    return this.elapsed - this.legStartElapsed
  }
}
