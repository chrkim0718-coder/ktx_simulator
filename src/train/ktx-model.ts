import * as T from 'three'
import type { Course } from '../course.ts'
import { carCenterOffsets, KTX_SANCHEON, type KtxTrainSpec } from './fleet.ts'
import { formatClock } from '../lines.ts'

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
  update: (
    course: Course,
    position: number,
    live: CabLiveState,
    inTunnel: boolean
  ) => void
  dispose: () => void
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

class LiveCabDisplay {
  readonly canvas: HTMLCanvasElement
  readonly ctx: CanvasRenderingContext2D
  readonly texture: T.CanvasTexture
  private lastRedraw = -1

  constructor() {
    this.canvas = document.createElement('canvas')
    this.canvas.width = 768
    this.canvas.height = 220
    this.ctx = this.canvas.getContext('2d')!
    this.texture = new T.CanvasTexture(this.canvas)
    this.texture.colorSpace = T.SRGBColorSpace
    this.draw({ speedKmh: 0, permittedKmh: 80, nextTargetKmh: 80, notch: 0, elapsedSec: 0, raining: false, timeSec: 0 })
  }

  draw(s: CabLiveState) {
    if (s.timeSec - this.lastRedraw < 0.08 && this.lastRedraw >= 0) return
    this.lastRedraw = s.timeSec
    const ctx = this.ctx
    const w = this.canvas.width
    const h = this.canvas.height

    // Sleek dark sapphire cockpit glass panel
    ctx.fillStyle = '#06101e'
    ctx.fillRect(0, 0, w, h)

    // --- LEFT PANEL: Live TVM-430 Cab Signal ---
    ctx.strokeStyle = '#1e3a5f'
    ctx.lineWidth = 3
    ctx.strokeRect(12, 12, 224, 196)
    ctx.fillStyle = '#0a254d'
    ctx.fillRect(15, 15, 218, 30)
    ctx.fillStyle = '#7dd3fc'
    ctx.font = 'bold 16px monospace'
    ctx.fillText('TVM-430 CAB SIGNAL', 28, 35)

    const over = s.speedKmh > s.permittedKmh + 5
    const warn = s.nextTargetKmh < s.permittedKmh
    ctx.fillStyle = over ? '#450a0a' : '#052e16'
    ctx.fillRect(28, 60, 192, 66)
    ctx.strokeStyle = over ? '#ef4444' : warn ? '#f59e0b' : '#22c55e'
    ctx.lineWidth = 3
    ctx.strokeRect(28, 60, 192, 66)
    ctx.fillStyle = over ? '#fca5a5' : warn ? '#fcd34d' : '#4ade80'
    ctx.font = 'bold 46px monospace'
    ctx.textAlign = 'center'
    ctx.fillText(String(s.permittedKmh).padStart(3, '0'), 124, 108)

    ctx.textAlign = 'left'
    ctx.fillStyle = '#94a3b8'
    ctx.font = 'bold 15px monospace'
    ctx.fillText(`NEXT: ${String(s.nextTargetKmh).padStart(3, '0')} km/h`, 30, 158)
    ctx.fillStyle = '#38bdf8'
    ctx.fillText(`TIME: ${formatClock(s.elapsedSec)}`, 30, 186)

    // --- CENTER PANEL: Live Analog + Digital 350 km/h Speedometer ---
    ctx.strokeStyle = '#1e3a5f'
    ctx.lineWidth = 3
    ctx.strokeRect(250, 12, 268, 196)

    const cx = 384
    const cy = 122
    const r = 74
    const startA = Math.PI * 0.78
    const endA = Math.PI * 2.22

    // Background scale arc
    ctx.beginPath()
    ctx.arc(cx, cy, r, startA, endA)
    ctx.strokeStyle = '#1e293b'
    ctx.lineWidth = 10
    ctx.stroke()

    // Permitted speed green arc
    const permFrac = Math.min(1, s.permittedKmh / 350)
    ctx.beginPath()
    ctx.arc(cx, cy, r, startA, startA + (endA - startA) * permFrac)
    ctx.strokeStyle = 'rgba(34, 197, 94, 0.35)'
    ctx.lineWidth = 10
    ctx.stroke()

    // Live speed glowing cyan/red arc
    const vFrac = Math.min(1, s.speedKmh / 350)
    const curA = startA + (endA - startA) * vFrac
    ctx.beginPath()
    ctx.arc(cx, cy, r, startA, curA)
    ctx.strokeStyle = over ? '#ef4444' : '#38bdf8'
    ctx.lineWidth = 10
    ctx.stroke()

    // Analog needle
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.lineTo(cx + Math.cos(curA) * (r - 12), cy + Math.sin(curA) * (r - 12))
    ctx.strokeStyle = '#f8fafc'
    ctx.lineWidth = 3
    ctx.stroke()

    // Digital readout
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 42px monospace'
    ctx.textAlign = 'center'
    ctx.fillText(String(Math.round(s.speedKmh)), cx, cy + 12)
    ctx.fillStyle = '#94a3b8'
    ctx.font = 'bold 14px monospace'
    ctx.fillText('km/h', cx, cy + 34)

    // --- RIGHT PANEL: Live TCMS Traction / Brake Bar ---
    ctx.textAlign = 'left'
    ctx.strokeStyle = '#1e3a5f'
    ctx.lineWidth = 3
    ctx.strokeRect(532, 12, 224, 196)
    ctx.fillStyle = '#0a254d'
    ctx.fillRect(535, 15, 218, 30)
    ctx.fillStyle = '#7dd3fc'
    ctx.font = 'bold 16px monospace'
    ctx.fillText('TCMS · KTX-110000', 550, 35)

    // 10-car health blocks
    for (let i = 0; i < 10; i++) {
      ctx.fillStyle = i === 0 || i === 9 ? '#38bdf8' : '#22c55e'
      ctx.fillRect(546 + i * 20, 62, 16, 22)
    }

    // Live notch power/brake meter
    ctx.fillStyle = '#94a3b8'
    ctx.font = 'bold 15px monospace'
    const nLabel = s.notch === -8 ? 'EB' : s.notch < 0 ? `B${-s.notch}` : s.notch > 0 ? `P${s.notch}` : 'N'
    ctx.fillText(`NOTCH: ${nLabel}`, 548, 118)

    ctx.fillStyle = '#0f172a'
    ctx.fillRect(548, 130, 192, 22)
    if (s.notch > 0) {
      ctx.fillStyle = '#38bdf8'
      ctx.fillRect(548, 130, (192 * s.notch) / 5, 22)
    } else if (s.notch < 0) {
      ctx.fillStyle = s.notch === -8 ? '#ef4444' : '#f59e0b'
      ctx.fillRect(548, 130, (192 * Math.abs(s.notch)) / 8, 22)
    }

    ctx.fillStyle = '#cbd5e1'
    ctx.font = '14px monospace'
    ctx.fillText('25kV AC · 8,800 kW', 548, 184)

    this.texture.needsUpdate = true
  }

  dispose() {
    this.texture.dispose()
  }
}

function makePowerCar(
  spec: KtxTrainSpec,
  isFront: boolean,
  cabDisplayTex: T.CanvasTexture
): {
  group: T.Group
  handle: T.Object3D
  cabInterior: T.Group
  extWindshield: T.Mesh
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
    roughness: 0.18,
    metalness: 0.15,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
  })
  const blueMat = new T.MeshPhysicalMaterial({
    color: c.blueStripe,
    roughness: 0.22,
    metalness: 0.2,
    clearcoat: 0.8,
  })
  const darkMat = new T.MeshStandardMaterial({ color: 0x2a3340, roughness: 0.55, metalness: 0.45 })
  const roofMat = new T.MeshStandardMaterial({ color: 0xd0d8e2, roughness: 0.35, metalness: 0.35 })
  const glassMat = new T.MeshPhysicalMaterial({
    color: 0x10243d,
    roughness: 0.06,
    metalness: 0.15,
    transmission: 0.35,
    transparent: true,
    opacity: 0.52,
    clearcoat: 1.0,
  })

  const cabZoneLen = 5.8
  const bodyLen = L - cabZoneLen
  const bodyZ = cabZoneLen / 2
  const bodyMesh = new T.Mesh(new T.BoxGeometry(W, H - F, bodyLen), bodyMat)
  bodyMesh.position.set(0, F + (H - F) / 2, bodyZ)
  bodyMesh.castShadow = true
  bodyMesh.receiveShadow = true
  g.add(bodyMesh)

  const stripe = new T.Mesh(new T.BoxGeometry(W + 0.03, 0.55, bodyLen + 0.1), blueMat)
  stripe.position.set(0, F + 0.42, bodyZ)
  g.add(stripe)

  const roof = new T.Mesh(new T.BoxGeometry(W * 0.88, 0.22, bodyLen * 0.96), roofMat)
  roof.position.set(0, H + 0.1, bodyZ)
  g.add(roof)

  const under = new T.Mesh(new T.BoxGeometry(W * 0.84, 0.52, L * 0.82), darkMat)
  under.position.set(0, F - 0.3, 0.6)
  g.add(under)

  const wheelMat = new T.MeshStandardMaterial({ color: 0x475569, metalness: 0.82, roughness: 0.25 })
  for (const bz of [-L * 0.26, L * 0.32]) {
    const bogie = new T.Mesh(new T.BoxGeometry(2.1, 0.44, 3.1), darkMat)
    bogie.position.set(0, 0.52, bz)
    g.add(bogie)
    for (const wz of [-0.95, 0.95]) {
      for (const wx of [-0.75, 0.75]) {
        const wheel = new T.Mesh(new T.CylinderGeometry(0.44, 0.44, 0.14, 16), wheelMat)
        wheel.rotation.z = Math.PI / 2
        wheel.position.set(wx, 0.44, bz + wz)
        g.add(wheel)
      }
    }
  }

  // Smooth extruded aerodynamic KTX-Sancheon bullet nose
  const noseShape = new T.Shape()
  noseShape.moveTo(0, 0)
  noseShape.lineTo(5.8, 0.08)
  noseShape.quadraticCurveTo(5.65, 0.52, 4.4, 0.78)
  noseShape.quadraticCurveTo(3.2, 0.96, 2.0, 1.04)
  noseShape.lineTo(0, 1.04)
  noseShape.closePath()
  const noseGeo = new T.ExtrudeGeometry(noseShape, {
    depth: W * 0.92,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.12,
    bevelSegments: 4,
  })
  noseGeo.rotateY(Math.PI / 2)
  noseGeo.translate(-(W * 0.92) / 2, F - 0.12, -L / 2 + 5.8)
  const smoothNose = new T.Mesh(noseGeo, bodyMat)
  smoothNose.castShadow = true
  g.add(smoothNose)

  const noseStripe = new T.Mesh(new T.BoxGeometry(W * 0.96, 0.34, 4.8), blueMat)
  noseStripe.position.set(0, F + 0.24, -L / 2 + 3.2)
  g.add(noseStripe)

  const cabRoof = new T.Mesh(new T.BoxGeometry(W * 0.88, 0.24, 2.6), bodyMat)
  cabRoof.position.set(0, H - 0.06, -L / 2 + 4.55)
  g.add(cabRoof)

  const extWindshield = new T.Mesh(new T.BoxGeometry(W * 0.86, 1.48, 0.1), glassMat)
  extWindshield.position.set(0, F + 1.56, -L / 2 + 3.35)
  extWindshield.rotation.x = 0.66
  g.add(extWindshield)

  // Bright LED Headlights / Taillights (blooms subtly!)
  const lampColor = isFront ? 0xffffff : 0xff2b3d
  const lampMat = new T.MeshBasicMaterial({ color: lampColor })
  for (const side of [-1, 1]) {
    const lamp = new T.Mesh(new T.BoxGeometry(0.46, 0.16, 0.12), lampMat)
    lamp.position.set(side * 0.68, F + 0.34, -L / 2 + 0.35)
    g.add(lamp)
  }

  // Rooftop Pantograph with ceramic insulators
  const pantoMat = new T.MeshStandardMaterial({ color: 0x64748b, metalness: 0.78, roughness: 0.28 })
  const insMat = new T.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.35 })
  const pantoBase = new T.Mesh(new T.BoxGeometry(1.15, 0.14, 1.5), pantoMat)
  pantoBase.position.set(0, H + 0.26, L * 0.24)
  g.add(pantoBase)
  for (const ix of [-0.4, 0.4]) {
    for (const iz of [-0.5, 0.5]) {
      const ins = new T.Mesh(new T.CylinderGeometry(0.06, 0.08, 0.22, 8), insMat)
      ins.position.set(ix, H + 0.2, L * 0.24 + iz)
      g.add(ins)
    }
  }
  const pantoArm = new T.Mesh(new T.BoxGeometry(0.09, 1.0, 0.09), pantoMat)
  pantoArm.position.set(0, H + 0.75, L * 0.24)
  pantoArm.rotation.x = 0.42
  g.add(pantoArm)
  const pantoPan = new T.Mesh(new T.BoxGeometry(1.5, 0.06, 0.24), pantoMat)
  pantoPan.position.set(0, H + 1.22, L * 0.22)
  g.add(pantoPan)

  const handlePivot = new T.Group()
  const cabInterior = new T.Group()
  const wipers: T.Object3D[] = []

  if (isFront) {
    const deskMat = new T.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.28 })
    const trimMat = new T.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.48, metalness: 0.38 })

    const desk = new T.Mesh(new T.BoxGeometry(W * 0.84, 0.42, 0.92), deskMat)
    desk.position.set(0, F + 0.80, -L / 2 + 3.85)
    desk.receiveShadow = true
    cabInterior.add(desk)

    // Live-updating 3D cockpit instrument display
    const fascia = new T.Mesh(
      new T.PlaneGeometry(1.48, 0.42),
      new T.MeshBasicMaterial({ map: cabDisplayTex })
    )
    fascia.position.set(0, F + 1.18, -L / 2 + 3.68)
    fascia.rotation.x = -0.22
    cabInterior.add(fascia)

    const hood = new T.Mesh(new T.BoxGeometry(1.58, 0.05, 0.28), trimMat)
    hood.position.set(0, F + 1.40, -L / 2 + 3.58)
    cabInterior.add(hood)

    // Slender A-pillars + upper sun-visor brow
    for (const side of [-1, 1]) {
      const pillar = new T.Mesh(new T.BoxGeometry(0.11, 1.45, 0.14), trimMat)
      pillar.position.set(side * 1.16, F + 1.62, -L / 2 + 3.55)
      pillar.rotation.x = 0.56
      cabInterior.add(pillar)
    }

    const brow = new T.Mesh(new T.BoxGeometry(2.38, 0.12, 0.28), trimMat)
    brow.position.set(0, F + 2.26, -L / 2 + 3.92)
    cabInterior.add(brow)

    // Animated twin windshield wipers pivoted from lower windshield edge
    for (const wx of [-0.46, 0.46]) {
      const pivot = new T.Group()
      pivot.position.set(wx, F + 1.24, -L / 2 + 3.24)
      const blade = new T.Mesh(new T.BoxGeometry(0.028, 0.62, 0.024), trimMat)
      blade.position.y = 0.31
      pivot.add(blade)
      pivot.rotation.z = -1.35 // resting flat
      cabInterior.add(pivot)
      wipers.push(pivot)
    }

    // Moving master controller lever
    handlePivot.position.set(-0.58, F + 1.02, -L / 2 + 3.98)
    const leverMat = new T.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.78, roughness: 0.18 })
    const stem = new T.Mesh(new T.CylinderGeometry(0.016, 0.016, 0.18, 10), leverMat)
    stem.position.y = 0.09
    handlePivot.add(stem)
    const grip = new T.Mesh(new T.CylinderGeometry(0.028, 0.028, 0.24, 12), trimMat)
    grip.rotation.z = Math.PI / 2
    grip.position.y = 0.18
    handlePivot.add(grip)
    cabInterior.add(handlePivot)

    g.add(cabInterior)
  } else {
    g.rotation.y = Math.PI
  }

  return { group: g, handle: handlePivot, cabInterior, extWindshield, wipers }
}

function makePassengerCoach(spec: KtxTrainSpec, withInterior: boolean, bulkheadTex: T.CanvasTexture): T.Group {
  const g = new T.Group()
  const c = spec.colors
  const L = spec.coachLength
  const W = spec.width
  const H = spec.height
  const F = spec.floorHeight

  const bodyMat = new T.MeshPhysicalMaterial({
    color: c.body,
    roughness: 0.2,
    metalness: 0.15,
    clearcoat: 0.85,
  })
  const blueMat = new T.MeshPhysicalMaterial({ color: c.blueStripe, roughness: 0.24, metalness: 0.2, clearcoat: 0.75 })
  const bandMat = new T.MeshPhysicalMaterial({ color: 0x162942, roughness: 0.08, metalness: 0.3, clearcoat: 1.0 })
  const darkMat = new T.MeshStandardMaterial({ color: 0x2a3340, roughness: 0.62, metalness: 0.4 })

  if (withInterior) {
    const wallMat = new T.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.55 })
    const floorMat = new T.MeshStandardMaterial({ color: 0x566272, roughness: 0.8 })
    const aisleMat = new T.MeshStandardMaterial({ color: 0x314b6e, roughness: 0.85 })
    const rackMat = new T.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.3, metalness: 0.35 })

    const floorMesh = new T.Mesh(new T.BoxGeometry(W - 0.14, 0.16, L), floorMat)
    floorMesh.position.set(0, F, 0)
    g.add(floorMesh)

    const aisle = new T.Mesh(new T.BoxGeometry(0.62, 0.02, L - 1.0), aisleMat)
    aisle.position.set(0, F + 0.09, 0)
    g.add(aisle)

    const ceiling = new T.Mesh(new T.BoxGeometry(W - 0.14, 0.18, L), wallMat)
    ceiling.position.set(0, H - 0.08, 0)
    g.add(ceiling)

    const ledMat = new T.MeshBasicMaterial({ color: 0xf8fbff })
    for (const lx of [-0.42, 0.42]) {
      const led = new T.Mesh(new T.BoxGeometry(0.16, 0.03, L - 1.6), ledMat)
      led.position.set(lx, H - 0.18, 0)
      g.add(led)
    }

    for (const lz of [-4.5, 4.5]) {
      const light = new T.PointLight(0xf4f8ff, 1.0, 12, 1.5)
      light.position.set(0, H - 0.35, lz)
      g.add(light)
    }

    for (const side of [-1, 1]) {
      const lowerWall = new T.Mesh(new T.BoxGeometry(0.12, 0.86, L), wallMat)
      lowerWall.position.set(side * (W / 2 - 0.06), F + 0.43, 0)
      g.add(lowerWall)

      const upperWall = new T.Mesh(new T.BoxGeometry(0.12, 0.42, L), wallMat)
      upperWall.position.set(side * (W / 2 - 0.06), H - 0.25, 0)
      g.add(upperWall)

      const stripe = new T.Mesh(new T.BoxGeometry(0.03, 0.48, L), blueMat)
      stripe.position.set(side * (W / 2 + 0.01), F + 0.34, 0)
      g.add(stripe)

      const rack = new T.Mesh(new T.BoxGeometry(0.56, 0.05, L - 1.6), rackMat)
      rack.position.set(side * (W / 2 - 0.36), H - 0.54, 0)
      g.add(rack)

      for (let z = -L / 2 + 1.1; z <= L / 2 - 1.1; z += 2.2) {
        const pillar = new T.Mesh(new T.BoxGeometry(0.13, 1.16, 0.22), wallMat)
        pillar.position.set(side * (W / 2 - 0.06), F + 1.44, z)
        g.add(pillar)
      }
    }

    const bulkhead = new T.Mesh(new T.BoxGeometry(W - 0.18, H - F, 0.14), wallMat)
    bulkhead.position.set(0, F + (H - F) / 2, -L / 2 + 0.3)
    g.add(bulkhead)

    const doorGlass = new T.Mesh(
      new T.BoxGeometry(0.76, 1.85, 0.16),
      new T.MeshStandardMaterial({ color: 0x334155, roughness: 0.2, metalness: 0.5 })
    )
    doorGlass.position.set(0, F + 1.0, -L / 2 + 0.3)
    g.add(doorGlass)

    const sign = new T.Mesh(new T.PlaneGeometry(1.18, 0.22), new T.MeshBasicMaterial({ map: bulkheadTex }))
    sign.position.set(0, H - 0.34, -L / 2 + 0.39)
    g.add(sign)

    const seatMat = new T.MeshStandardMaterial({ color: c.seatEconomy, roughness: 0.72 })
    const headMat = new T.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.75 })
    const armMat = new T.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 })

    for (let z = -L / 2 + 2.1; z <= L / 2 - 2.1; z += 1.06) {
      for (const sx of [-0.94, -0.46, 0.46, 0.94]) {
        const cushion = new T.Mesh(new T.BoxGeometry(0.43, 0.13, 0.46), seatMat)
        cushion.position.set(sx, F + 0.44, z)
        g.add(cushion)
        const back = new T.Mesh(new T.BoxGeometry(0.43, 0.74, 0.11), seatMat)
        back.position.set(sx, F + 0.84, z + 0.2)
        back.rotation.x = 0.14
        g.add(back)
        const cover = new T.Mesh(new T.BoxGeometry(0.37, 0.19, 0.12), headMat)
        cover.position.set(sx, F + 1.14, z + 0.23)
        g.add(cover)
      }
      for (const ax of [-0.7, 0.7]) {
        const arm = new T.Mesh(new T.BoxGeometry(0.05, 0.06, 0.36), armMat)
        arm.position.set(ax, F + 0.62, z)
        g.add(arm)
      }
    }
  } else {
    const box = new T.Mesh(new T.BoxGeometry(W, H - F, L - 0.26), bodyMat)
    box.position.set(0, F + (H - F) / 2, 0)
    box.castShadow = true
    box.receiveShadow = true
    g.add(box)

    const band = new T.Mesh(new T.BoxGeometry(W + 0.03, 0.86, L - 0.46), bandMat)
    band.position.set(0, F + 1.44, 0)
    g.add(band)

    const stripe = new T.Mesh(new T.BoxGeometry(W + 0.04, 0.5, L - 0.24), blueMat)
    stripe.position.set(0, F + 0.38, 0)
    g.add(stripe)
  }

  const under = new T.Mesh(new T.BoxGeometry(W * 0.82, 0.46, L - 0.55), darkMat)
  under.position.set(0, F - 0.28, 0)
  g.add(under)

  const gangway = new T.Mesh(new T.BoxGeometry(2.15, 2.0, 0.44), darkMat)
  gangway.position.set(0, F + 1.1, L / 2)
  g.add(gangway)

  return g
}

export function createKtxTrain(spec: KtxTrainSpec = KTX_SANCHEON): KtxTrainModel {
  const root = new T.Group()
  const specs = carCenterOffsets(spec)
  const cars: T.Group[] = []
  const liveDisplay = new LiveCabDisplay()
  const bulkheadTex = makeBulkheadDisplayTexture()

  let masterHandle: T.Object3D = new T.Group()
  let cabInterior: T.Group = new T.Group()
  let frontExtWindshield: T.Mesh | null = null
  let frontWipers: T.Object3D[] = []

  for (const c of specs) {
    if (c.isPower) {
      const isFront = c.index === 0
      const built = makePowerCar(spec, isFront, liveDisplay.texture)
      if (isFront) {
        masterHandle = built.handle
        cabInterior = built.cabInterior
        frontExtWindshield = built.extWindshield
        frontWipers = built.wipers
      }
      cars.push(built.group)
      root.add(built.group)
    } else {
      const coach = makePassengerCoach(spec, c.index === 1, bulkheadTex)
      cars.push(coach)
      root.add(coach)
    }
  }

  const headlightL = new T.SpotLight(0xf4f9ff, 260, 280, 0.45, 0.55, 1.1)
  const headlightR = new T.SpotLight(0xf4f9ff, 260, 280, 0.45, 0.55, 1.1)
  headlightL.position.set(-0.68, spec.floorHeight + 0.42, -spec.powerCarLength / 2 + 0.3)
  headlightR.position.set(0.68, spec.floorHeight + 0.42, -spec.powerCarLength / 2 + 0.3)
  const targetL = new T.Object3D()
  const targetR = new T.Object3D()
  targetL.position.set(-0.68, 0.7, -spec.powerCarLength / 2 - 95)
  targetR.position.set(0.68, 0.7, -spec.powerCarLength / 2 - 95)
  cars[0].add(headlightL, targetL, headlightR, targetR)
  headlightL.target = targetL
  headlightR.target = targetR

  const setCabMode = (inCab: boolean) => {
    if (frontExtWindshield) frontExtWindshield.visible = !inCab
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
    masterHandle.rotation.x = -live.notch * 0.085
    liveDisplay.draw(live)

    // Animate windshield wipers smoothly during rain
    const wiperAngle = live.raining ? -0.65 + Math.sin(live.timeSec * 4.2) * 0.72 : -1.35
    for (const w of frontWipers) {
      w.rotation.z += (wiperAngle - w.rotation.z) * 0.18
    }

    const lampPower = inTunnel ? 420 : 14
    headlightL.intensity = lampPower
    headlightR.intensity = lampPower
  }

  const dispose = () => {
    liveDisplay.dispose()
    bulkheadTex.dispose()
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
