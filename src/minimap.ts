import type { Simulation } from './simulation.ts'

/**
 * Live Gyeongbu HSR Route Minimap (inspired by kuris/fableflight's minimap).
 * Renders the actual projected Seoul -> Gwangmyeong -> Cheonan-Asan -> Osong alignment
 * with real-time KTX position dot and station markers.
 */
export function renderRouteMinimapSvg(sim: Simulation): string {
  const path = sim.course.route.path
  if (path.length < 2) return ''

  let minX = Infinity
  let maxX = -Infinity
  let minZ = Infinity
  let maxZ = -Infinity
  for (const [x, z] of path) {
    if (x < minX) minX = x
    if (x > maxX) maxX = x
    if (z < minZ) minZ = z
    if (z > maxZ) maxZ = z
  }

  const w = 136
  const h = 152
  const pad = 16
  const spanX = Math.max(1, maxX - minX)
  const spanZ = Math.max(1, maxZ - minZ)
  const scale = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanZ)
  const offX = (w - spanX * scale) / 2
  const offY = (h - spanZ * scale) / 2

  const px = (x: number) => offX + (x - minX) * scale
  const py = (z: number) => offY + (z - minZ) * scale

  // Downsample polyline for ultra-fast SVG rendering
  let dAttr = ''
  const step = Math.max(1, Math.floor(path.length / 70))
  for (let i = 0; i < path.length; i += step) {
    const [x, z] = path[i]
    dAttr += `${i === 0 ? 'M' : 'L'}${px(x).toFixed(1)} ${py(z).toFixed(1)} `
  }
  const last = path[path.length - 1]
  dAttr += `L${px(last[0]).toFixed(1)} ${py(last[1]).toFixed(1)}`

  // Station dots + Korean labels
  const stationsSvg = sim.course.route.stops
    .map((st) => {
      const cx = px(st.x).toFixed(1)
      const cy = py(st.y).toFixed(1)
      const active = sim.target.stop.code === st.code
      return `<circle cx="${cx}" cy="${cy}" r="${active ? 4 : 3}" fill="${active ? '#38bdf8' : '#e2e8f0'}" stroke="#07111e" stroke-width="1.2"/>
        <text x="${(Number(cx) + 6).toFixed(1)}" y="${(Number(cy) + 3).toFixed(1)}" fill="${active ? '#7dd3fc' : '#cbd5e1'}" font-size="9.5" font-weight="600">${st.name}</text>`
    })
    .join('')

  // Live KTX train position projected from Course.frame
  const f = sim.course.frame(sim.position)
  const tx = px(f.x).toFixed(1)
  const ty = py(f.z).toFixed(1)

  return `<svg viewBox="0 0 ${w} ${h}" class="minimap-svg" aria-label="경부고속선 실시간 노선도">
    <path d="${dAttr}" fill="none" stroke="rgba(148,163,184,0.35)" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="${dAttr}" fill="none" stroke="#0052a4" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
    ${stationsSvg}
    <circle cx="${tx}" cy="${ty}" r="6.5" fill="rgba(56,189,248,0.28)"/>
    <circle cx="${tx}" cy="${ty}" r="3.6" fill="#38bdf8" stroke="#ffffff" stroke-width="1.5"/>
  </svg>`
}
