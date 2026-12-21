import * as T from 'three'
import type { Course } from '../course.ts'
import type { EnvType } from '../lines.ts'
import {
  createMountainSurfaceTexture,
  createTerrainTexture,
  createTrackSlabTexture,
  createUrbanCityGroundTexture,
} from './textures.ts'

export const CHUNK_LEN = 120
const TRACK_SEP = 4.8
const SUB_LEN = 24

export interface CorridorMaterials {
  slab: T.MeshStandardMaterial
  rail: T.MeshStandardMaterial
  mast: T.MeshStandardMaterial
  wire: T.MeshBasicMaterial
  barrierLower: T.MeshStandardMaterial
  barrierGlass: T.MeshPhysicalMaterial
  tunnelWall: T.MeshStandardMaterial
  tunnelLight: T.MeshBasicMaterial
  tunnelExitSign: T.MeshBasicMaterial
  viaduct: T.MeshStandardMaterial
  truss: T.MeshStandardMaterial
  terrain: T.MeshStandardMaterial
  urbanGround: T.MeshStandardMaterial
  mountain: T.MeshStandardMaterial
  farMountain: T.MeshStandardMaterial
  building: T.MeshStandardMaterial
  buildingOffice: T.MeshStandardMaterial
  buildingStone: T.MeshStandardMaterial
  buildingRoof: T.MeshStandardMaterial
  grassStrip: T.MeshStandardMaterial
  treeFoliage: T.MeshStandardMaterial
  kmPost: T.MeshBasicMaterial
  road: T.MeshStandardMaterial
  water: T.MeshPhysicalMaterial
  dispose: () => void
}

function createExpresswayTexture(): T.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 256
  const ctx = c.getContext('2d')!
  // Dark weathered asphalt
  ctx.fillStyle = '#2d333b'
  ctx.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 2000; i++) {
    const x = (i * 53) % 256
    const y = (i * 107) % 256
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.08)'
    ctx.fillRect(x, y, 2, 2)
  }
  // Outer white shoulder lines
  ctx.fillStyle = '#e2e8f0'
  ctx.fillRect(10, 0, 5, 256)
  ctx.fillRect(241, 0, 5, 256)
  // Double yellow center divider
  ctx.fillStyle = '#eab308'
  ctx.fillRect(123, 0, 4, 256)
  ctx.fillRect(129, 0, 4, 256)
  // Dashed white lane lines
  ctx.fillStyle = '#e2e8f0'
  for (let y = 12; y < 256; y += 64) {
    ctx.fillRect(68, y, 4, 34)
    ctx.fillRect(184, y, 4, 34)
  }
  const tex = new T.CanvasTexture(c)
  tex.wrapS = T.RepeatWrapping
  tex.wrapT = T.RepeatWrapping
  tex.repeat.set(1, 6)
  tex.anisotropy = 8
  tex.colorSpace = T.SRGBColorSpace
  return tex
}

export function createCorridorMaterials(): CorridorMaterials {
  const loader = new T.TextureLoader()
  const loadTex = (url: string, rx: number, ry: number, srgb = true) => {
    const t = loader.load(url)
    t.wrapS = T.RepeatWrapping
    t.wrapT = T.RepeatWrapping
    t.repeat.set(rx, ry)
    t.anisotropy = 8
    if (srgb) t.colorSpace = T.SRGBColorSpace
    return t
  }

  const slabTex = createTrackSlabTexture()
  const terrainTex = createTerrainTexture()
  const mountainTex = createMountainSurfaceTexture()

  const concreteDiff = loadTex('/materials/concrete_slab_wall_02_Diffuse.webp', 2, 2, true)
  const concreteNor = loadTex('/materials/concrete_slab_wall_02_nor_gl.webp', 2, 2, false)
  const concreteRough = loadTex('/materials/concrete_slab_wall_02_Rough.webp', 2, 2, false)

  const tunnelDiff = loadTex('/materials/concrete_wall_009_Diffuse.webp', 3, 1, true)
  const tunnelNor = loadTex('/materials/concrete_wall_009_nor_gl.webp', 3, 1, false)
  const tunnelRough = loadTex('/materials/concrete_wall_009_Rough.webp', 3, 1, false)

  const metalDiff = loadTex('/materials/metal_plate_02_Diffuse.webp', 2, 2, true)
  const metalNor = loadTex('/materials/metal_plate_02_nor_gl.webp', 2, 2, false)
  const metalRough = loadTex('/materials/metal_plate_02_Rough.webp', 2, 2, false)

  const facadeTex = loadTex('/art/facades.webp', 1, 1, true)
  const urbanGroundDiff = createUrbanCityGroundTexture()
  const urbanGroundNor = loadTex('/materials/concrete_floor_03_nor_gl.webp', 14, 4, false)
  const treeTex = loadTex('/art/riverside-trees.webp', 1, 1, true)
  treeTex.wrapS = T.ClampToEdgeWrapping
  treeTex.wrapT = T.ClampToEdgeWrapping

  const slab = new T.MeshStandardMaterial({ map: slabTex, normalMap: concreteNor, roughness: 0.85, metalness: 0.05 })
  const rail = new T.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.9, roughness: 0.16 })
  const mast = new T.MeshStandardMaterial({
    map: metalDiff,
    normalMap: metalNor,
    roughnessMap: metalRough,
    color: 0xb8c4d1,
    metalness: 0.65,
    roughness: 0.34,
  })
  const wire = new T.MeshBasicMaterial({ color: 0x334155 })
  const barrierLower = new T.MeshStandardMaterial({
    map: concreteDiff,
    normalMap: concreteNor,
    roughnessMap: concreteRough,
    color: 0xc2cbd6,
    roughness: 0.72,
    metalness: 0.15,
  })
  const barrierGlass = new T.MeshPhysicalMaterial({
    color: 0xbae6fd,
    roughness: 0.1,
    metalness: 0.1,
    transparent: true,
    opacity: 0.38,
    clearcoat: 0.95,
  })
  const tunnelWall = new T.MeshStandardMaterial({
    map: tunnelDiff,
    normalMap: tunnelNor,
    roughnessMap: tunnelRough,
    color: 0x76808d,
    roughness: 0.9,
    side: T.DoubleSide,
  })
  const tunnelLight = new T.MeshBasicMaterial({ color: 0xffe8a3 })
  const tunnelExitSign = new T.MeshBasicMaterial({ color: 0x22c55e })
  const viaduct = new T.MeshStandardMaterial({
    map: concreteDiff,
    normalMap: concreteNor,
    roughnessMap: concreteRough,
    color: 0xc8d0da,
    roughness: 0.85,
  })
  const truss = new T.MeshStandardMaterial({
    map: metalDiff,
    normalMap: metalNor,
    roughnessMap: metalRough,
    color: 0x8090a4,
    metalness: 0.62,
    roughness: 0.36,
  })
  const terrain = new T.MeshStandardMaterial({ map: terrainTex, roughness: 0.95 })
  const urbanGround = new T.MeshStandardMaterial({ map: urbanGroundDiff, normalMap: urbanGroundNor, normalScale: new T.Vector2(0.25, 0.25), color: 0xdce2e8, roughness: 0.9 })
  // High-detail textured & slope/elevation vertex-colored Korean mountain range material
  const mountain = new T.MeshStandardMaterial({
    map: mountainTex,
    vertexColors: true,
    normalMap: concreteNor,
    normalScale: new T.Vector2(0.55, 0.55),
    roughness: 0.94,
    metalness: 0.02,
    flatShading: false,
  })
  // Distant atmospheric blue-haze mountain range (겹산)
  const farMountain = new T.MeshStandardMaterial({
    map: mountainTex,
    vertexColors: true,
    roughness: 0.98,
    metalness: 0.0,
    flatShading: false,
  })
  const building = new T.MeshStandardMaterial({ map: facadeTex, color: 0xf4eee4, roughness: 0.48, metalness: 0.14 })
  const buildingOffice = new T.MeshStandardMaterial({ map: facadeTex, color: 0xb8d0e8, roughness: 0.26, metalness: 0.42 })
  const buildingStone = new T.MeshStandardMaterial({ map: facadeTex, color: 0xd6dce2, roughness: 0.54, metalness: 0.12 })
  const buildingRoof = new T.MeshStandardMaterial({ map: concreteDiff, color: 0x8a94a0, roughness: 0.9 })
  const grassStrip = new T.MeshStandardMaterial({ map: terrainTex, color: 0x95b884, roughness: 0.95 })
  // Real photographic alpha-blended tree foliage reused from seoul-line2
  const treeFoliage = new T.MeshStandardMaterial({
    map: treeTex,
    alphaTest: 0.38,
    side: T.DoubleSide,
    roughness: 0.88,
  })
  const kmPost = new T.MeshBasicMaterial({ color: 0xf8fafc })
  const roadTex = createExpresswayTexture()
  const road = new T.MeshStandardMaterial({ map: roadTex, roughness: 0.88 })
  const water = new T.MeshPhysicalMaterial({ color: 0x1d5e94, roughness: 0.12, metalness: 0.25, clearcoat: 0.95 })

  const mats = [
    slab, rail, mast, wire, barrierLower, barrierGlass, tunnelWall, tunnelLight, tunnelExitSign,
    viaduct, truss, terrain, urbanGround, mountain, farMountain, building, buildingOffice, buildingStone, buildingRoof, grassStrip, treeFoliage, kmPost, road, water,
  ]
  const texs = [
    slabTex, terrainTex, mountainTex, roadTex, urbanGroundDiff, urbanGroundNor, concreteDiff, concreteNor, concreteRough,
    tunnelDiff, tunnelNor, tunnelRough, metalDiff, metalNor, metalRough, facadeTex, treeTex,
  ]

  return {
    slab, rail, mast, wire, barrierLower, barrierGlass, tunnelWall, tunnelLight, tunnelExitSign,
    viaduct, truss, terrain, urbanGround, mountain, farMountain, building, buildingOffice, buildingStone, buildingRoof, grassStrip, treeFoliage, kmPost, road, water,
    dispose: () => {
      mats.forEach((m) => m.dispose())
      texs.forEach((t) => t.dispose())
    },
  }
}

/** Multi-octave ridged Korean mountain height function in true world space (seamless across chunks!) */
function ridgeHeight(wx: number, wz: number, lateralDist: number, scale = 1.0): number {
  const startDist = scale > 1.2 ? 220 : 34
  const rampDist = scale > 1.2 ? 240 : 140
  const blend = Math.max(0, Math.min(1, (lateralDist - startDist) / rampDist))
  const smoothBlend = blend * blend * (3 - 2 * blend)
  if (smoothBlend <= 0.0001) return 0

  // 5-octave ridged multifractal Korean mountain profile (broad massifs + sharp ridged spines + gullies + crags)
  const f1 = 0.0028 / scale
  const f2 = 0.0061 / scale
  const f3 = 0.0135 / scale
  const f4 = 0.029 / scale
  const f5 = 0.058 / scale

  const massif = (Math.sin(wx * f1 + wz * f1 * 0.85) * 0.5 + 0.5) * 58
  const r1 = Math.pow(1 - Math.abs(Math.sin(wx * f2 - wz * f2 * 0.78)), 1.6) * 44
  const r2 = Math.pow(1 - Math.abs(Math.cos(wx * f3 * 0.92 + wz * f3)), 1.8) * 20
  const gully = Math.sin(wx * f4 - wz * f4 * 1.15) * 7.5
  const crag = Math.cos(wx * f5 + wz * f5 * 0.9) * 3.0

  return Math.max(0, (18 + massif + r1 + r2 + gully + crag) * smoothBlend * scale)
}

function buildOrganicMountainStrip(
  side: -1 | 1,
  groundY: number,
  frameX: number,
  frameZ: number,
  yaw: number,
  mat: T.MeshStandardMaterial,
  extraOffsetX = 0,
  isFarLayer = false
): T.Mesh {
  const width = isFarLayer ? 580 : 440
  const length = CHUNK_LEN + 34 // generous overlap with continuous world-space height eliminates any seam!
  const segX = isFarLayer ? 28 : 42
  const segZ = isFarLayer ? 10 : 16
  const geo = new T.PlaneGeometry(width, length, segX, segZ)
  geo.rotateX(-Math.PI / 2)

  const pos = geo.attributes.position as T.BufferAttribute
  const centerX = side * (width / 2 + (isFarLayer ? 330 : 28)) - (side < 0 ? TRACK_SEP : 0) + extraOffsetX
  const cosY = Math.cos(yaw)
  const sinY = Math.sin(yaw)

  // 1) Displace vertices using TRUE world-space coordinates (wx, wz)
  for (let i = 0; i < pos.count; i++) {
    const lx = pos.getX(i)
    const lz = pos.getZ(i)
    const localX = centerX + lx
    const wx = frameX + localX * cosY + lz * sinY
    const wz = frameZ - localX * sinY + lz * cosY
    const lateralDist = Math.abs(localX)
    const h = ridgeHeight(wx, wz, lateralDist, isFarLayer ? 1.85 : 1.0)
    // Tuck outer/inner skirt edges slightly below groundY so zero sky gap ever appears
    const edgeDrop = Math.abs(lx) > width * 0.47 ? -4.0 : 0
    pos.setY(i, h + edgeDrop)
  }

  // 2) Compute true vertex normals FIRST so we can color steep cliffs with granite rock!
  geo.computeVertexNormals()
  const norm = geo.attributes.normal as T.BufferAttribute
  const colors = new Float32Array(pos.count * 3)

  const cValley = new T.Color(isFarLayer ? 0x4b6a7a : 0x3b6336)
  const cPine = new T.Color(isFarLayer ? 0x3f5e74 : 0x25482c)
  const cOlive = new T.Color(isFarLayer ? 0x4f6d82 : 0x526e37)
  const cGranite = new T.Color(isFarLayer ? 0x627a8f : 0x6c726d)
  const cPeakHaze = new T.Color(isFarLayer ? 0x7a93aa : 0x587082)
  const tmp = new T.Color()

  for (let i = 0; i < pos.count; i++) {
    const h = Math.max(0, pos.getY(i))
    const ny = Math.max(0, Math.min(1, norm.getY(i)))
    const lx = pos.getX(i)
    const lz = pos.getZ(i)
    const localX = centerX + lx
    const wx = frameX + localX * cosY + lz * sinY
    const wz = frameZ - localX * sinY + lz * cosY

    const elevT = Math.min(1, h / (isFarLayer ? 190 : 108))
    // Subtle sunlit deciduous/pine patch variation
    const patch = Math.sin(wx * 0.017 + wz * 0.013) * 0.5 + 0.5

    if (elevT < 0.38) {
      tmp.copy(cValley).lerp(cPine, elevT / 0.38)
    } else if (elevT < 0.78) {
      tmp.copy(cPine).lerp(cOlive, patch * 0.45)
      tmp.lerp(cPeakHaze, ((elevT - 0.38) / 0.4) * 0.35)
    } else {
      tmp.copy(cPine).lerp(cPeakHaze, (elevT - 0.55) / 0.45)
    }

    // Steep slopes expose Korean grey-brown granite rock faces (화강암 암벽/능선)!
    const rockFactor = Math.max(0, Math.min(1, (0.86 - ny) * 3.4)) * Math.min(1, h / 22)
    if (rockFactor > 0.01) {
      tmp.lerp(cGranite, rockFactor * 0.82)
    }

    colors[i * 3] = tmp.r
    colors[i * 3 + 1] = tmp.g
    colors[i * 3 + 2] = tmp.b
  }
  geo.setAttribute('color', new T.BufferAttribute(colors, 3))

  const mesh = new T.Mesh(geo, mat)
  mesh.position.set(centerX, groundY - 0.35, 0)
  mesh.receiveShadow = !isFarLayer
  return mesh
}

/** Realistic curved NATM horseshoe-arch KTX high-speed tunnel geometry */
function createHorseshoeTunnelGeo(length: number): T.ExtrudeGeometry {
  const s = new T.Shape()
  const rOut = 7.4
  const rIn = 6.75
  const cx = -TRACK_SEP / 2
  const segs = 18

  // Outer arch from right foot to left foot
  s.moveTo(cx + rOut, -0.3)
  s.lineTo(cx + rOut, 2.2)
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI
    s.lineTo(cx + Math.cos(a) * rOut, 2.2 + Math.sin(a) * 6.2)
  }
  s.lineTo(cx - rOut, -0.3)
  // Inner arch cavity back from left foot to right foot
  s.lineTo(cx - rIn, -0.3)
  s.lineTo(cx - rIn, 2.2)
  for (let i = segs; i >= 0; i--) {
    const a = (i / segs) * Math.PI
    s.lineTo(cx + Math.cos(a) * rIn, 2.2 + Math.sin(a) * 5.65)
  }
  s.lineTo(cx + rIn, -0.3)
  s.closePath()

  const geo = new T.ExtrudeGeometry(s, { depth: length, bevelEnabled: false })
  geo.translate(0, 0, -length / 2)
  return geo
}

export function buildCorridorChunk(
  course: Course,
  chunkIndex: number,
  mats: CorridorMaterials
): T.Group {
  const group = new T.Group()
  const startD = chunkIndex * CHUNK_LEN
  const subCount = Math.round(CHUNK_LEN / SUB_LEN)

  const slabGeo = new T.BoxGeometry(10.8, 0.42, SUB_LEN + 0.35)
  const railGeo = new T.BoxGeometry(0.11, 0.16, SUB_LEN + 0.35)
  const wireGeo = new T.BoxGeometry(0.042, 0.042, SUB_LEN + 0.35)
  const dropperGeo = new T.BoxGeometry(0.025, 0.92, 0.025)
  const barrierLowGeo = new T.BoxGeometry(0.24, 1.05, SUB_LEN + 0.35)
  const barrierTopGeo = new T.BoxGeometry(0.08, 1.25, SUB_LEN + 0.35)
  const tunnelArchGeo = createHorseshoeTunnelGeo(SUB_LEN + 0.45)
  const walkwayGeo = new T.BoxGeometry(1.15, 0.72, SUB_LEN + 0.35)
  const cableTrayGeo = new T.BoxGeometry(0.28, 0.42, SUB_LEN + 0.35)
  const pierGeo = new T.BoxGeometry(4.4, 18, 2.5)
  const trussColGeo = new T.BoxGeometry(0.45, 7.2, 0.45)
  const trussTopGeo = new T.BoxGeometry(11.8, 0.55, 0.55)
  const mastPoleGeo = new T.BoxGeometry(0.24, 7.2, 0.24)
  const mastArmGeo = new T.BoxGeometry(11.0, 0.16, 0.16)
  const cantileverGeo = new T.BoxGeometry(1.6, 0.08, 0.08)
  const highwaySegGeo = new T.PlaneGeometry(20, SUB_LEN + 2.2)
  const bldgMatsApt = [mats.building, mats.building, mats.buildingRoof, mats.buildingRoof, mats.building, mats.building]
  const bldgMatsOffice = [mats.buildingOffice, mats.buildingOffice, mats.buildingRoof, mats.buildingRoof, mats.buildingOffice, mats.buildingOffice]
  const bldgMatsStone = [mats.buildingStone, mats.buildingStone, mats.buildingRoof, mats.buildingRoof, mats.buildingStone, mats.buildingStone]
  const bldgPalettes = [bldgMatsApt, bldgMatsOffice, bldgMatsStone]
  const bldgMats = bldgMatsApt

  const euler = new T.Euler(0, 0, 0, 'YXZ')

  for (let s = 0; s < subCount; s++) {
    const midD = startD + (s + 0.5) * SUB_LEN
    if (midD < -300 || midD > course.length + 300) continue
    const f = course.frame(midD)
    const env: EnvType = course.envAt(midD)
    // Never place narrow tunnel walls inside a station platform (opens up Gwangmyeong cavern hall!)
    const inStation = course.stations.some((st) => Math.abs(midD - st.d) < st.halfPlatform + 18)

    const seg = new T.Group()
    seg.position.set(f.x, f.y, f.z)
    euler.set(f.pitch, f.yaw, 0)
    seg.quaternion.setFromEuler(euler)

    // 1) Textured concrete slab trackbed (receives crisp catenary & sun shadows!)
    const slab = new T.Mesh(slabGeo, mats.slab)
    slab.position.set(-TRACK_SEP / 2, -0.22, 0)
    slab.receiveShadow = true
    seg.add(slab)

    // 2) Twin steel rails + realistic double catenary (contact wire + messenger wire + vertical droppers)
    for (const trackX of [0, -TRACK_SEP]) {
      for (const rx of [-0.7175, 0.7175]) {
        const rail = new T.Mesh(railGeo, mats.rail)
        rail.position.set(trackX + rx, 0.06, 0)
        seg.add(rail)
      }
      // Contact wire (5.2m) & Messenger wire (6.1m)
      const contactW = new T.Mesh(wireGeo, mats.wire)
      contactW.position.set(trackX, course.train.wireHeight, 0)
      seg.add(contactW)

      if (env !== 'tunnel') {
        const messengerW = new T.Mesh(wireGeo, mats.wire)
        messengerW.position.set(trackX, course.train.wireHeight + 0.92, 0)
        seg.add(messengerW)
        // Vertical dropper wire connecting messenger to contact wire
        const dropper = new T.Mesh(dropperGeo, mats.wire)
        dropper.position.set(trackX, course.train.wireHeight + 0.46, 0)
        seg.add(dropper)
      }
    }

    // 3) Detailed H-beam catenary portal masts + diagonal cantilevers every 48 m
    if (s % 2 === 0 && env !== 'tunnel') {
      for (const mx of [2.75, -TRACK_SEP - 2.75]) {
        const pole = new T.Mesh(mastPoleGeo, mats.mast)
        pole.position.set(mx, 3.4, 0)
        pole.castShadow = true
        seg.add(pole)
      }
      const arm = new T.Mesh(mastArmGeo, mats.mast)
      arm.position.set(-TRACK_SEP / 2, 6.25, 0)
      arm.castShadow = true
      seg.add(arm)

      // Diagonal registration cantilevers
      const cantR = new T.Mesh(cantileverGeo, mats.mast)
      cantR.position.set(1.9, 5.55, 0)
      cantR.rotation.z = 0.25
      seg.add(cantR)
    }

    // 4) Environment-specific structures
    if (env === 'tunnel' && !inStation) {
      // Curved horseshoe-arch NATM concrete KTX tunnel + emergency walkways + wall cable trays + lights & exit signs
      const arch = new T.Mesh(tunnelArchGeo, mats.tunnelWall)
      seg.add(arch)

      for (const side of [-1, 1]) {
        const wx = side > 0 ? 3.5 : -TRACK_SEP - 3.5
        const walkway = new T.Mesh(walkwayGeo, mats.viaduct)
        walkway.position.set(wx, 0.32, 0)
        seg.add(walkway)

        const tray = new T.Mesh(cableTrayGeo, mats.mast)
        tray.position.set(wx + side * 0.55, 1.65, 0)
        seg.add(tray)

        // Warm rhythmic tunnel ceiling-shoulder lamps every 24m
        const lamp = new T.Mesh(new T.BoxGeometry(0.18, 0.12, 1.8), mats.tunnelLight)
        lamp.position.set(wx - side * 0.35, 4.9, 0)
        seg.add(lamp)
      }

      // Glowing green emergency exit sign every 120m (s === 0)
      if (s === 0) {
        const exitSign = new T.Mesh(new T.BoxGeometry(0.12, 0.34, 0.72), mats.tunnelExitSign)
        exitSign.position.set(3.85, 2.25, 0)
        seg.add(exitSign)
      }
    } else if ((env === 'viaduct' || env === 'bridge') && !inStation) {
      for (const bx of [2.95, -TRACK_SEP - 2.95]) {
        const low = new T.Mesh(barrierLowGeo, mats.barrierLower)
        low.position.set(bx, 0.5, 0)
        low.receiveShadow = true
        seg.add(low)
        const glass = new T.Mesh(barrierTopGeo, mats.barrierGlass)
        glass.position.set(bx, 1.62, 0)
        seg.add(glass)
      }
      if (s % 2 === 0) {
        const pier = new T.Mesh(pierGeo, mats.viaduct)
        pier.position.set(-TRACK_SEP / 2, -9.4, 0)
        seg.add(pier)
      }
      if (env === 'bridge') {
        for (const bx of [2.95, -TRACK_SEP - 2.95]) {
          const col = new T.Mesh(trussColGeo, mats.truss)
          col.position.set(bx, 3.6, 0)
          col.castShadow = true
          seg.add(col)
        }
        const top = new T.Mesh(trussTopGeo, mats.truss)
        top.position.set(-TRACK_SEP / 2, 7.2, 0)
        top.castShadow = true
        seg.add(top)
        const river = new T.Mesh(new T.PlaneGeometry(1100, SUB_LEN + 2.5), mats.water)
        river.rotation.x = -Math.PI / 2
        river.position.set(-TRACK_SEP / 2, -11.5, 0)
        seg.add(river)
      }
    } else if (env === 'open' && !inStation) {
      for (const bx of [3.1, -TRACK_SEP - 3.1]) {
        const low = new T.Mesh(barrierLowGeo, mats.barrierLower)
        low.position.set(bx, 0.48, 0)
        low.receiveShadow = true
        seg.add(low)
        const glass = new T.Mesh(barrierTopGeo, mats.barrierGlass)
        glass.position.set(bx, 1.6, 0)
        seg.add(glass)
      }
    }

    // Continuous smoothly curved 4-lane asphalt Gyeongbu Expressway per 24m subsegment (zero jagged steps!)
    if (env !== 'tunnel' && env !== 'bridge') {
      const roadY = env === 'viaduct' ? -12.92 : -0.47
      const hwy = new T.Mesh(highwaySegGeo, mats.road)
      hwy.rotation.x = -Math.PI / 2
      hwy.position.set(25.2, roadY, 0)
      hwy.receiveShadow = true
      seg.add(hwy)
    }

    // 5) Organic terrain, real photographic trees, and Seoul urban skyline (NEVER spawn land/buildings/trees on river bridges!)
    if (env === 'bridge' && s === 2) {
      // On river bridges (Han River, Anseongcheon): keep river 100% clear of buildings/trees, only distant mountains on far horizon!
      for (const side of [-1, 1] as const) {
        seg.add(buildOrganicMountainStrip(side, -13, f.x, f.z, f.yaw, mats.farMountain, side * 220, true))
      }
    } else if (env !== 'tunnel' && env !== 'bridge' && s === 2) {
      const groundY = env === 'viaduct' ? -13 : -0.55
      const nearSeoul = midD < 14500
      const nearRegionalStation = course.stations.some((st) => st.index > 0 && Math.abs(midD - st.d) < 550)
      const isUrban = nearSeoul || nearRegionalStation
      const isSuburban = !isUrban && (midD < 19500 || course.stations.some((st) => Math.abs(midD - st.d) < 3800))

      const ground = new T.Mesh(
        new T.PlaneGeometry(1100, CHUNK_LEN + 24),
        isUrban ? mats.urbanGround : mats.terrain
      )
      ground.rotation.x = -Math.PI / 2
      ground.position.set(-TRACK_SEP / 2, groundY, 0)
      ground.receiveShadow = true
      seg.add(ground)

      if (isUrban) {
        // Landscaped green grass medians lining both sides of the rail corridor so urban trees stand on grass, not bare concrete!
        for (const gx of [-TRACK_SEP - 11, 10.2, 39.5]) {
          const gStrip = new T.Mesh(new T.PlaneGeometry(8.5, CHUNK_LEN + 18), mats.grassStrip)
          gStrip.rotation.x = -Math.PI / 2
          gStrip.position.set(gx, groundY + 0.04, 0)
          gStrip.receiveShadow = true
          seg.add(gStrip)
        }

        // Dense Seoul/city skyline with 3 distinct Korean building palettes, concrete rooftops + rooftop penthouses (옥탑방)
        for (const side of [-1, 1] as const) {
          for (let b = 0; b < 5; b++) {
            const hSeed = Math.abs(Math.sin((chunkIndex * 7 + b * 19 + side * 3) * 12.34))
            const bh = 22 + hSeed * 56
            const bw = 16 + ((hSeed * 18) % 16)
            const bd = 18 + ((hSeed * 22) % 20)
            const bx = side * (44 + b * 26 + hSeed * 16) - (side < 0 ? TRACK_SEP : 0)
            const bz = ((b % 3) - 1) * 38 + (hSeed - 0.5) * 14
            const pal = bldgPalettes[(chunkIndex + b + (side > 0 ? 1 : 0)) % bldgPalettes.length]
            const tower = new T.Mesh(new T.BoxGeometry(bw, bh, bd), pal)
            tower.position.set(bx, groundY + bh / 2, bz)
            tower.castShadow = true
            tower.receiveShadow = true
            seg.add(tower)
            // Rooftop mechanical penthouse / stair core (옥탑방)
            const pent = new T.Mesh(new T.BoxGeometry(bw * 0.36, 3.2, bd * 0.34), mats.buildingRoof)
            pent.position.set(bx, groundY + bh + 1.6, bz)
            seg.add(pent)
          }
          // Crossed-card urban street & embankment trees rooted in the green grass medians!
          for (let t = 0; t < 4; t++) {
            const tSeed = Math.abs(Math.sin((chunkIndex * 11 + t * 23 + side * 7) * 8.13))
            const tx = side > 0 ? (t % 2 === 0 ? 10.2 : 39.5) + (tSeed - 0.5) * 3.5 : -TRACK_SEP - 11 + (tSeed - 0.5) * 4.5
            const tz = ((t / 4) - 0.5) * CHUNK_LEN + (tSeed - 0.5) * 12
            const th = 7.4 + tSeed * 4.2
            const tw = th * 0.92
            for (const rOff of [0, Math.PI / 2]) {
              const card = new T.Mesh(new T.PlaneGeometry(tw, th), mats.treeFoliage)
              card.position.set(tx, groundY + th * 0.45, tz)
              card.rotation.y = tSeed * Math.PI + rOff
              seg.add(card)
            }
          }
          // Multi-layered Bukhansan/Gwanaksan mountain silhouettes behind the city skyline (mid + far 겹산)
          seg.add(buildOrganicMountainStrip(side, groundY, f.x, f.z, f.yaw, mats.mountain, side * 125, false))
          seg.add(buildOrganicMountainStrip(side, groundY, f.x, f.z, f.yaw, mats.farMountain, side * 105, true))
        }
      } else {
        // Natural Korean countryside + suburban transition (scattered low-rise apartments near towns)
        const cosY = Math.cos(f.yaw)
        const sinY = Math.sin(f.yaw)
        for (const side of [-1, 1] as const) {
          if (isSuburban) {
            const hSeed = Math.abs(Math.sin((chunkIndex * 9 + side * 5) * 11.7))
            const bh = 14 + hSeed * 22
            const bx = side * (56 + hSeed * 45) - (side < 0 ? TRACK_SEP : 0)
            const apt = new T.Mesh(new T.BoxGeometry(18, bh, 22), bldgMats)
            apt.position.set(bx, groundY + bh / 2, (hSeed - 0.5) * 40)
            seg.add(apt)
          }
          // Dense multi-scale forest groves climbing right up the foothills & embankments
          for (let t = 0; t < 16; t++) {
            const tSeed = Math.abs(Math.sin((chunkIndex * 13 + t * 29 + side * 5) * 9.17))
            const tz = ((t / 16) - 0.5) * CHUNK_LEN + (tSeed - 0.5) * 9
            const lat = t < 6 ? 13 + tSeed * 24 : 38 + tSeed * 95
            const tx = side * lat - (side < 0 ? TRACK_SEP : 0)
            const wx = f.x + tx * cosY + tz * sinY
            const wz = f.z - tx * sinY + tz * cosY
            const slopeY = t < 6 ? 0 : ridgeHeight(wx, wz, Math.abs(tx), 1.0) * 0.92
            const th = 7.6 + tSeed * 9.4
            const tw = th * 0.96
            for (const rOff of [0, Math.PI / 2]) {
              const card = new T.Mesh(new T.PlaneGeometry(tw, th), mats.treeFoliage)
              card.position.set(tx, groundY + slopeY + th * 0.42, tz)
              card.rotation.y = tSeed * Math.PI + rOff
              seg.add(card)
            }
          }

          // Authentic Korean countryside vinyl greenhouses (비닐하우스) scattered in valley flats
          if (side === -1 && chunkIndex % 3 === 0) {
            const ghMat = new T.MeshPhysicalMaterial({ color: 0xe2e8f0, roughness: 0.3, transparent: true, opacity: 0.72 })
            for (let gIdx = 0; gIdx < 2; gIdx++) {
              const gh = new T.Mesh(new T.CylinderGeometry(2.6, 2.6, 22, 10, 1, false, 0, Math.PI), ghMat)
              gh.rotation.z = Math.PI / 2
              gh.rotation.y = Math.PI / 2
              gh.position.set(-TRACK_SEP - 24 - gIdx * 7.5, groundY, (gIdx - 0.5) * 18)
              seg.add(gh)
            }
          }
          // 2-Layer Korean Mountain Ranges: Foreground/Midground rugged forested peaks + Far misty peaks (겹산)
          seg.add(buildOrganicMountainStrip(side, groundY, f.x, f.z, f.yaw, mats.mountain, 0, false))
          seg.add(buildOrganicMountainStrip(side, groundY, f.x, f.z, f.yaw, mats.farMountain, 0, true))
        }
      }

      // Trackside km post every ~1 km + concrete highway overpass bridge every ~3.6 km (alzin/japan-rail-sim style!)
      if (chunkIndex % 8 === 0) {
        const post = new T.Mesh(new T.BoxGeometry(0.32, 0.95, 0.08), mats.kmPost)
        post.position.set(2.55, 0.55, 0)
        seg.add(post)
      }
      if (env === 'open' && chunkIndex > 1 && chunkIndex % 15 === 0) {
        const overpass = new T.Mesh(new T.BoxGeometry(46, 1.35, 11), mats.viaduct)
        overpass.position.set(-TRACK_SEP / 2, 8.6, 0)
        overpass.castShadow = true
        seg.add(overpass)
        for (const ox of [-14, 10]) {
          const opPier = new T.Mesh(new T.BoxGeometry(1.6, 9.2, 1.6), mats.viaduct)
          opPier.position.set(ox, 4.0, 0)
          seg.add(opPier)
        }
      }
    }

    group.add(seg)
  }

  return group
}
