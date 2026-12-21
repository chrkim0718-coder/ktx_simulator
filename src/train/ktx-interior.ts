import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { KtxTrainSpec } from './fleet.ts'

const CABIN_PASSENGERS = [
  '/models/passengers/character-female-a.glb',
  '/models/passengers/character-male-b.glb',
  '/models/passengers/character-female-c.glb',
  '/models/passengers/character-male-d.glb',
]
const cabinGltf = new GLTFLoader()

function createUpholsteryTexture(): T.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 128
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#1d4678'
  ctx.fillRect(0, 0, 128, 128)
  // Subtle woven Korail KTX moquette pattern
  for (let y = 0; y < 128; y += 4) {
    for (let x = 0; x < 128; x += 4) {
      const alt = ((x + y) / 4) % 2 === 0
      ctx.fillStyle = alt ? 'rgba(56, 189, 248, 0.14)' : 'rgba(15, 23, 42, 0.22)'
      ctx.fillRect(x, y, 2, 2)
    }
  }
  const tex = new T.CanvasTexture(c)
  tex.wrapS = T.RepeatWrapping
  tex.wrapT = T.RepeatWrapping
  tex.repeat.set(2, 3)
  tex.colorSpace = T.SRGBColorSpace
  return tex
}

function createCarpetTexture(): T.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 256
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#364152'
  ctx.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 3200; i++) {
    const x = (i * 67) % 256
    const y = (i * 131 + Math.floor(i / 5) * 7) % 256
    ctx.fillStyle = i % 3 === 0 ? 'rgba(148,163,184,0.18)' : 'rgba(15,23,42,0.22)'
    ctx.fillRect(x, y, 2, 2)
  }
  const tex = new T.CanvasTexture(c)
  tex.wrapS = T.RepeatWrapping
  tex.wrapT = T.RepeatWrapping
  tex.repeat.set(3, 18)
  tex.colorSpace = T.SRGBColorSpace
  return tex
}

/** Sculpted ergonomic KTX-Sancheon backrest side-profile extrusion */
function createContouredBackrestGeo(): T.ExtrudeGeometry {
  const s = new T.Shape()
  s.moveTo(0, 0)
  s.lineTo(0.09, 0)
  s.quadraticCurveTo(0.11, 0.24, 0.085, 0.46) // lumbar contour
  s.quadraticCurveTo(0.06, 0.62, 0.11, 0.72) // headrest forward curve
  s.lineTo(0.03, 0.74)
  s.quadraticCurveTo(-0.02, 0.48, 0, 0)
  s.closePath()
  const geo = new T.ExtrudeGeometry(s, {
    depth: 0.40,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 3,
  })
  geo.rotateY(Math.PI / 2)
  geo.translate(-0.20, 0, 0)
  return geo
}

/**
 * Photorealistic Korail KTX-Sancheon (110000 series) Passenger Cabin
 * - Warm satin-white curved arch ceiling with golden-white indirect cove lighting
 * - Woven moquette fabric contoured 2+2 reclining seats with chrome aisle grab handles,
 *   winged headrests, white linen covers, seatback tray tables & aluminum latches
 * - Smoked-glass luggage racks with brushed aluminum brackets & under-rack reading lamp pods
 * - Textured speckled carpet, stainless aisle trim, window sills & pleated sunblind bars
 */
export function buildKtxCabinInterior(
  spec: KtxTrainSpec,
  bulkheadTex: T.CanvasTexture
): T.Group {
  const g = new T.Group()
  const L = spec.coachLength
  const W = spec.width
  const H = spec.height
  const F = spec.floorHeight

  const fabricTex = createUpholsteryTexture()
  const carpetTex = createCarpetTexture()

  const wallMat = new T.MeshPhysicalMaterial({ color: 0xebeef2, roughness: 0.42, metalness: 0.06, clearcoat: 0.2 })
  const warmPanelMat = new T.MeshStandardMaterial({ color: 0xd9d4ca, roughness: 0.52 })
  const floorMat = new T.MeshStandardMaterial({ map: carpetTex, roughness: 0.9 })
  const aisleMat = new T.MeshStandardMaterial({ color: 0x1a3352, map: carpetTex, roughness: 0.88 })
  const alumMat = new T.MeshStandardMaterial({ color: 0xd4dce6, roughness: 0.2, metalness: 0.86 })
  const chromeMat = new T.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.12, metalness: 0.94 })
  const glassRackMat = new T.MeshPhysicalMaterial({
    color: 0xc2e2ff,
    roughness: 0.08,
    metalness: 0.1,
    transparent: true,
    opacity: 0.45,
    clearcoat: 1.0,
  })
  const blueStripeMat = new T.MeshPhysicalMaterial({
    color: spec.colors.blueStripe,
    roughness: 0.2,
    metalness: 0.22,
    clearcoat: 0.85,
  })

  // 1) Textured cabin floor & navy aisle runner with brushed aluminum edging
  const floorMesh = new T.Mesh(new T.BoxGeometry(W - 0.14, 0.14, L), floorMat)
  floorMesh.position.set(0, F, 0)
  g.add(floorMesh)

  const aisle = new T.Mesh(new T.BoxGeometry(0.64, 0.02, L - 0.8), aisleMat)
  aisle.position.set(0, F + 0.08, 0)
  g.add(aisle)

  for (const s of [-1, 1]) {
    const strip = new T.Mesh(new T.BoxGeometry(0.032, 0.024, L - 0.8), alumMat)
    strip.position.set(s * 0.33, F + 0.082, 0)
    g.add(strip)
  }

  // 2) Sculpted curved arch ceiling + recessed warm-white architectural cove light troughs
  const ceilShape = new T.Shape()
  const halfW = W / 2 - 0.08
  ceilShape.moveTo(-halfW, 0)
  ceilShape.quadraticCurveTo(-halfW * 0.84, 0.44, 0, 0.48)
  ceilShape.quadraticCurveTo(halfW * 0.84, 0.44, halfW, 0)
  ceilShape.lineTo(halfW, 0.12)
  ceilShape.quadraticCurveTo(halfW * 0.84, 0.56, 0, 0.60)
  ceilShape.quadraticCurveTo(-halfW * 0.84, 0.56, -halfW, 0.12)
  ceilShape.closePath()

  const ceilGeo = new T.ExtrudeGeometry(ceilShape, { depth: L, bevelEnabled: false, curveSegments: 14 })
  ceilGeo.translate(0, H - 0.56, -L / 2)
  g.add(new T.Mesh(ceilGeo, wallMat))

  // Warm golden-white indirect ceiling light strips + center HVAC diffuser grille
  const coveLedMat = new T.MeshBasicMaterial({ color: 0xfff7e6 })
  for (const lx of [-0.48, 0.48]) {
    const led = new T.Mesh(new T.BoxGeometry(0.11, 0.022, L - 1.4), coveLedMat)
    led.position.set(lx, H - 0.14, 0)
    g.add(led)
  }
  const hvacStrip = new T.Mesh(new T.BoxGeometry(0.24, 0.02, L - 1.4), new T.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.6 }))
  hvacStrip.position.set(0, H - 0.10, 0)
  g.add(hvacStrip)

  // Soft warm architectural cabin lighting (no harsh glare, realistic contrast!)
  for (const lz of [-5.2, 0, 5.2]) {
    const light = new T.PointLight(0xfff1dc, 1.05, 11, 1.6)
    light.position.set(0, H - 0.34, lz)
    g.add(light)
  }

  // 3) Side walls, warm wood-tone window sills, sculpted pillars, roller-blind valances & smoked-glass racks
  const sillMat = new T.MeshStandardMaterial({ color: 0xb8afa3, roughness: 0.38, metalness: 0.18 })
  const gasketMat = new T.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 })
  const blindMat = new T.MeshStandardMaterial({ color: 0xd6d3cd, roughness: 0.75 })

  for (const side of [-1, 1]) {
    const wx = side * (W / 2 - 0.07)

    const lowerWall = new T.Mesh(new T.BoxGeometry(0.12, 0.84, L), warmPanelMat)
    lowerWall.position.set(wx, F + 0.42, 0)
    g.add(lowerWall)

    // Wide sculpted armrest window sill ledge
    const sill = new T.Mesh(new T.BoxGeometry(0.20, 0.042, L - 0.6), sillMat)
    sill.position.set(wx - side * 0.05, F + 0.85, 0)
    g.add(sill)

    const stripe = new T.Mesh(new T.BoxGeometry(0.03, 0.5, L), blueStripeMat)
    stripe.position.set(side * (W / 2 + 0.01), F + 0.34, 0)
    g.add(stripe)

    const upperWall = new T.Mesh(new T.BoxGeometry(0.12, 0.38, L), wallMat)
    upperWall.position.set(wx, H - 0.28, 0)
    g.add(upperWall)

    // Pleated pull-down sunblind + metallic bottom pull bar
    const blind = new T.Mesh(new T.BoxGeometry(0.036, 0.15, L - 1.2), blindMat)
    blind.position.set(wx - side * 0.05, H - 0.51, 0)
    g.add(blind)
    const blindBar = new T.Mesh(new T.BoxGeometry(0.044, 0.02, L - 1.2), alumMat)
    blindBar.position.set(wx - side * 0.05, H - 0.585, 0)
    g.add(blindBar)

    // Smoked-glass overhead luggage rack + polished chrome front rail + under-rack LED reading light rail
    const rack = new T.Mesh(new T.BoxGeometry(0.58, 0.022, L - 1.4), glassRackMat)
    rack.position.set(side * (W / 2 - 0.39), H - 0.56, 0)
    g.add(rack)
    const rackLip = new T.Mesh(new T.CylinderGeometry(0.018, 0.018, L - 1.4, 10), chromeMat)
    rackLip.rotation.x = Math.PI / 2
    rackLip.position.set(side * (W / 2 - 0.67), H - 0.55, 0)
    g.add(rackLip)

    for (let z = -L / 2 + 1.1; z <= L / 2 - 1.1; z += 2.2) {
      const pillar = new T.Mesh(new T.BoxGeometry(0.11, 1.14, 0.18), wallMat)
      pillar.position.set(wx, F + 1.42, z)
      g.add(pillar)
      for (const gz of [-0.095, 0.095]) {
        const gasket = new T.Mesh(new T.BoxGeometry(0.128, 1.12, 0.028), gasketMat)
        gasket.position.set(wx, F + 1.42, z + gz)
        g.add(gasket)
      }
      const bracket = new T.Mesh(new T.BoxGeometry(0.58, 0.042, 0.042), alumMat)
      bracket.position.set(side * (W / 2 - 0.39), H - 0.58, z)
      g.add(bracket)
    }
  }

  // 4) Vestibule bulkhead with stainless automatic sliding glass door & illuminated LED route ticker
  const bulkhead = new T.Mesh(new T.BoxGeometry(W - 0.16, H - F, 0.14), warmPanelMat)
  bulkhead.position.set(0, F + (H - F) / 2, -L / 2 + 0.32)
  g.add(bulkhead)

  const doorFrame = new T.Mesh(new T.BoxGeometry(0.92, 1.98, 0.16), alumMat)
  doorFrame.position.set(0, F + 1.05, -L / 2 + 0.33)
  g.add(doorFrame)

  const doorGlass = new T.Mesh(
    new T.BoxGeometry(0.76, 1.84, 0.18),
    new T.MeshPhysicalMaterial({ color: 0x162436, roughness: 0.08, metalness: 0.3, clearcoat: 1.0 })
  )
  doorGlass.position.set(0, F + 1.05, -L / 2 + 0.33)
  g.add(doorGlass)

  const signBezel = new T.Mesh(new T.BoxGeometry(1.28, 0.28, 0.06), gasketMat)
  signBezel.position.set(0, H - 0.38, -L / 2 + 0.40)
  g.add(signBezel)
  const sign = new T.Mesh(new T.PlaneGeometry(1.18, 0.22), new T.MeshBasicMaterial({ map: bulkheadTex }))
  sign.position.set(0, H - 0.38, -L / 2 + 0.436)
  g.add(sign)

  // 5) Contoured Woven-Fabric 2+2 KTX-Sancheon Reclining Seats + Chrome Aisle Grab Handles + Fold Tables
  const fabricMat = new T.MeshStandardMaterial({ map: fabricTex, roughness: 0.82 })
  const headMat = new T.MeshStandardMaterial({ color: 0xf6f7f9, roughness: 0.72 })
  const shellMat = new T.MeshStandardMaterial({ color: 0xd0d6de, roughness: 0.4, metalness: 0.15 })
  const armMat = new T.MeshStandardMaterial({ color: 0x1e2530, roughness: 0.42, metalness: 0.25 })

  const cushionGeo = new T.BoxGeometry(0.42, 0.12, 0.45)
  const backGeo = createContouredBackrestGeo()
  const headGeo = new T.BoxGeometry(0.35, 0.17, 0.115)
  const tableGeo = new T.BoxGeometry(0.34, 0.25, 0.022)
  const latchGeo = new T.BoxGeometry(0.06, 0.025, 0.028)
  const legGeo = new T.CylinderGeometry(0.032, 0.042, 0.34, 8)
  const armGeo = new T.BoxGeometry(0.055, 0.052, 0.38)
  const grabGeo = new T.CylinderGeometry(0.012, 0.012, 0.18, 8)

  for (let z = -L / 2 + 2.0; z <= L / 2 - 2.0; z += 1.06) {
    for (const px of [-0.70, 0.70]) {
      const leg = new T.Mesh(legGeo, alumMat)
      leg.position.set(px, F + 0.24, z)
      g.add(leg)
    }

    for (const sx of [-0.94, -0.46, 0.46, 0.94]) {
      const cushion = new T.Mesh(cushionGeo, fabricMat)
      cushion.position.set(sx, F + 0.43, z)
      g.add(cushion)

      const back = new T.Mesh(backGeo, fabricMat)
      back.position.set(sx, F + 0.48, z + 0.22)
      back.rotation.x = 0.12
      g.add(back)

      const head = new T.Mesh(headGeo, headMat)
      head.position.set(sx, F + 1.13, z + 0.26)
      head.rotation.x = 0.12
      g.add(head)

      // Folded seatback tray table + brushed metal turn-latch
      const table = new T.Mesh(tableGeo, shellMat)
      table.position.set(sx, F + 0.79, z + 0.285)
      table.rotation.x = 0.12
      g.add(table)

      const latch = new T.Mesh(latchGeo, alumMat)
      latch.position.set(sx, F + 0.94, z + 0.288)
      latch.rotation.x = 0.12
      g.add(latch)

      // Polished chrome grab handle on every aisle-side seat shoulder (authentic KTX detail!)
      if (Math.abs(sx) < 0.6) {
        const grab = new T.Mesh(grabGeo, chromeMat)
        grab.position.set(sx + (sx < 0 ? 0.22 : -0.22), F + 1.11, z + 0.25)
        g.add(grab)
      }
    }

    for (const ax of [-1.18, -0.70, -0.22, 0.22, 0.70, 1.18]) {
      const arm = new T.Mesh(armGeo, armMat)
      arm.position.set(ax, F + 0.60, z + 0.02)
      g.add(arm)
    }
  }

  // Place seated 3D .glb passengers from seoul-line2 inside Car 1 seats!
  const seatedSlots: [number, number][] = [
    [-0.94, -5.2],
    [0.94, -3.1],
    [-0.46, -1.0],
    [0.46, 1.1],
    [-0.94, 2.2],
    [0.94, 4.3],
  ]
  seatedSlots.forEach(([sx, sz], idx) => {
    const url = CABIN_PASSENGERS[idx % CABIN_PASSENGERS.length]
    cabinGltf.load(
      url,
      (gltf) => {
        const p = gltf.scene
        p.scale.setScalar(1.45)
        p.position.set(sx, F + 0.28, sz)
        p.rotation.y = Math.PI // facing forward (-Z)
        g.add(p)
      },
      undefined,
      () => {}
    )
  })

  return g
}
