import * as T from 'three'
import type { Course } from '../course.ts'
import { carCenterOffsets, KTX_SANCHEON, type KtxTrainSpec } from './fleet.ts'
import { formatClock } from '../lines.ts'
import { buildKtxCabInterior } from './ktx-cab.ts'
import { buildKtxCabinInterior } from './ktx-interior.ts'

export interface CabLiveState {
  speedKmh: number
  permittedKmh: number
  nextTargetKmh: number
  notch: number
  elapsedSec: number
  raining: boolean
  timeSec: number
}

export interface KtxTrainModel {
  root: T.Group
  cars: T.Group[]
  specs: ReturnType<typeof carCenterOffsets>
  masterHandle: T.Object3D
  headlightL: T.SpotLight
  headlightR: T.SpotLight
  cabInterior: T.Group
  setCabMode: (inCab: boolean) => void
  update: (course: Course, position: number, live: CabLiveState, inTunnel: boolean) => void
  dispose: () => void
}

/** Smooth rounded-shoulder KTX-Sancheon aerodynamic fuselage cross-section */
function createFuselageGeo(W: number, H: number, F: number, length: number): T.ExtrudeGeometry {
  const hw = W / 2
  const bodyH = H - F
  const shape = new T.Shape()
  shape.moveTo(-hw * 0.92, 0)
  shape.lineTo(hw * 0.92, 0)
  shape.quadraticCurveTo(hw, 0.14, hw, 0.42) // lower skirt tumblehome
  shape.lineTo(hw, bodyH - 0.46)
  shape.quadraticCurveTo(hw, bodyH - 0.08, hw * 0.62, bodyH) // rounded roof shoulder
  shape.lineTo(-hw * 0.62, bodyH)
  shape.quadraticCurveTo(-hw, bodyH - 0.08, -hw, bodyH - 0.46)
  shape.lineTo(-hw, 0.42)
  shape.quadraticCurveTo(-hw, 0.14, -hw * 0.92, 0)
  shape.closePath()

  const geo = new T.ExtrudeGeometry(shape, { depth: length, bevelEnabled: false, curveSegments: 8 })
  geo.translate(0, F, -length / 2)
  return geo
}

/** True multi-station lofted 3D aerodynamic KTX-Sancheon shark/duckbill nose hull */
function createLoftedKtxNose(W: number, H: number, F: number, noseLen: number): T.BufferGeometry {
  const stations = 14
  const ringPts = 16
  const bodyH = H - F
  const hw = W / 2

  const positions: number[] = []
  const indices: number[] = []

  for (let s = 0; s <= stations; s++) {
    const t = s / stations // 0 = rear bulkhead joining cab, 1 = sleek pointed tip
    const z = -t * noseLen

    // Width tapers smoothly (clamped >= 0 to prevent NaN vertices at nose tip t=1)
    const scaleX = Math.pow(Math.max(0, 1 - t * t), 0.62) * (1 - 0.18 * t) + 0.04 * (1 - t)
    // Top roof drops sharply through windshield zone (t=0..0.42) then glides smoothly to snout
    const topH =
      t < 0.42
        ? bodyH * (1 - 0.56 * Math.pow(t / 0.42, 1.35))
        : bodyH * 0.44 * Math.pow(Math.max(0, 1 - (t - 0.42) / 0.58), 0.72)
    // Lower skirt rises slightly at the aerodynamic cowcatcher nose tip
    const botY = F + 0.16 * Math.pow(t, 2.2)

    for (let r = 0; r < ringPts; r++) {
      const ang = (r / ringPts) * Math.PI * 2 // 0 = right, PI/2 = top, PI = left, 3PI/2 = bottom
      const ca = Math.cos(ang)
      const sa = Math.sin(ang)
      // Superellipse cross-section for sleek modern high-speed rail curvature
      const sx = Math.sign(ca) * Math.pow(Math.abs(ca), 0.75) * hw * Math.max(0.05, scaleX)
      const sy =
        sa >= 0
          ? botY + Math.max(0.12, topH) * (0.45 + 0.55 * Math.pow(sa, 0.78))
          : botY + Math.max(0.12, topH) * (0.45 - 0.45 * Math.pow(-sa, 0.85))
      positions.push(sx, sy, z)
    }
  }

  for (let s = 0; s < stations; s++) {
    for (let r = 0; r < ringPts; r++) {
      const rn = (r + 1) % ringPts
      const a = s * ringPts + r
      const b = s * ringPts + rn
      const c = (s + 1) * ringPts + rn
      const d = (s + 1) * ringPts + r
      indices.push(a, d, b, b, d, c)
    }
  }

  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

function makeBulkheadDisplayTexture(): T.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 96
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#071324'
  ctx.fillRect(0, 0, 512, 96)
  ctx.strokeStyle = '#38bdf8'
  ctx.lineWidth = 3
  ctx.strokeRect(4, 4, 504, 88)
  ctx.fillStyle = '#38bdf8'
  ctx.font = 'bold 26px -apple-system, BlinkMacSystemFont, sans-serif'
  ctx.fillText('KTX-산천  1호차', 24, 42)
  ctx.fillStyle = '#fef08a'
  ctx.font = 'bold 24px monospace'
  ctx.fillText('경부고속선 · 300 km/h', 24, 76)
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  return tex
}

function makeLiverySideTexture(carLabel: string): T.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 128
  const ctx = c.getContext('2d')!
  ctx.clearRect(0, 0, 512, 128)
  ctx.fillStyle = '#0052a4'
  ctx.font = 'italic bold 54px -apple-system, BlinkMacSystemFont, sans-serif'
  ctx.fillText('KTX-산천', 16, 72)
  ctx.fillStyle = '#0284c7'
  ctx.font = 'bold 24px monospace'
  ctx.fillText(carLabel, 286, 72)
  ctx.fillStyle = '#0052a4'
  ctx.fillRect(16, 86, 460, 8)
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  return tex
}

class LiveCabDisplays {
  readonly leftTex: T.CanvasTexture
  readonly centerTex: T.CanvasTexture
  readonly rightTex: T.CanvasTexture
  private readonly lCtx: CanvasRenderingContext2D
  private readonly cCtx: CanvasRenderingContext2D
  private readonly rCtx: CanvasRenderingContext2D
  private lastRedraw = -1

  constructor() {
    const mk = (w: number, h: number): [CanvasRenderingContext2D, T.CanvasTexture] => {
      const c = document.createElement('canvas')
      c.width = w
      c.height = h
      const tex = new T.CanvasTexture(c)
      tex.colorSpace = T.SRGBColorSpace
      return [c.getContext('2d')!, tex]
    }
    ;[this.lCtx, this.leftTex] = mk(384, 256)
    ;[this.cCtx, this.centerTex] = mk(384, 256)
    ;[this.rCtx, this.rightTex] = mk(384, 256)
    this.draw({ speedKmh: 0, permittedKmh: 80, nextTargetKmh: 80, notch: 0, elapsedSec: 0, raining: false, timeSec: 0 })
  }

  draw(s: CabLiveState) {
    if (s.timeSec - this.lastRedraw < 0.08 && this.lastRedraw >= 0) return
    this.lastRedraw = s.timeSec

    // 1) LEFT MONITOR: TVM-430 ATC + Live Digital Speed Bar (N700S/KTX style)
    {
      const ctx = this.lCtx
      ctx.fillStyle = '#08101c'
      ctx.fillRect(0, 0, 384, 256)
      ctx.strokeStyle = '#334155'
      ctx.lineWidth = 3
      ctx.strokeRect(4, 4, 376, 248)

      ctx.fillStyle = '#0f2744'
      ctx.fillRect(8, 8, 368, 32)
      ctx.fillStyle = '#7dd3fc'
      ctx.font = 'bold 17px monospace'
      ctx.fillText('TVM-430 ATC · SPEED', 18, 30)

      const over = s.speedKmh > s.permittedKmh + 5
      // Horizontal speed bar (0..320 km/h)
      ctx.fillStyle = '#1e293b'
      ctx.fillRect(20, 64, 344, 24)
      ctx.fillStyle = over ? '#ef4444' : '#38bdf8'
      ctx.fillRect(20, 64, Math.min(344, (344 * s.speedKmh) / 320), 24)
      // Permitted speed tick mark
      const px = 20 + Math.min(344, (344 * s.permittedKmh) / 320)
      ctx.fillStyle = '#4ade80'
      ctx.fillRect(px - 2, 56, 4, 40)

      // Large live km/h readout + ATC permitted block
      ctx.fillStyle = '#ffffff'
      ctx.font = 'bold 64px monospace'
      ctx.fillText(String(Math.round(s.speedKmh)).padStart(3, ' '), 24, 174)
      ctx.fillStyle = '#94a3b8'
      ctx.font = 'bold 18px monospace'
      ctx.fillText('km/h', 150, 174)

      ctx.fillStyle = over ? '#450a0a' : '#052e16'
      ctx.fillRect(228, 118, 134, 68)
      ctx.strokeStyle = over ? '#ef4444' : '#22c55e'
      ctx.strokeRect(228, 118, 134, 68)
      ctx.fillStyle = over ? '#fca5a5' : '#4ade80'
      ctx.font = 'bold 46px monospace'
      ctx.textAlign = 'center'
      ctx.fillText(String(s.permittedKmh).padStart(3, '0'), 295, 168)
      ctx.textAlign = 'left'

      ctx.fillStyle = '#cbd5e1'
      ctx.font = '16px monospace'
      ctx.fillText(`NEXT: ${String(s.nextTargetKmh).padStart(3, '0')} km/h   TIME ${formatClock(s.elapsedSec)}`, 22, 228)
      this.leftTex.needsUpdate = true
    }

    // 2) CENTER MONITOR: Crisp Dark Operational Timetable & Braking Curve Grid
    {
      const ctx = this.cCtx
      ctx.fillStyle = '#090e17'
      ctx.fillRect(0, 0, 384, 256)
      ctx.strokeStyle = '#334155'
      ctx.lineWidth = 3
      ctx.strokeRect(4, 4, 376, 248)

      ctx.fillStyle = '#1e293b'
      ctx.fillRect(8, 8, 368, 30)
      ctx.fillStyle = '#e2e8f0'
      ctx.font = 'bold 16px monospace'
      ctx.fillText('운전시각표 · 경부고속선 KTX-104', 18, 29)

      // Authentic horizontal timetable grid lines (matching reference photo center screen!)
      const rows = [
        ['서울', '00:00', '출발', '80'],
        ['광명', '14:00', '정차', '230'],
        ['천안아산', '35:00', '정차', '300'],
        ['오송', '45:00', '종착', '300'],
      ]
      ctx.strokeStyle = '#334155'
      ctx.lineWidth = 1.5
      rows.forEach((r, idx) => {
        const y = 62 + idx * 42
        ctx.strokeRect(16, y - 20, 352, 36)
        ctx.fillStyle = '#f8fafc'
        ctx.font = 'bold 16px sans-serif'
        ctx.fillText(r[0], 26, y + 4)
        ctx.fillStyle = '#38bdf8'
        ctx.font = 'bold 16px monospace'
        ctx.fillText(r[1], 132, y + 4)
        ctx.fillStyle = '#94a3b8'
        ctx.fillText(r[2], 216, y + 4)
        ctx.fillStyle = '#4ade80'
        ctx.fillText(r[3] + ' km/h', 278, y + 4)
      })
      this.centerTex.needsUpdate = true
    }

    // 3) RIGHT ANGLED MONITOR: KTX-Sancheon TCMS 10-Car Diagnostics
    {
      const ctx = this.rCtx
      ctx.fillStyle = '#071324'
      ctx.fillRect(0, 0, 384, 256)
      ctx.strokeStyle = '#38bdf8'
      ctx.lineWidth = 3
      ctx.strokeRect(4, 4, 376, 248)

      ctx.fillStyle = '#0052a4'
      ctx.fillRect(8, 8, 368, 34)
      ctx.fillStyle = '#ffffff'
      ctx.font = 'bold 18px sans-serif'
      ctx.fillText('KTX-산천 TCMS · 110000호대', 18, 31)

      // 10-car formation diagram
      for (let i = 0; i < 10; i++) {
        ctx.fillStyle = i === 0 || i === 9 ? '#38bdf8' : '#22c55e'
        ctx.fillRect(18 + i * 35, 64, 29, 34)
        ctx.fillStyle = '#07111e'
        ctx.font = 'bold 14px monospace'
        ctx.fillText(String(i + 1), 27 + i * 35, 86)
      }

      const nLabel = s.notch === -8 ? 'EB' : s.notch < 0 ? `B${-s.notch}` : s.notch > 0 ? `P${s.notch}` : 'N'
      ctx.fillStyle = '#e2e8f0'
      ctx.font = 'bold 20px monospace'
      ctx.fillText(`NOTCH: ${nLabel}`, 20, 140)
      ctx.fillStyle = '#38bdf8'
      ctx.fillText('25 kV AC · 8,800 kW', 165, 140)

      // Traction / Brake bar
      ctx.fillStyle = '#0f172a'
      ctx.fillRect(20, 160, 344, 30)
      if (s.notch > 0) {
        ctx.fillStyle = '#38bdf8'
        ctx.fillRect(20, 160, (344 * s.notch) / 5, 30)
      } else if (s.notch < 0) {
        ctx.fillStyle = s.notch === -8 ? '#ef4444' : '#f59e0b'
        ctx.fillRect(20, 160, (344 * Math.abs(s.notch)) / 8, 30)
      }

      ctx.fillStyle = '#94a3b8'
      ctx.font = '15px monospace'
      ctx.fillText('DOORS: LOCKED  ·  PANTO: UP  ·  BRAKE: OK', 20, 228)
      this.rightTex.needsUpdate = true
    }
  }

  dispose() {
    this.leftTex.dispose()
    this.centerTex.dispose()
    this.rightTex.dispose()
  }
}

function addDetailedBogie(parent: T.Group, z: number, darkMat: T.Material, wheelMat: T.Material, steelMat: T.Material) {
  const bogie = new T.Group()
  bogie.position.set(0, 0, z)

  // Bogie H-frame sidebeams + secondary air-spring bolster
  for (const sx of [-0.95, 0.95]) {
    const beam = new T.Mesh(new T.BoxGeometry(0.16, 0.24, 3.0), darkMat)
    beam.position.set(sx, 0.56, 0)
    bogie.add(beam)
    // Primary coil spring housings
    for (const wz of [-1.05, 1.05]) {
      const spring = new T.Mesh(new T.CylinderGeometry(0.11, 0.11, 0.26, 8), steelMat)
      spring.position.set(sx, 0.54, wz)
      bogie.add(spring)
    }
  }
  const bolster = new T.Mesh(new T.BoxGeometry(2.1, 0.28, 0.65), darkMat)
  bolster.position.set(0, 0.68, 0)
  bogie.add(bolster)

  // Axles + flanged wheels + brake discs
  for (const wz of [-1.05, 1.05]) {
    const axle = new T.Mesh(new T.CylinderGeometry(0.08, 0.08, 1.65, 10), darkMat)
    axle.rotation.z = Math.PI / 2
    axle.position.set(0, 0.46, wz)
    bogie.add(axle)

    for (const wx of [-0.75, 0.75]) {
      const wheel = new T.Mesh(new T.CylinderGeometry(0.45, 0.45, 0.14, 20), wheelMat)
      wheel.rotation.z = Math.PI / 2
      wheel.position.set(wx, 0.45, wz)
      bogie.add(wheel)
    }
  }
  parent.add(bogie)
}

function makePowerCar(
  spec: KtxTrainSpec,
  isFront: boolean,
  displays: LiveCabDisplays | null,
  liveryTex: T.CanvasTexture
): {
  group: T.Group
  powerHandle: T.Object3D
  brakeHandle: T.Object3D
  cabInterior: T.Group
  extShell: T.Group
  wipers: T.Object3D[]
} {
  const g = new T.Group()
  const c = spec.colors
  const L = spec.powerCarLength
  const W = spec.width
  const H = spec.height
  const F = spec.floorHeight

  const bodyMat = new T.MeshPhysicalMaterial({
    color: c.body,
    roughness: 0.14,
    metalness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  })
  const blueMat = new T.MeshPhysicalMaterial({
    color: c.blueStripe,
    roughness: 0.18,
    metalness: 0.22,
    clearcoat: 0.9,
  })
  const navyMat = new T.MeshPhysicalMaterial({ color: 0x0a254d, roughness: 0.22, metalness: 0.3, clearcoat: 0.8 })
  const darkMat = new T.MeshStandardMaterial({ color: 0x222a35, roughness: 0.55, metalness: 0.5 })
  const wheelMat = new T.MeshStandardMaterial({ color: 0x475569, metalness: 0.85, roughness: 0.22 })
  const steelMat = new T.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.75, roughness: 0.3 })
  const glassMat = new T.MeshPhysicalMaterial({
    color: 0x0b192c,
    roughness: 0.05,
    metalness: 0.25,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.82,
  })

  // Rear curved fuselage section (behind nose/cab at z = -L/2 + 6.4)
  const noseLen = 6.4
  const bodyLen = L - noseLen
  const bodyZ = noseLen / 2
  const bodyMesh = new T.Mesh(createFuselageGeo(W, H, F, bodyLen), bodyMat)
  bodyMesh.position.z = bodyZ
  bodyMesh.castShadow = true
  bodyMesh.receiveShadow = true
  g.add(bodyMesh)

  // Dynamic Korail blue lower swoosh & navy accent band along power car sides
  for (const side of [-1, 1]) {
    const stripe = new T.Mesh(new T.BoxGeometry(0.04, 0.56, bodyLen - 0.1), blueMat)
    stripe.position.set(side * (W / 2 + 0.005), F + 0.44, bodyZ)
    g.add(stripe)
    const accent = new T.Mesh(new T.BoxGeometry(0.04, 0.14, bodyLen - 0.1), navyMat)
    accent.position.set(side * (W / 2 + 0.006), F + 0.78, bodyZ)
    g.add(accent)

    // Side ventilation grilles near power transformers
    const grille = new T.Mesh(new T.BoxGeometry(0.05, 0.78, 3.8), darkMat)
    grille.position.set(side * (W / 2 + 0.004), F + 1.56, bodyZ + 2.2)
    g.add(grille)

    // Crisp "KTX-산천" livery decal
    const decal = new T.Mesh(
      new T.PlaneGeometry(4.2, 1.05),
      new T.MeshBasicMaterial({ map: liveryTex, transparent: true })
    )
    decal.position.set(side * (W / 2 + 0.02), F + 1.48, bodyZ - 3.6)
    decal.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2
    g.add(decal)
  }

  // Underframe skirt + detailed twin bogies
  const under = new T.Mesh(new T.BoxGeometry(W * 0.82, 0.48, L * 0.78), darkMat)
  under.position.set(0, F - 0.26, 0.8)
  g.add(under)
  addDetailedBogie(g, -L * 0.24, darkMat, wheelMat, steelMat)
  addDetailedBogie(g, L * 0.30, darkMat, wheelMat, steelMat)

  // Exterior aerodynamic lofted nose + flush wrap-around cockpit glass
  const extShell = new T.Group()
  const noseHull = new T.Mesh(createLoftedKtxNose(W, H, F, noseLen), bodyMat)
  noseHull.position.z = -L / 2 + noseLen
  noseHull.castShadow = true
  extShell.add(noseHull)

  // Flush raked wrap-around smoked cockpit windshield + metallic bezel frame + exterior wiper arm
  // Note: nose slopes DOWN toward -z, so negative rotation.x tilts +z up and -z down flush with the hull!
  const extGlass = new T.Mesh(new T.BoxGeometry(W * 0.64, 0.07, 1.92), glassMat)
  extGlass.position.set(0, F + 1.56, -L / 2 + 4.78)
  extGlass.rotation.x = -0.36
  extShell.add(extGlass)
  const extFrame = new T.Mesh(new T.BoxGeometry(W * 0.68, 0.05, 2.02), darkMat)
  extFrame.position.set(0, F + 1.53, -L / 2 + 4.80)
  extFrame.rotation.x = -0.36
  extShell.add(extFrame)
  const extWiper = new T.Mesh(new T.BoxGeometry(0.03, 0.03, 0.78), darkMat)
  extWiper.position.set(0.18, F + 1.52, -L / 2 + 4.45)
  extWiper.rotation.set(-0.36, -0.32, 0)
  extShell.add(extWiper)

  // Tapered Korail blue nose side swoosh flush with lower nose
  const noseStripe = new T.Mesh(new T.BoxGeometry(W * 0.74, 0.24, 3.2), blueMat)
  noseStripe.position.set(0, F + 0.38, -L / 2 + 4.45)
  extShell.add(noseStripe)

  // Recessed dual LED headlight / taillight pods tucked flush inside aerodynamic nose contours
  const lampColor = isFront ? 0xffffff : 0xff2b3d
  const lampMat = new T.MeshBasicMaterial({ color: lampColor })
  for (const side of [-1, 1]) {
    const pod = new T.Mesh(new T.BoxGeometry(0.32, 0.16, 0.28), darkMat)
    pod.position.set(side * 0.36, F + 0.44, -L / 2 + 1.72)
    pod.rotation.set(-0.18, side * -0.32, 0)
    extShell.add(pod)
    const lamp = new T.Mesh(new T.BoxGeometry(0.24, 0.10, 0.08), lampMat)
    lamp.position.set(side * 0.36, F + 0.44, -L / 2 + 1.58)
    lamp.rotation.set(-0.18, side * -0.32, 0)
    extShell.add(lamp)
  }
  // Front nose coupler hatch seam & Korail blue emblem nose crest (flush with nose slope)
  const couplerHatch = new T.Mesh(new T.BoxGeometry(0.42, 0.18, 0.08), darkMat)
  couplerHatch.position.set(0, F + 0.24, -L / 2 + 0.76)
  extShell.add(couplerHatch)
  const emblem = new T.Mesh(new T.BoxGeometry(0.42, 0.12, 0.05), blueMat)
  emblem.position.set(0, F + 0.72, -L / 2 + 2.38)
  emblem.rotation.x = -0.34
  extShell.add(emblem)

  // Driver side cab access doors + brushed stainless vertical handrails
  for (const side of [-1, 1]) {
    const cabDoor = new T.Mesh(new T.BoxGeometry(0.04, 1.82, 0.78), steelMat)
    cabDoor.position.set(side * (W / 2 + 0.006), F + 1.04, bodyZ - bodyLen / 2 + 0.9)
    g.add(cabDoor)
    const rail = new T.Mesh(new T.CylinderGeometry(0.015, 0.015, 0.72, 8), steelMat)
    rail.position.set(side * (W / 2 + 0.04), F + 1.08, bodyZ - bodyLen / 2 + 1.38)
    g.add(rail)
  }
  g.add(extShell)

  // Rooftop aerodynamic shroud + HV busbar + detailed single-arm pantograph
  const shroud = new T.Mesh(new T.BoxGeometry(W * 0.68, 0.24, bodyLen * 0.86), steelMat)
  shroud.position.set(0, H + 0.1, bodyZ)
  g.add(shroud)
  const hvBus = new T.Mesh(new T.CylinderGeometry(0.025, 0.025, bodyLen * 0.9, 8), new T.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.4 }))
  hvBus.rotation.x = Math.PI / 2
  hvBus.position.set(0.45, H + 0.26, bodyZ)
  g.add(hvBus)

  const insMat = new T.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.32 })
  const pantoZ = L * 0.24
  for (const ix of [-0.42, 0.42]) {
    for (const iz of [-0.52, 0.52]) {
      const ins = new T.Mesh(new T.CylinderGeometry(0.06, 0.08, 0.24, 10), insMat)
      ins.position.set(ix, H + 0.28, pantoZ + iz)
      g.add(ins)
    }
  }
  const pantoLower = new T.Mesh(new T.CylinderGeometry(0.032, 0.038, 1.12, 8), steelMat)
  pantoLower.position.set(0, H + 0.68, pantoZ + 0.25)
  pantoLower.rotation.x = -0.62
  g.add(pantoLower)
  const pantoUpper = new T.Mesh(new T.CylinderGeometry(0.026, 0.03, 1.12, 8), steelMat)
  pantoUpper.position.set(0, H + 1.12, pantoZ + 0.12)
  pantoUpper.rotation.x = 0.58
  g.add(pantoUpper)
  const panHead = new T.Mesh(new T.BoxGeometry(1.56, 0.05, 0.26), darkMat)
  panHead.position.set(0, H + 1.38, pantoZ - 0.15)
  g.add(panHead)

  // Front Driver Cab Interior (built by dedicated arch-cowl ktx-cab.ts)
  let powerHandle: T.Object3D = new T.Group()
  let brakeHandle: T.Object3D = new T.Group()
  let cabInterior = new T.Group()
  let wipers: T.Object3D[] = []

  if (isFront) {
    if (displays) {
      const cab = buildKtxCabInterior(spec, displays.leftTex, displays.centerTex, displays.rightTex)
      powerHandle = cab.powerHandle
      brakeHandle = cab.brakeHandle
      cabInterior = cab.group
      wipers = cab.wipers
      g.add(cabInterior)
    }
    return { group: g, powerHandle, brakeHandle, cabInterior, extShell, wipers }
  }

  // Wrap rear power car inside an outer pivot so update() quaternion NEVER overwrites the 180-deg flip!
  g.rotation.y = Math.PI
  const rearPivot = new T.Group()
  rearPivot.add(g)
  return { group: rearPivot, powerHandle, brakeHandle, cabInterior, extShell, wipers }
}

function makePassengerCoach(
  spec: KtxTrainSpec,
  carIndex: number,
  withInterior: boolean,
  bulkheadTex: T.CanvasTexture,
  liveryTex: T.CanvasTexture
): T.Group {
  const g = new T.Group()
  const c = spec.colors
  const L = spec.coachLength
  const W = spec.width
  const H = spec.height
  const F = spec.floorHeight

  const darkMat = new T.MeshStandardMaterial({ color: 0x222a35, roughness: 0.58, metalness: 0.48 })
  const wheelMat = new T.MeshStandardMaterial({ color: 0x475569, metalness: 0.85, roughness: 0.22 })
  const steelMat = new T.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.72, roughness: 0.3 })

  if (withInterior) {
    g.add(buildKtxCabinInterior(spec, bulkheadTex))
  } else {
    const bodyMat = new T.MeshPhysicalMaterial({
      color: c.body,
      roughness: 0.15,
      metalness: 0.18,
      clearcoat: 0.95,
    })
    const blueMat = new T.MeshPhysicalMaterial({ color: c.blueStripe, roughness: 0.18, metalness: 0.22, clearcoat: 0.85 })
    const navyMat = new T.MeshPhysicalMaterial({ color: 0x0a254d, roughness: 0.22, metalness: 0.3 })
    const glassMat = new T.MeshPhysicalMaterial({ color: 0x102238, roughness: 0.06, metalness: 0.3, clearcoat: 1.0 })

    // Smooth curved-shoulder extruded coach fuselage
    const hull = new T.Mesh(createFuselageGeo(W, H, F, L - 0.28), bodyMat)
    hull.castShadow = true
    hull.receiveShadow = true
    g.add(hull)

    // Individual separated passenger windows with dark mullions + Korail blue/navy livery + plug-doors + side LED
    const ledDestMat = new T.MeshBasicMaterial({ color: 0xfef08a })
    for (const side of [-1, 1]) {
      const sx = side * (W / 2 + 0.008)
      const band = new T.Mesh(new T.BoxGeometry(0.03, 0.88, L - 2.6), glassMat)
      band.position.set(sx, F + 1.44, 0)
      g.add(band)

      // Crisp vertical window divider mullions separating individual KTX panoramic windows
      for (let wz = -L / 2 + 2.2; wz <= L / 2 - 2.2; wz += 2.15) {
        const mullion = new T.Mesh(new T.BoxGeometry(0.036, 0.88, 0.14), bodyMat)
        mullion.position.set(sx, F + 1.44, wz)
        g.add(mullion)
      }

      // Glowing amber side LED destination indicator next to boarding door
      const sideLed = new T.Mesh(new T.BoxGeometry(0.04, 0.16, 0.64), ledDestMat)
      sideLed.position.set(sx, F + 1.72, -L / 2 + 1.9)
      g.add(sideLed)

      const stripe = new T.Mesh(new T.BoxGeometry(0.035, 0.52, L - 0.3), blueMat)
      stripe.position.set(sx, F + 0.40, 0)
      g.add(stripe)

      const accent = new T.Mesh(new T.BoxGeometry(0.036, 0.12, L - 0.3), navyMat)
      accent.position.set(sx, F + 0.72, 0)
      g.add(accent)

      // Passenger sliding plug-door frames at coach ends
      for (const dz of [-L / 2 + 0.95, L / 2 - 0.95]) {
        const doorFrame = new T.Mesh(new T.BoxGeometry(0.04, 1.98, 0.95), steelMat)
        doorFrame.position.set(sx, F + 1.05, dz)
        g.add(doorFrame)
        const doorWin = new T.Mesh(new T.BoxGeometry(0.046, 0.72, 0.42), glassMat)
        doorWin.position.set(sx, F + 1.44, dz)
        g.add(doorWin)
      }

      // Car number & KTX-산천 livery decal on center cars
      if (carIndex === 2 || carIndex === 5) {
        const decal = new T.Mesh(
          new T.PlaneGeometry(3.4, 0.85),
          new T.MeshBasicMaterial({ map: liveryTex, transparent: true })
        )
        decal.position.set(side * (W / 2 + 0.025), F + 0.56, 0)
        decal.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2
        g.add(decal)
      }
    }

    // Rooftop HVAC pods
    const hvac = new T.Mesh(new T.BoxGeometry(W * 0.56, 0.22, 4.6), steelMat)
    hvac.position.set(0, H + 0.1, 0)
    g.add(hvac)
  }

  // Underframe VVVF traction equipment boxes + articulated Jacobs bogie + smooth inter-car diaphragm
  const under = new T.Mesh(new T.BoxGeometry(W * 0.82, 0.48, L - 0.7), darkMat)
  under.position.set(0, F - 0.26, 0)
  g.add(under)
  for (const ez of [-4.2, 0, 4.2]) {
    const eqBox = new T.Mesh(new T.BoxGeometry(W * 0.86, 0.42, 2.4), steelMat)
    eqBox.position.set(0, F - 0.28, ez)
    g.add(eqBox)
  }

  const gangway = new T.Mesh(new T.BoxGeometry(2.38, 2.14, 0.52), darkMat)
  gangway.position.set(0, F + 1.14, L / 2)
  g.add(gangway)

  addDetailedBogie(g, L / 2, darkMat, wheelMat, steelMat)
  return g
}

/**
 * Full 10-car sculpted KTX-Sancheon exterior for opposing traffic streaking past on the adjacent track (-4.8m).
 * Shares identical lofted noses, Korail livery, headlights/taillights, plug doors, pantographs & bogies!
 */
export interface OpposingKtxModel {
  root: T.Group
  update: (course: Course, position: number, lateralOffset: number) => void
  dispose: () => void
}

export function createOpposingKtxTrain(spec: KtxTrainSpec = KTX_SANCHEON): OpposingKtxModel {
  const root = new T.Group()
  const specs = carCenterOffsets(spec)
  const cars: T.Group[] = []
  const bulkheadTex = makeBulkheadDisplayTexture()
  const liveryTex = makeLiverySideTexture('110000')

  for (const c of specs) {
    if (c.isPower) {
      const built = makePowerCar(spec, c.index === 0, null, liveryTex)
      cars.push(built.group)
      root.add(built.group)
    } else {
      const coach = makePassengerCoach(spec, c.index, false, bulkheadTex, liveryTex)
      cars.push(coach)
      root.add(coach)
    }
  }

  const euler = new T.Euler(0, 0, 0, 'YXZ')
  const update = (course: Course, position: number, lateralOffset: number) => {
    for (let i = 0; i < specs.length; i++) {
      const c = specs[i]
      // Opposing train travels in decreasing d, so car[0] (front power car) leads at smaller d!
      const d = position - c.offset
      const f = course.frame(d)
      const rightX = -f.dz
      const rightZ = f.dx
      const car = cars[i]
      car.position.set(f.x + rightX * lateralOffset, f.y, f.z + rightZ * lateralOffset)
      euler.set(-f.pitch, f.yaw + Math.PI, -f.cant)
      car.quaternion.setFromEuler(euler)
    }
  }

  const dispose = () => {
    bulkheadTex.dispose()
    liveryTex.dispose()
    root.traverse((obj) => {
      if (obj instanceof T.Mesh) {
        obj.geometry.dispose()
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose())
        else obj.material.dispose()
      }
    })
  }

  return { root, update, dispose }
}

export function createKtxTrain(spec: KtxTrainSpec = KTX_SANCHEON): KtxTrainModel {
  const root = new T.Group()
  const specs = carCenterOffsets(spec)
  const cars: T.Group[] = []
  const liveDisplays = new LiveCabDisplays()
  const bulkheadTex = makeBulkheadDisplayTexture()
  const liveryTex = makeLiverySideTexture('110000')

  let masterHandle: T.Object3D = new T.Group()
  let brakeHandle: T.Object3D = new T.Group()
  let cabInterior: T.Group = new T.Group()
  let frontExtShell: T.Group | null = null
  let frontWipers: T.Object3D[] = []

  for (const c of specs) {
    if (c.isPower) {
      const isFront = c.index === 0
      const built = makePowerCar(spec, isFront, liveDisplays, liveryTex)
      if (isFront) {
        masterHandle = built.powerHandle
        brakeHandle = built.brakeHandle
        cabInterior = built.cabInterior
        frontExtShell = built.extShell
        frontWipers = built.wipers
      }
      cars.push(built.group)
      root.add(built.group)
    } else {
      const coach = makePassengerCoach(spec, c.index, c.index === 1, bulkheadTex, liveryTex)
      cars.push(coach)
      root.add(coach)
    }
  }

  const headlightL = new T.SpotLight(0xf4f9ff, 260, 280, 0.45, 0.55, 1.1)
  const headlightR = new T.SpotLight(0xf4f9ff, 260, 280, 0.45, 0.55, 1.1)
  headlightL.position.set(-0.68, spec.floorHeight + 0.52, -spec.powerCarLength / 2 + 0.6)
  headlightR.position.set(0.68, spec.floorHeight + 0.52, -spec.powerCarLength / 2 + 0.6)
  const targetL = new T.Object3D()
  const targetR = new T.Object3D()
  targetL.position.set(-0.68, 0.7, -spec.powerCarLength / 2 - 95)
  targetR.position.set(0.68, 0.7, -spec.powerCarLength / 2 - 95)
  cars[0].add(headlightL, targetL, headlightR, targetR)
  headlightL.target = targetL
  headlightR.target = targetR

  const setCabMode = (inCab: boolean) => {
    // When inside driver cab: hide outer lofted nose hull so panoramic windshield is 100% unobstructed,
    // and show detailed cab interior. When outside: show sleek lofted nose!
    if (frontExtShell) frontExtShell.visible = !inCab
    cabInterior.visible = inCab
  }

  const euler = new T.Euler(0, 0, 0, 'YXZ')
  const update = (course: Course, position: number, live: CabLiveState, inTunnel: boolean) => {
    for (let i = 0; i < specs.length; i++) {
      const c = specs[i]
      const f = course.frame(position + c.offset)
      const car = cars[i]
      car.position.set(f.x, f.y, f.z)
      euler.set(f.pitch, f.yaw, f.cant)
      car.quaternion.setFromEuler(euler)
    }
    masterHandle.rotation.x = live.notch > 0 ? -live.notch * 0.11 : 0
    brakeHandle.rotation.y = live.notch < 0 ? -live.notch * 0.14 : 0
    liveDisplays.draw(live)

    const wiperAngle = live.raining ? -0.15 + Math.sin(live.timeSec * 4.2) * 0.55 : -0.58
    for (const w of frontWipers) {
      w.rotation.z += (wiperAngle - w.rotation.z) * 0.18
    }

    const lampPower = inTunnel ? 420 : 14
    headlightL.intensity = lampPower
    headlightR.intensity = lampPower
  }

  const dispose = () => {
    liveDisplays.dispose()
    bulkheadTex.dispose()
    liveryTex.dispose()
    root.traverse((obj) => {
      if (obj instanceof T.Mesh) {
        obj.geometry.dispose()
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose())
        else obj.material.dispose()
      }
    })
  }

  return { root, cars, specs, masterHandle, headlightL, headlightR, cabInterior, setCabMode, update, dispose }
}
