import type { Course } from './course.ts'
import { clamp } from './lines.ts'

/**
 * TVM-430 / ATC In-Cab Signaling System (adapted for Gyeongbu High-Speed Line).
 * Standard KTX TVM-430 speed steps: 300 -> 270 -> 230 -> 170 -> 130 -> 80 -> 30 -> 0 km/h.
 */
export const TVM_STEPS = [300, 270, 230, 170, 130, 80, 30, 0] as const

export type AtcAspect = 'clear' | 'announce' | 'warning' | 'intervene'

export interface AtcState {
  /** Current block permitted speed (km/h) */
  permittedKmh: number
  /** Next block target speed (km/h) */
  nextTargetKmh: number
  /** Distance to next speed reduction or stop (m) */
  distanceToNext: number
  /** Continuous braking curve ceiling at current position (km/h) */
  curveLimitKmh: number
  /** Current visual aspect for TVM-430 cab display */
  aspect: AtcAspect
  /** True when speed exceeds permitted speed + 5 km/h */
  overspeedWarn: boolean
  /** True when ATC emergency/service brake intervention is active */
  intervening: boolean
}

function quantizeTvm(kmh: number): number {
  for (let i = 0; i < TVM_STEPS.length; i++) {
    if (kmh >= TVM_STEPS[i] - 1) return TVM_STEPS[i]
  }
  return 0
}

/**
 * Compute TVM-430 cab signal state at current longitudinal position `d`
 * given distance to next scheduled stop `distToStop` and current speed `speedKmh`.
 */
export function evaluateAtc(
  course: Course,
  d: number,
  distToStop: number,
  speedKmh: number
): AtcState {
  const localLimit = course.limitAt(d)
  // Conservative service deceleration for ATC braking curve (0.58 m/s²)
  const aCurve = 0.58

  // Scan ahead up to 5.5 km to find the tightest speed restriction or station stop
  let minCurveMs = localLimit / 3.6
  let nextRestrictionKmh = localLimit
  let nextRestrictionDist = Math.max(0, distToStop)

  // 1) Station stop target (0 km/h at distToStop)
  if (distToStop <= 5800) {
    const vStopMs = Math.sqrt(2 * aCurve * Math.max(0, distToStop - 10))
    if (vStopMs < minCurveMs) {
      minCurveMs = vStopMs
      nextRestrictionKmh = 0
      nextRestrictionDist = Math.max(0, distToStop)
    }
  }

  // 2) Upcoming line speed limit reductions
  for (let offset = 150; offset <= 5500; offset += 150) {
    const aheadLimit = course.limitAt(d + offset)
    if (aheadLimit < localLimit) {
      const vTarget = aheadLimit / 3.6
      const vAllowed = Math.sqrt(vTarget * vTarget + 2 * aCurve * offset)
      if (vAllowed < minCurveMs) {
        minCurveMs = vAllowed
        nextRestrictionKmh = aheadLimit
        nextRestrictionDist = offset
      }
    }
  }

  const curveLimitKmh = clamp(minCurveMs * 3.6, 0, localLimit)
  const permittedKmh = Math.min(quantizeTvm(localLimit), quantizeTvm(curveLimitKmh + 18))
  const nextTargetKmh = Math.min(permittedKmh, quantizeTvm(nextRestrictionKmh))

  const overspeedWarn = speedKmh > permittedKmh + 5
  const intervening = speedKmh > permittedKmh + 12

  let aspect: AtcAspect = 'clear'
  if (intervening) aspect = 'intervene'
  else if (overspeedWarn) aspect = 'warning'
  else if (nextTargetKmh < permittedKmh) aspect = 'announce'

  return {
    permittedKmh,
    nextTargetKmh,
    distanceToNext: nextRestrictionDist,
    curveLimitKmh,
    aspect,
    overspeedWarn,
    intervening,
  }
}
