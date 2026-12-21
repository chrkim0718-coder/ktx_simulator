import { clamp, mix, smoothstep, type Dir, type GradeSegmentData } from './lines.ts'

export type GradeType = 'UPHILL' | 'DOWNHILL' | 'LEVEL'

export interface UpcomingGradeChange {
  distance: number
  gradientPermille: number
  type: GradeType
}

export interface GradeSample {
  gradientPermille: number
  rawGradientPermille: number
  slope: number
  elevation: number
  type: GradeType
  nextChange: UpcomingGradeChange | null
}

export interface ForwardProfilePoint {
  offset: number
  relElevation: number
  gradientPermille: number
  type: GradeType
}

export interface ForwardGradeMarker {
  offset: number
  relElevation: number
  gradientPermille: number
  type: GradeType
}

export interface ForwardProfile {
  horizon: number
  points: ForwardProfilePoint[]
  markers: ForwardGradeMarker[]
}

export const GRAVITY = 9.80665
const MAX_TRANSITION_HALF = 120 // HSR vertical curve half-length (m)
export const LEVEL_THRESHOLD_PERMILLE = 0.5

export function classifyGrade(gradientPermille: number, threshold = LEVEL_THRESHOLD_PERMILLE): GradeType {
  if (gradientPermille > threshold) return 'UPHILL'
  if (gradientPermille < -threshold) return 'DOWNHILL'
  return 'LEVEL'
}

export function gradeAcceleration(gradientPermille: number): number {
  if (gradientPermille === 0) return 0
  const slope = gradientPermille / 1000
  const sinTheta = slope / Math.hypot(1, slope)
  return -GRAVITY * sinTheta
}

export class GradeProfile {
  readonly dir: Dir
  readonly length: number
  readonly segments: readonly GradeSegmentData[]
  private readonly boundaries: Float64Array
  private readonly transitionHalf: Float64Array

  constructor(canonicalSegments: readonly GradeSegmentData[], totalLength: number, dir: Dir) {
    this.dir = dir
    this.length = totalLength

    const directed: GradeSegmentData[] =
      dir === 1
        ? canonicalSegments.map((s) => ({ ...s }))
        : [...canonicalSegments]
            .reverse()
            .map((s) => {
              const start = Math.max(0, totalLength - s.distanceEnd)
              const end = Math.min(totalLength, totalLength - s.distanceStart)
              const g = -s.gradientPermille
              const endElev = s.elevation + ((s.distanceEnd - s.distanceStart) * s.gradientPermille) / 1000
              return {
                distanceStart: start,
                distanceEnd: end,
                gradientPermille: g,
                elevation: endElev,
                type: classifyGrade(g),
                reliability: s.reliability,
                section: s.section,
              }
            })
            .filter((s) => s.distanceEnd > s.distanceStart)

    this.segments = directed
    const n = directed.length
    this.boundaries = new Float64Array(n + 1)
    this.transitionHalf = new Float64Array(n + 1)
    for (let i = 0; i < n; i++) {
      this.boundaries[i] = directed[i].distanceStart
    }
    this.boundaries[n] = n > 0 ? directed[n - 1].distanceEnd : totalLength

    for (let i = 1; i < n; i++) {
      const prevLen = directed[i - 1].distanceEnd - directed[i - 1].distanceStart
      const nextLen = directed[i].distanceEnd - directed[i].distanceStart
      this.transitionHalf[i] = Math.min(MAX_TRANSITION_HALF, prevLen * 0.35, nextLen * 0.35)
    }
  }

  private segmentIndex(d: number): number {
    const n = this.segments.length
    if (n <= 1) return 0
    let lo = 0
    let hi = n - 1
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1
      if (this.boundaries[mid] <= d) lo = mid
      else hi = mid - 1
    }
    return lo
  }

  gradientAt(d: number): number {
    const n = this.segments.length
    if (n === 0) return 0
    const x = clamp(d, this.boundaries[0], this.boundaries[n])
    const idx = this.segmentIndex(x)
    const seg = this.segments[idx]
    const g = seg.gradientPermille

    if (idx > 0) {
      const half = this.transitionHalf[idx]
      const distFromStart = x - seg.distanceStart
      if (half > 0 && distFromStart < half) {
        const prevG = this.segments[idx - 1].gradientPermille
        const t = smoothstep(-half, half, distFromStart)
        return mix(prevG, g, t)
      }
    }
    if (idx + 1 < n) {
      const half = this.transitionHalf[idx + 1]
      const distToEnd = seg.distanceEnd - x
      if (half > 0 && distToEnd < half) {
        const nextG = this.segments[idx + 1].gradientPermille
        const t = smoothstep(-half, half, -distToEnd)
        return mix(g, nextG, t)
      }
    }
    return g
  }

  slopeAt(d: number): number {
    return this.gradientAt(d) / 1000
  }

  elevationAt(d: number): number {
    const n = this.segments.length
    if (n === 0) return 0
    const x = clamp(d, this.boundaries[0], this.boundaries[n])
    const idx = this.segmentIndex(x)
    const seg = this.segments[idx]
    return seg.elevation + ((x - seg.distanceStart) * seg.gradientPermille) / 1000
  }

  sample(d: number, lookahead = 4000): GradeSample {
    const g = this.gradientAt(d)
    const idx = this.segmentIndex(clamp(d, this.boundaries[0], this.boundaries[this.segments.length]))
    const raw = this.segments[idx]?.gradientPermille ?? 0
    let nextChange: UpcomingGradeChange | null = null
    for (let i = idx + 1; i < this.segments.length; i++) {
      const dist = this.segments[i].distanceStart - d
      if (dist > lookahead) break
      if (Math.abs(this.segments[i].gradientPermille - raw) >= 1) {
        nextChange = {
          distance: dist,
          gradientPermille: this.segments[i].gradientPermille,
          type: classifyGrade(this.segments[i].gradientPermille),
        }
        break
      }
    }
    return {
      gradientPermille: g,
      rawGradientPermille: raw,
      slope: g / 1000,
      elevation: this.elevationAt(d),
      type: classifyGrade(g),
      nextChange,
    }
  }

  forwardProfile(d: number, horizon = 4000, samples = 48): ForwardProfile {
    const baseElev = this.elevationAt(d)
    const points: ForwardProfilePoint[] = []
    for (let i = 0; i <= samples; i++) {
      const offset = (horizon * i) / samples
      const pos = d + offset
      const g = this.gradientAt(pos)
      points.push({
        offset,
        relElevation: this.elevationAt(pos) - baseElev,
        gradientPermille: g,
        type: classifyGrade(g),
      })
    }
    const markers: ForwardGradeMarker[] = []
    for (const seg of this.segments) {
      const offset = seg.distanceStart - d
      if (offset > 150 && offset < horizon - 100) {
        markers.push({
          offset,
          relElevation: this.elevationAt(seg.distanceStart) - baseElev,
          gradientPermille: seg.gradientPermille,
          type: classifyGrade(seg.gradientPermille),
        })
      }
    }
    return { horizon, points, markers }
  }
}
