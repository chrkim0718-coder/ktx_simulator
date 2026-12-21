import {
  clamp,
  mix,
  segment,
  type Dir,
  type EnvType,
  type RouteData,
  type Stop,
  type ZoneEntry,
} from './lines.ts'
import { GradeProfile, type ForwardProfile, type GradeSample } from './grade.ts'
import { KTX_SANCHEON, type KtxTrainSpec } from './train/fleet.ts'

export interface CourseStation {
  index: number
  stop: Stop
  d: number
  halfPlatform: number
  side: Dir
}

export interface TrackFrame {
  x: number
  y: number
  z: number
  dx: number
  dz: number
  yaw: number
  pitch: number
  cant: number // track superelevation roll angle (rad)
}

const STEP = 4 // 4 m sampling along 124.7 km = ~31,400 samples (~1.5 MB)
const MARGIN = 600

function mixAngle(a: number, b: number, t: number): number {
  return a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t
}

const ENV_TO_CODE: Record<EnvType, number> = { open: 0, tunnel: 1, bridge: 2, viaduct: 3 }
const CODE_TO_ENV: EnvType[] = ['open', 'tunnel', 'bridge', 'viaduct']

export class Course {
  readonly route: RouteData
  readonly train: KtxTrainSpec = KTX_SANCHEON
  readonly dir: Dir
  readonly length: number
  readonly halfTrain: number
  readonly stations: CourseStation[]
  readonly gradeProfile: GradeProfile

  private readonly x: Float64Array
  private readonly z: Float64Array
  private readonly y: Float32Array
  private readonly heading: Float64Array
  private readonly curves: Float32Array
  private readonly speedLimit: Float32Array
  private readonly envCode: Uint8Array
  private readonly zonesDirected: ZoneEntry[]

  constructor(route: RouteData, dir: Dir) {
    this.route = route
    this.dir = dir
    this.length = route.length
    this.halfTrain = this.train.totalLength / 2
    this.gradeProfile = new GradeProfile(route.grades, this.length, dir)

    // Direct path & stops
    const directedPath =
      dir === 1
        ? route.path
        : [...route.path].reverse().map(([px, pz, pd]) => [px, pz, this.length - pd] as [number, number, number])

    const directedStops =
      dir === 1
        ? route.stops
        : [...route.stops].reverse().map((s) => ({
            ...s,
            d: this.length - s.d,
            scheduleSec: route.stops[route.stops.length - 1].scheduleSec - s.scheduleSec,
          }))

    this.stations = directedStops.map((stop, index) => ({
      index,
      stop,
      d: stop.d,
      halfPlatform: stop.platformLength / 2,
      side: 1,
    }))

    // Direct zones
    if (dir === 1) {
      this.zonesDirected = route.zones
    } else {
      const zs: ZoneEntry[] = []
      for (let i = route.zones.length - 1; i >= 0; i--) {
        const endD = i + 1 < route.zones.length ? route.zones[i + 1][0] : this.length
        const startD = Math.max(0, this.length - endD)
        zs.push([startD, route.zones[i][1], route.zones[i][2], route.zones[i][3]])
      }
      this.zonesDirected = zs
    }

    const n = Math.ceil((this.length + 2 * MARGIN) / STEP) + 1
    this.x = new Float64Array(n)
    this.z = new Float64Array(n)
    this.y = new Float32Array(n)
    this.heading = new Float64Array(n)
    this.curves = new Float32Array(n)
    this.speedLimit = new Float32Array(n)
    this.envCode = new Uint8Array(n)

    let j = 0
    let q = 0
    for (let i = 0; i < n; i++) {
      const d = i * STEP - MARGIN
      while (j + 2 < directedPath.length && directedPath[j + 1][2] < d) j++
      while (q + 1 < this.zonesDirected.length && this.zonesDirected[q + 1][0] <= d) q++
      const a = directedPath[j]
      const b = directedPath[j + 1]
      const denom = b[2] - a[2] || 1
      const f = clamp((d - a[2]) / denom, -2, 3)
      this.x[i] = mix(a[0], b[0], f)
      this.z[i] = mix(a[1], b[1], f)
      this.y[i] = this.gradeProfile.elevationAt(d)
      this.speedLimit[i] = Math.min(this.train.maxSpeedKmh, this.zonesDirected[q][2])
      this.envCode[i] = ENV_TO_CODE[this.zonesDirected[q][1]]
    }

    // Smooth tangent & compute heading + curvature
    const raw = new Float64Array(n)
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 4)
      const b = Math.min(n - 1, i + 4)
      raw[i] = Math.atan2(this.x[a] - this.x[b], this.z[a] - this.z[b])
      this.heading[i] = i > 0 ? mixAngle(this.heading[i - 1], raw[i], 1) : raw[i]
    }
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 10)
      const b = Math.min(n - 1, i + 10)
      this.curves[i] = (this.heading[b] - this.heading[a]) / ((b - a) * STEP)
    }
  }

  private ix(d: number): number {
    return clamp(Math.round((d + MARGIN) / STEP), 1, this.x.length - 2)
  }

  limitAt(d: number): number {
    return this.speedLimit[this.ix(d)]
  }

  envAt(d: number): EnvType {
    return CODE_TO_ENV[this.envCode[this.ix(d)]]
  }

  isTunnel(d: number): boolean {
    return this.envCode[this.ix(d)] === 1
  }

  zoneLabelAt(d: number): string {
    const idx = segment(this.zonesDirected, d, (z) => z[0])
    return this.zonesDirected[idx]?.[3] ?? ''
  }

  curvatureAt(d: number): number {
    return this.curves[this.ix(d)]
  }

  gradePermille(d: number): number {
    return this.gradeProfile.gradientAt(d)
  }

  gradeSample(d: number, lookahead = 4000): GradeSample {
    return this.gradeProfile.sample(d, lookahead)
  }

  forwardProfile(d: number, horizon = 4000): ForwardProfile {
    return this.gradeProfile.forwardProfile(d, horizon)
  }

  frame(d: number): TrackFrame {
    const f = clamp((d + MARGIN) / STEP, 0, this.x.length - 1.001)
    const i = Math.floor(f)
    const t = f - i
    const x = mix(this.x[i], this.x[i + 1], t)
    const y = mix(this.y[i], this.y[i + 1], t)
    const z = mix(this.z[i], this.z[i + 1], t)
    const yaw = mixAngle(this.heading[i], this.heading[i + 1], t)
    const dx = -Math.sin(yaw)
    const dz = -Math.cos(yaw)
    const slope = this.gradeProfile.slopeAt(d)
    const pitch = Math.atan(slope)
    // Subtle HSR superelevation (cant) up to ~5 deg on curves
    const curv = mix(this.curves[i], this.curves[i + 1], t)
    const cant = clamp(curv * 140, -0.085, 0.085)
    return { x, y, z, dx, dz, yaw, pitch, cant }
  }

  nearestStation(d: number): CourseStation {
    let best = this.stations[0]
    let bestDist = Math.abs(d - best.d)
    for (let i = 1; i < this.stations.length; i++) {
      const dist = Math.abs(d - this.stations[i].d)
      if (dist < bestDist) {
        best = this.stations[i]
        bestDist = dist
      }
    }
    return best
  }
}
