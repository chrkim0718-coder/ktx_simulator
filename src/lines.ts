export type Dir = 1 | -1

export type StationStyle = 'ground' | 'underground' | 'elevated'
export type EnvType = 'open' | 'tunnel' | 'bridge' | 'viaduct'

export interface Stop {
  code: string
  name: string
  en: string
  d: number
  x: number
  y: number
  style: StationStyle
  platformLength: number
  scheduleSec: number
}

export type PathPoint = [x: number, z: number, d: number]
export type ZoneEntry = [d: number, env: EnvType, limitKmh: number, label: string]

export interface GradeSegmentData {
  distanceStart: number
  distanceEnd: number
  gradientPermille: number
  elevation: number
  type: 'UPHILL' | 'DOWNHILL' | 'LEVEL'
  reliability: 'VERIFIED' | 'ESTIMATED'
  section?: string
}

export interface RouteData {
  code: string
  name: string
  en: string
  color: string
  accent: string
  maxSpeedKmh: number
  length: number
  stops: Stop[]
  path: PathPoint[]
  zones: ZoneEntry[]
  grades: GradeSegmentData[]
}

export interface Journey {
  route: RouteData
  startIndex: number
  endIndex: number
  dir: Dir
}

export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}

export function formatDistance(m: number): string {
  if (Math.abs(m) >= 1000) return (m / 1000).toFixed(1) + ' km'
  return Math.round(m) + ' m'
}

export function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec))
  const mm = Math.floor(s / 60)
  const ss = s % 60
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`
}

export function formatDelta(sec: number): string {
  const rounded = Math.round(sec)
  if (Math.abs(rounded) < 2) return '정시'
  const sign = rounded > 0 ? '+' : '-'
  const abs = Math.abs(rounded)
  if (abs >= 60) {
    const m = Math.floor(abs / 60)
    const s = abs % 60
    return `${sign}${m}분 ${s}초`
  }
  return `${sign}${abs}초`
}

export function segment<T>(arr: readonly T[], d: number, key: (x: T) => number): number {
  let lo = 0
  let hi = arr.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (key(arr[mid]) <= d) lo = mid
    else hi = mid
  }
  return lo
}

export async function loadRouteData(): Promise<RouteData> {
  const res = await fetch('/data/ktx-gyeongbu.json')
  if (!res.ok) throw new Error(`Failed to load route data: HTTP ${res.status}`)
  return (await res.json()) as RouteData
}
