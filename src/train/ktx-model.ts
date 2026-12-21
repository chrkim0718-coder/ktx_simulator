import * as T from 'three'
import type { Course } from '../course.ts'
import { carCenterOffsets, KTX_SANCHEON, type KtxTrainSpec } from './fleet.ts'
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

/** True multi-station UV-mapped 3D aerodynamic KTX-Sancheon ("산천어") nose hull */
function createLoftedKtxNose(W: number, H: number, F: number, noseLen: number): T.BufferGeometry {
  const stations = 24
  const ringPts = 32
  const bodyH = H - F
  const hw = W / 2

  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []

  for (let s = 0; s <= stations; s++) {
    const t = s / stations // 0 = rear bulkhead joining cab, 1 = rounded salmon snout tip
    const z = -t * noseLen

    // Broad muscular KTX-Sancheon salmon snout (stays wide through mid-nose, rounds smoothly at tip)
    const scaleX = t < 0.999 ? Math.pow(Math.max(0, 1 - Math.pow(t, 2.35)), 0.42) : 0.015
    // Authentic KTX-Sancheon profile: swept windshield drop (0..0.46), sleek salmon hood (0.46..0.90), rounded nose tip
    let topH: number
    if (t < 0.46) {
      const k = t / 0.46
      topH = bodyH * (1 - 0.45 * Math.pow(k, 1.3))
    } else if (t < 0.90) {
      const k = (t - 0.46) / 0.44
      topH = bodyH * (0.55 - 0.29 * Math.pow(k, 1.15))
    } else {
      const k = (t - 0.90) / 0.10
      topH = bodyH * 0.26 * Math.sqrt(Math.max(0.002, 1 - k * k))
    }
    const botY = F + 0.08 * Math.pow(t, 2.0) + (t > 0.92 ? 0.14 * Math.pow((t - 0.92) / 0.08, 2) : 0)

    // Repeat seam vertex (r = 0..ringPts) so UV u=0..1 wraps cleanly with u=0.5 at TOP CENTER
    for (let r = 0; r <= ringPts; r++) {
      const u = r / ringPts
      const ang = -Math.PI / 2 + u * Math.PI * 2 // u=0: bottom, u=0.25: right, u=0.5: TOP, u=0.75: left, u=1: bottom
      const ca = Math.cos(ang)
      const sa = Math.sin(ang)
      const sx = Math.sign(ca) * Math.pow(Math.abs(ca), 0.72) * hw * Math.max(0.015, scaleX)
      const sy =
        sa >= 0
          ? botY + Math.max(0.06, topH) * (0.42 + 0.58 * Math.pow(sa, 0.76))
          : botY + Math.max(0.06, topH) * (0.42 - 0.42 * Math.pow(-sa, 0.85))
      positions.push(sx, sy, z)
      uvs.push(u, 1 - t) // canvas y=0 is t=0 (rear roof), y=1024 is t=1 (nose tip)
    }
  }

  const stride = ringPts + 1
  for (let s = 0; s < stations; s++) {
    for (let r = 0; r < ringPts; r++) {
      const a = s * stride + r
      const b = s * stride + r + 1
      const c = (s + 1) * stride + r + 1
      const d = (s + 1) * stride + r
      indices.push(a, d, b, b, d, c)
    }
  }

  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

/** Authentic 1024x1024 KTX-Sancheon (110000 series) nose livery matching real KORAIL photos */
function createKtxSancheonNoseTexture(isFront: boolean): T.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 1024
  const ctx = c.getContext('2d')!

  // 1) Pearl-white / silver-white aerodynamic fuselage base
  ctx.fillStyle = '#edf1f5'
  ctx.fillRect(0, 0, 1024, 1024)

  // 2) Dark metallic lower under-nose skirt along bottom (u < 0.13 and u > 0.87)
  ctx.fillStyle = '#2d3748'
  ctx.fillRect(0, 0, 134, 1024)
  ctx.fillRect(890, 0, 134, 1024)

  // 3) Signature KTX-Sancheon Korail Royal Blue (#2254b8) swept visor mask framing the windshield!
  // Note: x=512 is TOP CENTER, y=0 is rear (t=0), y=1024 is snout tip (t=1)
  const blueGrad = ctx.createLinearGradient(0, 0, 0, 560)
  blueGrad.addColorStop(0, '#1e4ea8')
  blueGrad.addColorStop(0.6, '#275cc4')
  blueGrad.addColorStop(1, '#1f51b2')
  ctx.fillStyle = blueGrad
  ctx.beginPath()
  ctx.moveTo(230, 0)
  ctx.lineTo(794, 0)
  ctx.quadraticCurveTo(785, 315, 720, 485)
  ctx.lineTo(665, 515)
  ctx.quadraticCurveTo(512, 535, 359, 515)
  ctx.lineTo(304, 485)
  ctx.quadraticCurveTo(239, 315, 230, 0)
  ctx.closePath()
  ctx.fill()

  // Crisp metallic seam line bordering the blue hood
  ctx.strokeStyle = '#cbd5e1'
  ctx.lineWidth = 4
  ctx.stroke()

  // 4) Flush Curved Wrap-Around Smoked Cockpit Windshield (t = 0.05..0.44)
  ctx.fillStyle = '#0c1524'
  ctx.beginPath()
  ctx.moveTo(318, 52)
  ctx.quadraticCurveTo(512, 28, 706, 52)
  ctx.quadraticCurveTo(732, 245, 676, 446)
  ctx.quadraticCurveTo(512, 472, 348, 446)
  ctx.quadraticCurveTo(292, 245, 318, 52)
  ctx.closePath()
  ctx.fill()

  // Sky reflection sheen across curved windshield glass
  const glassSheen = ctx.createLinearGradient(340, 75, 660, 430)
  glassSheen.addColorStop(0, 'rgba(186, 218, 248, 0.30)')
  glassSheen.addColorStop(0.45, 'rgba(84, 134, 184, 0.14)')
  glassSheen.addColorStop(1, 'rgba(15, 23, 42, 0.05)')
  ctx.fillStyle = glassSheen
  ctx.fill()

  // Crisp black gasket bezel around windshield
  ctx.strokeStyle = '#1e293b'
  ctx.lineWidth = 10
  ctx.stroke()

  // Authentic single center-mounted KTX-Sancheon windshield wiper
  ctx.strokeStyle = '#334155'
  ctx.lineWidth = 7
  ctx.beginPath()
  ctx.moveTo(512, 464)
  ctx.lineTo(548, 250)
  ctx.stroke()

  // 5) Iconic KTX-Sancheon Slanted Black Wedge Headlight Clusters (angled inward toward snout tip!)
  for (const side of [-1, 1]) {
    ctx.save()
    ctx.translate(512 + side * 145, 675)
    ctx.scale(side, 1)
    // Sharp triangular-wedge black housing matching close-up KBS photo!
    ctx.fillStyle = '#0f172a'
    ctx.beginPath()
    ctx.moveTo(-36, 72)
    ctx.lineTo(58, -58)
    ctx.lineTo(14, -46)
    ctx.lineTo(-56, 48)
    ctx.closePath()
    ctx.fill()
    // Twin stacked LED headlight (white) or taillight (red) reflectors inside the wedge
    ctx.fillStyle = isFront ? '#ffffff' : '#ff2a3c'
    ctx.shadowColor = isFront ? '#e0f2fe' : '#ff2a3c'
    ctx.shadowBlur = 10
    ctx.beginPath()
    ctx.ellipse(-20, 32, 13, 9, -0.5, 0, Math.PI * 2)
    ctx.ellipse(12, -8, 13, 9, -0.5, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }

  // 6) Signature KTX-Sancheon vertical ventilation perforations flanking the center snout
  ctx.fillStyle = 'rgba(71, 85, 105, 0.52)'
  for (const side of [-1, 1]) {
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 3; col++) {
        ctx.fillRect(512 + side * (54 + col * 14) - 3, 625 + row * 19, 6, 4)
      }
    }
  }

  // 7) Authentic KTX-Sancheon clamshell coupler hatch seams on rounded white snout
  ctx.strokeStyle = 'rgba(71, 85, 105, 0.52)'
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.moveTo(355, 760)
  ctx.quadraticCurveTo(512, 808, 669, 760)
  ctx.moveTo(512, 786)
  ctx.lineTo(512, 1012)
  ctx.stroke()

  // Subtle side trainset number "104" on white lower cheeks
  ctx.fillStyle = '#475569'
  ctx.font = 'bold 26px monospace'
  ctx.textAlign = 'center'
  ctx.fillText('104', 255, 650)
  ctx.fillText('104', 769, 650)

  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 8
  return tex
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

    // 1) LEFT DMI MONITOR: Authentic KTX-Sancheon Blue Circular Digital Speedometer Dial (matches KORAIL VR shot!)
    {
      const ctx = this.lCtx
      ctx.fillStyle = '#123a7a'
      ctx.fillRect(0, 0, 384, 256)
      ctx.strokeStyle = '#3b82f6'
      ctx.lineWidth = 3
      ctx.strokeRect(4, 4, 376, 248)

      const cx = 192
      const cy = 122
      const r = 82
      const over = s.speedKmh > s.permittedKmh + 5

      // Permitted speed arc (cyan/green) & overspeed red arc
      const startA = Math.PI * 0.78
      const sweep = Math.PI * 1.44
      ctx.beginPath()
      ctx.arc(cx, cy, r + 6, startA, startA + sweep)
      ctx.strokeStyle = 'rgba(148, 197, 255, 0.25)'
      ctx.lineWidth = 8
      ctx.stroke()

      const permFrac = Math.min(1, s.permittedKmh / 350)
      ctx.beginPath()
      ctx.arc(cx, cy, r + 6, startA, startA + sweep * permFrac)
      ctx.strokeStyle = over ? '#ef4444' : '#38bdf8'
      ctx.lineWidth = 8
      ctx.stroke()

      // Crisp white circular speedometer tick marks (0..350 km/h)
      for (let i = 0; i <= 35; i++) {
        const a = startA + (i / 35) * sweep
        const major = i % 5 === 0
        const rIn = major ? r - 14 : r - 7
        ctx.beginPath()
        ctx.moveTo(cx + Math.cos(a) * rIn, cy + Math.sin(a) * rIn)
        ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r)
        ctx.strokeStyle = '#ffffff'
        ctx.lineWidth = major ? 3 : 1.5
        ctx.stroke()
      }

      // Live rotating white KTX-Sancheon speedometer pointer needle
      const spdFrac = Math.min(1, s.speedKmh / 350)
      const needleA = startA + spdFrac * sweep
      ctx.save()
      ctx.translate(cx, cy)
      ctx.rotate(needleA)
      ctx.fillStyle = over ? '#fca5a5' : '#ffffff'
      ctx.beginPath()
      ctx.moveTo(-14, -5)
      ctx.lineTo(r - 12, 0)
      ctx.lineTo(-14, 5)
      ctx.closePath()
      ctx.fill()
      ctx.restore()

      // Center circular hub with live digital km/h readout
      ctx.beginPath()
      ctx.arc(cx, cy, 28, 0, Math.PI * 2)
      ctx.fillStyle = '#0a224d'
      ctx.fill()
      ctx.strokeStyle = '#93c5fd'
      ctx.lineWidth = 2.5
      ctx.stroke()
      ctx.fillStyle = '#ffffff'
      ctx.font = 'bold 26px monospace'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(String(Math.round(s.speedKmh)), cx, cy + 1)

      // Bottom target speed & status indicators (matching KORAIL VR DMI bottom!)
      ctx.fillStyle = '#22c55e'
      ctx.beginPath()
      ctx.arc(62, 224, 9, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#e0f2fe'
      ctx.font = 'bold 18px monospace'
      ctx.textAlign = 'left'
      ctx.fillText(`TVM ${String(s.permittedKmh).padStart(3, '0')}  NEXT ${String(s.nextTargetKmh).padStart(3, '0')}`, 88, 225)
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
    color: 0x2254b8,
    roughness: 0.18,
    metalness: 0.22,
    clearcoat: 0.9,
  })
  const skirtMat = new T.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.45, metalness: 0.35 })
  const darkMat = new T.MeshStandardMaterial({ color: 0x222a35, roughness: 0.55, metalness: 0.5 })
  const wheelMat = new T.MeshStandardMaterial({ color: 0x475569, metalness: 0.85, roughness: 0.22 })
  const steelMat = new T.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.75, roughness: 0.3 })

  // Rear curved fuselage section (behind nose/cab at z = -L/2 + 6.4)
  const noseLen = 6.4
  const bodyLen = L - noseLen
  const bodyZ = noseLen / 2
  const bodyMesh = new T.Mesh(createFuselageGeo(W, H, F, bodyLen), bodyMat)
  bodyMesh.position.z = bodyZ
  bodyMesh.castShadow = true
  bodyMesh.receiveShadow = true
  g.add(bodyMesh)

  // Authentic KTX-Sancheon side livery: Korail Royal Blue upper roof/shoulder sweep + clean pearl-white flank + silver lower skirt
  for (const side of [-1, 1]) {
    const upperBlue = new T.Mesh(new T.BoxGeometry(0.04, 0.58, bodyLen - 0.1), blueMat)
    upperBlue.position.set(side * (W / 2 + 0.006), H - 0.50, bodyZ)
    g.add(upperBlue)
    const lowerSkirt = new T.Mesh(new T.BoxGeometry(0.036, 0.38, bodyLen - 0.1), skirtMat)
    lowerSkirt.position.set(side * (W / 2 + 0.005), F + 0.28, bodyZ)
    g.add(lowerSkirt)

    // Side ventilation grilles near power transformers
    const grille = new T.Mesh(new T.BoxGeometry(0.05, 0.68, 3.8), darkMat)
    grille.position.set(side * (W / 2 + 0.004), F + 1.48, bodyZ + 2.2)
    g.add(grille)

    // Crisp "KTX-산천" livery decal on clean pearl-white side flank
    const decal = new T.Mesh(
      new T.PlaneGeometry(4.2, 1.05),
      new T.MeshBasicMaterial({ map: liveryTex, transparent: true })
    )
    decal.position.set(side * (W / 2 + 0.02), F + 1.28, bodyZ - 3.6)
    decal.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2
    g.add(decal)
  }

  // Underframe skirt + detailed twin bogies
  const under = new T.Mesh(new T.BoxGeometry(W * 0.82, 0.48, L * 0.78), darkMat)
  under.position.set(0, F - 0.26, 0.8)
  g.add(under)
  addDetailedBogie(g, -L * 0.24, darkMat, wheelMat, steelMat)
  addDetailedBogie(g, L * 0.30, darkMat, wheelMat, steelMat)

  // Exterior authentic UV-textured aerodynamic KTX-Sancheon ("산천어") nose hull (zero floating boxes!)
  const extShell = new T.Group()
  const noseMat = new T.MeshPhysicalMaterial({
    map: createKtxSancheonNoseTexture(isFront),
    roughness: 0.14,
    metalness: 0.16,
    clearcoat: 0.96,
    clearcoatRoughness: 0.08,
  })
  const noseHull = new T.Mesh(createLoftedKtxNose(W, H, F, noseLen), noseMat)
  noseHull.position.z = -L / 2 + noseLen
  noseHull.castShadow = true
  extShell.add(noseHull)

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
    const blueMat = new T.MeshPhysicalMaterial({ color: 0x2254b8, roughness: 0.18, metalness: 0.22, clearcoat: 0.88 })
    const skirtMat = new T.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.45, metalness: 0.35 })
    const glassMat = new T.MeshPhysicalMaterial({ color: 0x102238, roughness: 0.06, metalness: 0.3, clearcoat: 1.0 })

    // Smooth curved-shoulder extruded coach fuselage
    const hull = new T.Mesh(createFuselageGeo(W, H, F, L - 0.28), bodyMat)
    hull.castShadow = true
    hull.receiveShadow = true
    g.add(hull)

    // Authentic KTX-Sancheon coach livery: continuous dark panoramic window band, Korail Royal Blue door vestibules & silver lower skirt
    const ledDestMat = new T.MeshBasicMaterial({ color: 0xfef08a })
    for (const side of [-1, 1]) {
      const sx = side * (W / 2 + 0.008)
      const band = new T.Mesh(new T.BoxGeometry(0.03, 0.88, L - 3.2), glassMat)
      band.position.set(sx, F + 1.44, 0)
      g.add(band)

      // Crisp vertical window divider mullions separating individual KTX panoramic windows
      for (let wz = -L / 2 + 2.4; wz <= L / 2 - 2.4; wz += 2.15) {
        const mullion = new T.Mesh(new T.BoxGeometry(0.036, 0.88, 0.14), bodyMat)
        mullion.position.set(sx, F + 1.44, wz)
        g.add(mullion)
      }

      // Glowing amber side LED destination indicator next to boarding door
      const sideLed = new T.Mesh(new T.BoxGeometry(0.04, 0.16, 0.64), ledDestMat)
      sideLed.position.set(sx, F + 1.72, -L / 2 + 2.1)
      g.add(sideLed)

      // Sleek silver-grey aerodynamic lower skirt (matching real KTX-Sancheon photo!)
      const lowerSkirt = new T.Mesh(new T.BoxGeometry(0.035, 0.38, L - 0.3), skirtMat)
      lowerSkirt.position.set(sx, F + 0.28, 0)
      g.add(lowerSkirt)

      // Iconic Korail Royal Blue full-height boarding vestibule & oval-window plug doors at coach ends!
      for (const dz of [-L / 2 + 1.0, L / 2 - 1.0]) {
        const blueVestibule = new T.Mesh(new T.BoxGeometry(0.04, 2.08, 1.55), blueMat)
        blueVestibule.position.set(sx, F + 1.18, dz)
        g.add(blueVestibule)
        const doorWin = new T.Mesh(new T.BoxGeometry(0.046, 0.72, 0.42), glassMat)
        doorWin.position.set(sx, F + 1.46, dz)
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
