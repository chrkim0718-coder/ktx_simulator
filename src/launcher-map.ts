import type { Dir, RouteData } from './lines.ts'

export interface LauncherMapOptions {
  route: RouteData
  selectedStopIndex: number
  dir: Dir
  onSelectStop: (index: number) => void
}

/**
 * Full-screen interactive dark vector route map (styled as a twin to metro2.chatgpts.kr)
 * showing the real projected Gyeongbu HSR corridor, major rivers, clickable station pins,
 * and 6 live-animated KTX-Sancheon trains cruising in both directions.
 */
export class KtxLauncherMap {
  private readonly canvas: HTMLCanvasElement
  private readonly ctx: CanvasRenderingContext2D
  private readonly route: RouteData
  private selectedStopIndex: number
  private readonly onSelectStop: (idx: number) => void

  private zoom = 1.0
  private panX = 0
  private panY = 0
  private dragging = false
  private lastX = 0
  private lastY = 0
  private raf = 0
  private startMs = performance.now()
  private stopScreenPts: { x: number; y: number; index: number }[] = []

  // Bounds of projected route
  private minX = 0
  private maxX = 1
  private minZ = 0
  private maxZ = 1

  constructor(container: HTMLElement, opts: LauncherMapOptions) {
    this.route = opts.route
    this.selectedStopIndex = opts.selectedStopIndex
    this.onSelectStop = opts.onSelectStop

    this.canvas = document.createElement('canvas')
    this.canvas.className = 'launcher-map-canvas'
    container.appendChild(this.canvas)
    this.ctx = this.canvas.getContext('2d')!

    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity
    for (const [x, z] of this.route.path) {
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (z < minZ) minZ = z
      if (z > maxZ) maxZ = z
    }
    this.minX = minX
    this.maxX = maxX
    this.minZ = minZ
    this.maxZ = maxZ

    this.bindEvents()
    this.resize()
    this.loop()
  }

  setSelection(stopIndex: number, _dir: Dir) {
    this.selectedStopIndex = stopIndex
  }

  zoomBy(factor: number) {
    this.zoom = Math.max(0.6, Math.min(3.5, this.zoom * factor))
  }

  resetView() {
    this.zoom = 1.0
    this.panX = 0
    this.panY = 0
  }

  private resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const w = Math.max(1, window.innerWidth)
    const h = Math.max(1, window.innerHeight)
    this.canvas.width = Math.round(w * dpr)
    this.canvas.height = Math.round(h * dpr)
    this.canvas.style.width = `${w}px`
    this.canvas.style.height = `${h}px`
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  }

  private bindEvents() {
    window.addEventListener('resize', this.resize)
    this.canvas.addEventListener('pointerdown', (e) => {
      // Check station hit first
      for (const pt of this.stopScreenPts) {
        if (Math.hypot(e.clientX - pt.x, e.clientY - pt.y) < 26) {
          this.onSelectStop(pt.index)
          return
        }
      }
      this.dragging = true
      this.lastX = e.clientX
      this.lastY = e.clientY
    })
    window.addEventListener('pointermove', (e) => {
      if (!this.dragging) return
      this.panX += e.clientX - this.lastX
      this.panY += e.clientY - this.lastY
      this.lastX = e.clientX
      this.lastY = e.clientY
    })
    window.addEventListener('pointerup', () => {
      this.dragging = false
    })
    this.canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault()
        this.zoomBy(e.deltaY < 0 ? 1.12 : 0.89)
      },
      { passive: false }
    )
  }

  private project(wx: number, wz: number, w: number, h: number): [number, number] {
    const spanX = Math.max(1, this.maxX - this.minX)
    const spanZ = Math.max(1, this.maxZ - this.minZ)
    // Reserve left 340px for floating card on desktop
    const leftPad = w > 900 ? 390 : 48
    const availW = Math.max(200, w - leftPad - 90)
    const availH = Math.max(200, h - 180)
    const baseScale = Math.min(availW / spanX, availH / spanZ) * this.zoom
    const cx = leftPad + availW / 2 + this.panX
    const cy = 96 + availH / 2 + this.panY
    const midX = (this.minX + this.maxX) / 2
    const midZ = (this.minZ + this.maxZ) / 2
    return [cx + (wx - midX) * baseScale, cy + (wz - midZ) * baseScale]
  }

  private loop = () => {
    this.raf = requestAnimationFrame(this.loop)
    this.draw()
  }

  private draw() {
    const ctx = this.ctx
    const w = window.innerWidth
    const h = window.innerHeight
    const t = (performance.now() - this.startMs) * 0.001

    // 1) Deep dark cartographic map background (metro2 aesthetic)
    ctx.fillStyle = '#0c131d'
    ctx.fillRect(0, 0, w, h)

    // Subtle map grid lines
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.055)'
    ctx.lineWidth = 1
    const gridStep = 48 * this.zoom
    if (gridStep > 18) {
      const gx0 = ((this.panX % gridStep) + gridStep) % gridStep
      const gy0 = ((this.panY % gridStep) + gridStep) % gridStep
      ctx.beginPath()
      for (let x = gx0; x < w; x += gridStep) {
        ctx.moveTo(x, 0)
        ctx.lineTo(x, h)
      }
      for (let y = gy0; y < h; y += gridStep) {
        ctx.moveTo(0, y)
        ctx.lineTo(w, y)
      }
      ctx.stroke()
    }

    // 2) Stylized waterways (Han River near Seoul + Anseongcheon + Miho River)
    const drawRiver = (zVal: number, thickness: number, label: string) => {
      const [x1, y1] = this.project(this.minX - 45000, zVal - 2500, w, h)
      const [x2, y2] = this.project((this.minX + this.maxX) * 0.4, zVal + 1800, w, h)
      const [x3, y3] = this.project(this.maxX + 45000, zVal - 1500, w, h)
      ctx.save()
      ctx.strokeStyle = 'rgba(26, 56, 92, 0.62)'
      ctx.lineWidth = Math.max(8, thickness * this.zoom)
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(x1, y1)
      ctx.quadraticCurveTo(x2, y2, x3, y3)
      ctx.stroke()
      ctx.fillStyle = 'rgba(96, 165, 250, 0.35)'
      ctx.font = '600 11px sans-serif'
      ctx.fillText(label, x2 + 40, y2 - 10)
      ctx.restore()
    }
    drawRiver(4200, 26, '한강 Han River')
    drawRiver(72000, 14, '안성천')
    drawRiver(96000, 14, '미호강')

    // 3) Glowing Gyeongbu HSR Korail Blue Route Line
    const path = this.route.path
    ctx.save()
    ctx.beginPath()
    for (let i = 0; i < path.length; i++) {
      const [sx, sy] = this.project(path[i][0], path[i][1], w, h)
      if (i === 0) ctx.moveTo(sx, sy)
      else ctx.lineTo(sx, sy)
    }
    // Outer soft blue glow
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)'
    ctx.lineWidth = 10
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    ctx.stroke()
    // Core vibrant Korail KTX blue line
    ctx.strokeStyle = '#0ea5e9'
    ctx.lineWidth = 4
    ctx.stroke()
    ctx.restore()

    // Intermediate passing landmark labels along the route
    const landmarks: [number, string][] = [
      [4000, '한강철교'],
      [16300, '금천구청 분기'],
      [42000, '화성 고속선 (300 km/h)'],
      [67000, '평택 고가교'],
    ]
    ctx.font = '500 11px sans-serif'
    ctx.fillStyle = 'rgba(148, 163, 184, 0.72)'
    for (const [ld, label] of landmarks) {
      const idx = Math.min(path.length - 1, Math.floor((ld / this.route.length) * (path.length - 1)))
      const [lx, ly] = this.project(path[idx][0], path[idx][1], w, h)
      ctx.fillText(`· ${label}`, lx + 12, ly + 4)
    }

    // 4) 6 Live Animated KTX-Sancheon Trains gliding along the line (3 하행 + 3 상행)
    for (let k = 0; k < 6; k++) {
      const down = k < 3
      const frac = down ? ((t * 0.022 + k * 0.33) % 1) : (1 - ((t * 0.022 + (k - 3) * 0.33 + 0.16) % 1))
      const fIdx = frac * (path.length - 2)
      const i0 = Math.floor(fIdx)
      const u = fIdx - i0
      const wx = path[i0][0] + (path[i0 + 1][0] - path[i0][0]) * u
      const wz = path[i0][1] + (path[i0 + 1][1] - path[i0][1]) * u
      const [tx, ty] = this.project(wx, wz, w, h)
      const [nx, ny] = this.project(path[i0 + 1][0], path[i0 + 1][1], w, h)
      const ang = Math.atan2(ny - ty, nx - tx) + (down ? 0 : Math.PI)

      ctx.save()
      ctx.translate(tx, ty)
      ctx.rotate(ang)
      ctx.fillStyle = down ? '#fbbf24' : '#38bdf8'
      ctx.beginPath()
      ctx.moveTo(8, 0)
      ctx.lineTo(-6, -5)
      ctx.lineTo(-3, 0)
      ctx.lineTo(-6, 5)
      ctx.closePath()
      ctx.fill()
      ctx.restore()
    }

    // 5) Clickable Station Pins & Selected Station Callout Badge
    this.stopScreenPts = []
    this.route.stops.forEach((st, idx) => {
      const [sx, sy] = this.project(st.x, st.y, w, h)
      this.stopScreenPts.push({ x: sx, y: sy, index: idx })
      const selected = idx === this.selectedStopIndex

      if (selected) {
        const pulse = 13 + Math.sin(t * 4) * 3
        ctx.fillStyle = 'rgba(56, 189, 248, 0.28)'
        ctx.beginPath()
        ctx.arc(sx, sy, pulse, 0, Math.PI * 2)
        ctx.fill()
      }

      // Station marker square/circle
      ctx.fillStyle = selected ? '#0052a4' : '#0f172a'
      ctx.strokeStyle = selected ? '#ffffff' : '#38bdf8'
      ctx.lineWidth = selected ? 3 : 2
      ctx.beginPath()
      ctx.arc(sx, sy, selected ? 9 : 6, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()

      if (selected) {
        // Floating white pill callout matching metro2.chatgpts.kr!
        const tag = `${st.code}  ${st.name}`
        ctx.font = 'bold 13px -apple-system, BlinkMacSystemFont, sans-serif'
        const tw = ctx.measureText(tag).width + 24
        const bx = sx - tw / 2
        const by = sy - 42
        ctx.fillStyle = '#ffffff'
        ctx.beginPath()
        ctx.roundRect(bx, by, tw, 26, 8)
        ctx.fill()
        ctx.fillStyle = '#0052a4'
        ctx.fillText(st.code, bx + 10, by + 17)
        ctx.fillStyle = '#0f172a'
        ctx.fillText(st.name, bx + 42, by + 17)
      } else {
        ctx.font = 'bold 13px -apple-system, BlinkMacSystemFont, sans-serif'
        ctx.fillStyle = '#e2e8f0'
        ctx.fillText(st.name, sx + 14, sy + 5)
        ctx.font = '11px monospace'
        ctx.fillStyle = '#94a3b8'
        ctx.fillText(`${(st.d / 1000).toFixed(1)} km`, sx + 14, sy + 19)
      }
    })
  }

  dispose() {
    cancelAnimationFrame(this.raf)
    window.removeEventListener('resize', this.resize)
    this.canvas.remove()
  }
}
