import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const PROJECT_ROOT = resolve(__dirname, '..')

// Gyeongbu High-Speed Line MVP: Seoul -> Gwangmyeong -> Cheonan-Asan -> Osong (~124.7 km)
// Coordinates projected to local meters (East +X, North -Z) relative to Seoul Station.
const REF_LAT = 37.5547
const REF_LON = 126.9707
const EARTH_R = 6378137

function project(lat, lon) {
  const x = (lon - REF_LON) * (Math.PI / 180) * EARTH_R * Math.cos(REF_LAT * Math.PI / 180)
  const z = -(lat - REF_LAT) * (Math.PI / 180) * EARTH_R
  return [x, z]
}

// Control waypoints along actual Gyeongbu conventional + HSR corridor [lat, lon, approxKm, label]
const WAYPOINTS = [
  [37.5547, 126.9707, 0.0, '서울역'],
  [37.5301, 126.9648, 2.9, '용산'],
  [37.5175, 126.9535, 4.7, '한강철교'],
  [37.5156, 126.9076, 8.9, '영등포'],
  [37.4840, 126.8825, 13.0, '가산디지털'],
  [37.4567, 126.8940, 16.3, '금천구청 고속선 분기'],
  [37.4161, 126.8848, 22.0, '광명역'],
  [37.3620, 126.9010, 28.5, '안양/의왕 터널'],
  [37.2750, 126.9420, 39.0, '화성 고속선'],
  [37.1800, 127.0150, 52.0, '오산 서측'],
  [37.0550, 127.0650, 67.0, '평택 고가교'],
  [36.9350, 127.0950, 81.0, '안성천/천안 진입'],
  [36.7945, 127.1045, 96.0, '천안아산역'],
  [36.7250, 127.1950, 108.0, '천안터널/병천'],
  [36.6650, 127.2780, 118.0, '청주 서측 고가'],
  [36.6203, 127.3274, 124.7, '오송역'],
]

// Catmull-Rom interpolation for smooth high-speed curve geometry
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t
  const t3 = t2 * t
  return 0.5 * (
    (2 * p1) +
    (-p0 + p2) * t +
    (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
    (-p0 + 3 * p1 - 3 * p2 + p3) * t3
  )
}

const rawPts = WAYPOINTS.map(([lat, lon]) => project(lat, lon))
const dense = []
const SUBDIV = 28

for (let i = 0; i < rawPts.length - 1; i++) {
  const p0 = rawPts[Math.max(0, i - 1)]
  const p1 = rawPts[i]
  const p2 = rawPts[i + 1]
  const p3 = rawPts[Math.min(rawPts.length - 1, i + 2)]
  for (let s = 0; s < SUBDIV; s++) {
    const t = s / SUBDIV
    const x = catmullRom(p0[0], p1[0], p2[0], p3[0], t)
    const z = catmullRom(p0[1], p1[1], p2[1], p3[1], t)
    dense.push([x, z])
  }
}
dense.push(rawPts[rawPts.length - 1])

// Compute cumulative distance
let totalDist = 0
const path = [[Number(dense[0][0].toFixed(1)), Number(dense[0][1].toFixed(1)), 0]]
const waypointDistances = [0]

for (let i = 1; i < dense.length; i++) {
  const dx = dense[i][0] - dense[i - 1][0]
  const dz = dense[i][1] - dense[i - 1][1]
  totalDist += Math.hypot(dx, dz)
  path.push([Number(dense[i][0].toFixed(1)), Number(dense[i][1].toFixed(1)), Number(totalDist.toFixed(1))])
  if (i % SUBDIV === 0) {
    waypointDistances.push(totalDist)
  }
}

const seoulD = waypointDistances[0]
const gwangmyeongD = waypointDistances[6]
const cheonanD = waypointDistances[12]
const osongD = waypointDistances[15]

const stops = [
  {
    code: 'SEL',
    name: '서울',
    en: 'Seoul',
    d: Number(seoulD.toFixed(1)),
    x: Number(rawPts[0][0].toFixed(1)),
    y: Number(rawPts[0][1].toFixed(1)),
    style: 'ground',
    platformLength: 320,
    scheduleSec: 0,
  },
  {
    code: 'GMY',
    name: '광명',
    en: 'Gwangmyeong',
    d: Number(gwangmyeongD.toFixed(1)),
    x: Number(rawPts[6][0].toFixed(1)),
    y: Number(rawPts[6][1].toFixed(1)),
    style: 'underground',
    platformLength: 340,
    scheduleSec: 840, // 14 min
  },
  {
    code: 'CAA',
    name: '천안아산',
    en: 'Cheonan-Asan',
    d: Number(cheonanD.toFixed(1)),
    x: Number(rawPts[12][0].toFixed(1)),
    y: Number(rawPts[12][1].toFixed(1)),
    style: 'elevated',
    platformLength: 340,
    scheduleSec: 2100, // +21 min (total 35 min)
  },
  {
    code: 'OSG',
    name: '오송',
    en: 'Osong',
    d: Number(osongD.toFixed(1)),
    x: Number(rawPts[15][0].toFixed(1)),
    y: Number(rawPts[15][1].toFixed(1)),
    style: 'elevated',
    platformLength: 340,
    scheduleSec: 2700, // +10 min (total 45 min)
  },
]

// Zones: [startMeters, envType ('open'|'tunnel'|'bridge'|'viaduct'), speedLimitKmh, label]
const zones = [
  [0, 'open', 80, '서울역 구내'],
  [900, 'open', 110, '서울~용산 기존선'],
  [3300, 'bridge', 110, '한강철교'],
  [4800, 'open', 120, '노량진~영등포 기존선'],
  [9800, 'open', 130, '신도림~가산 기존선'],
  [14800, 'open', 150, '금천구청 고속선 분기'],
  [16400, 'tunnel', 230, '일직터널 진입'],
  [gwangmyeongD - 1800, 'tunnel', 170, '광명역 진입 감속'],
  [gwangmyeongD - 500, 'tunnel', 130, '광명역 구내'],
  [gwangmyeongD + 500, 'tunnel', 230, '소하·일직 장대터널'],
  [gwangmyeongD + 4200, 'tunnel', 300, '안양터널 (고속선 300)'],
  [gwangmyeongD + 9800, 'viaduct', 300, '의왕·군포 고속고가'],
  [gwangmyeongD + 16000, 'tunnel', 300, '수원 서측 터널'],
  [gwangmyeongD + 21500, 'open', 300, '화성 고속전용선'],
  [gwangmyeongD + 31000, 'viaduct', 300, '오산·진위천 고속고가'],
  [gwangmyeongD + 41000, 'open', 300, '평택 평야 고속구간'],
  [gwangmyeongD + 51000, 'bridge', 300, '안성천 고속교량'],
  [gwangmyeongD + 54500, 'viaduct', 300, '아산 고속고가'],
  [cheonanD - 4500, 'viaduct', 230, '천안아산 진입 감속'],
  [cheonanD - 1200, 'viaduct', 170, '천안아산역 구내'],
  [cheonanD + 900, 'viaduct', 300, '천안아산 출발 가속'],
  [cheonanD + 4800, 'tunnel', 300, '천안 장대터널'],
  [cheonanD + 11500, 'open', 300, '병천·청주 고속선'],
  [cheonanD + 17500, 'viaduct', 300, '미호강 고속고가교'],
  [osongD - 4200, 'viaduct', 230, '오송역 진입 감속'],
  [osongD - 1200, 'viaduct', 170, '오송역 구내'],
]

// Realistic HSR grade segments (permille ‰, max ±25‰)
// We integrate elevation continuously from start elevation 28m (Seoul Station)
const rawGrades = [
  [0, 3200, 0, '서울~용산 평탄'],
  [3200, 4900, 4, '한강철교 접근'],
  [4900, 10000, -2, '영등포 도심'],
  [10000, 15200, 6, '가산~금천구청'],
  [15200, gwangmyeongD - 800, -14, '일직터널 하구배 (광명 지하 진입)'],
  [gwangmyeongD - 800, gwangmyeongD + 800, 0, '광명역 정거장'],
  [gwangmyeongD + 800, gwangmyeongD + 5800, 22, '소하터널 상구배 (22‰)'],
  [gwangmyeongD + 5800, gwangmyeongD + 11500, -12, '안양~의왕 완만 하구배'],
  [gwangmyeongD + 11500, gwangmyeongD + 17800, 15, '화성 구릉 상구배'],
  [gwangmyeongD + 17800, gwangmyeongD + 24000, -18, '화성 서측 하구배'],
  [gwangmyeongD + 24000, gwangmyeongD + 36000, -4, '오산~평택 완만 평야'],
  [gwangmyeongD + 36000, gwangmyeongD + 48000, 0, '평택 고속 평탄 구간'],
  [gwangmyeongD + 48000, gwangmyeongD + 56000, 10, '안성천 교량 접근'],
  [gwangmyeongD + 56000, cheonanD - 1000, -6, '천안아산 진입'],
  [cheonanD - 1000, cheonanD + 1000, 0, '천안아산역 정거장'],
  [cheonanD + 1000, cheonanD + 7200, 24, '천안터널 급상구배 (24‰)'],
  [cheonanD + 7200, cheonanD + 13500, -20, '천안터널 출구 하구배 (-20‰)'],
  [cheonanD + 13500, cheonanD + 21000, -5, '청주 서측 완만 구간'],
  [cheonanD + 21000, osongD - 1000, 8, '오송 고가 진입'],
  [osongD - 1000, totalDist + 2000, 0, '오송역 정거장'],
]

let elev = 28.0
const grades = rawGrades.map(([start, end, permille, section]) => {
  const seg = {
    distanceStart: Number(start.toFixed(1)),
    distanceEnd: Number(end.toFixed(1)),
    gradientPermille: permille,
    elevation: Number(elev.toFixed(2)),
    type: permille > 0.5 ? 'UPHILL' : permille < -0.5 ? 'DOWNHILL' : 'LEVEL',
    reliability: 'ESTIMATED',
    section,
  }
  elev += ((end - start) * permille) / 1000
  return seg
})

const output = {
  code: 'KTX-GB',
  name: '경부고속선',
  en: 'Gyeongbu High-Speed Line',
  color: '#0052A4',
  accent: '#38BDF8',
  maxSpeedKmh: 300,
  length: Number(totalDist.toFixed(1)),
  stops,
  path,
  zones: zones.map(([d, env, kmh, label]) => [Number(d.toFixed(1)), env, kmh, label]),
  grades,
}

const outDir = resolve(PROJECT_ROOT, 'public/data')
await mkdir(outDir, { recursive: true })
const outPath = resolve(outDir, 'ktx-gyeongbu.json')
await writeFile(outPath, JSON.stringify(output))
console.log(
  `Built ${outPath}: ${(totalDist / 1000).toFixed(2)} km, ${stops.length} stations, ${path.length} path points, ${zones.length} zones, ${grades.length} grade segments.`
)
