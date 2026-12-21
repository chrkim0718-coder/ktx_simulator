import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { Course, CourseStation } from '../course.ts'

const PASSENGER_MODELS = [
  '/models/passengers/character-female-a.glb',
  '/models/passengers/character-male-a.glb',
  '/models/passengers/character-female-b.glb',
  '/models/passengers/character-male-b.glb',
  '/models/passengers/character-female-c.glb',
  '/models/passengers/character-male-c.glb',
  '/models/passengers/character-female-d.glb',
  '/models/passengers/character-male-d.glb',
]
const gltfLoader = new GLTFLoader()

function createStationSignTexture(nameKo: string, nameEn: string, code: string): T.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 160
  const ctx = canvas.getContext('2d')!

  ctx.fillStyle = '#0a254d'
  ctx.fillRect(0, 0, 512, 160)
  ctx.fillStyle = '#0052a4'
  ctx.fillRect(0, 112, 512, 48)
  ctx.fillStyle = '#38bdf8'
  ctx.fillRect(0, 108, 512, 5)

  ctx.fillStyle = '#ffffff'
  ctx.font = 'bold 54px -apple-system, BlinkMacSystemFont, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(nameKo, 256, 56)

  ctx.fillStyle = '#e0f2fe'
  ctx.font = '600 24px -apple-system, BlinkMacSystemFont, sans-serif'
  ctx.fillText(`${nameEn}  ·  ${code}`, 256, 136)

  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  return tex
}

function createLedBoardTexture(nameKo: string): T.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 128
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#070d17'
  ctx.fillRect(0, 0, 512, 128)
  ctx.strokeStyle = '#38bdf8'
  ctx.lineWidth = 4
  ctx.strokeRect(4, 4, 504, 120)
  ctx.fillStyle = '#38bdf8'
  ctx.font = 'bold 26px monospace'
  ctx.fillText(`KTX-산천  ${nameKo}역  승강장`, 22, 44)
  ctx.fillStyle = '#4ade80'
  ctx.font = 'bold 28px monospace'
  ctx.fillText('경부고속선  정시 운행 중', 22, 94)
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  return tex
}

function createCarNumberTexture(num: number): T.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 160
  c.height = 96
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#0052a4'
  ctx.fillRect(0, 0, 160, 96)
  ctx.fillStyle = '#ffffff'
  ctx.font = 'bold 42px sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(`${num}호차`, 80, 50)
  ctx.fillStyle = '#bae6fd'
  ctx.font = 'bold 20px monospace'
  ctx.fillText(`CAR ${num}`, 80, 82)
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  return tex
}

function createOldSeoulBrickTexture(): T.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 256
  const ctx = c.getContext('2d')!
  // Historic red brick masonry
  ctx.fillStyle = '#8b3a2e'
  ctx.fillRect(0, 0, 512, 256)
  ctx.fillStyle = '#732c22'
  for (let y = 0; y < 256; y += 8) {
    const off = (y / 8) % 2 === 0 ? 0 : 12
    for (let x = off; x < 512; x += 24) {
      ctx.fillRect(x, y, 21, 6)
    }
  }
  // White granite horizontal stone bands & pilasters
  ctx.fillStyle = '#d6cfc2'
  ctx.fillRect(0, 0, 512, 18)
  ctx.fillRect(0, 122, 512, 14)
  ctx.fillRect(0, 236, 512, 20)
  for (let x = 0; x < 512; x += 64) {
    ctx.fillStyle = '#cdc5b6'
    ctx.fillRect(x, 0, 10, 256)
    // Classical arched windows (2 rows)
    for (const wy of [42, 158]) {
      ctx.fillStyle = '#e2dcd0'
      ctx.beginPath()
      ctx.arc(x + 37, wy + 18, 17, Math.PI, 0)
      ctx.lineTo(x + 54, wy + 62)
      ctx.lineTo(x + 20, wy + 62)
      ctx.closePath()
      ctx.fill()
      ctx.fillStyle = '#1e293b'
      ctx.beginPath()
      ctx.arc(x + 37, wy + 19, 13, Math.PI, 0)
      ctx.lineTo(x + 50, wy + 58)
      ctx.lineTo(x + 24, wy + 58)
      ctx.closePath()
      ctx.fill()
      // Warm interior window glow
      ctx.fillStyle = 'rgba(253, 224, 71, 0.22)'
      ctx.fillRect(x + 26, wy + 22, 22, 34)
    }
  }
  const tex = new T.CanvasTexture(c)
  tex.wrapS = T.RepeatWrapping
  tex.wrapT = T.RepeatWrapping
  tex.repeat.set(2, 1)
  tex.colorSpace = T.SRGBColorSpace
  return tex
}

function createGlassCurtainTexture(): T.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 256
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#1d3550'
  ctx.fillRect(0, 0, 256, 256)
  // Glass panes with sky reflection & warm interior floor bands
  for (let y = 0; y < 256; y += 64) {
    ctx.fillStyle = '#2d4f73'
    ctx.fillRect(4, y + 6, 248, 48)
    ctx.fillStyle = 'rgba(254, 243, 199, 0.24)'
    ctx.fillRect(8, y + 24, 240, 24)
    ctx.fillStyle = 'rgba(186, 230, 253, 0.25)'
    ctx.fillRect(8, y + 8, 240, 12)
  }
  // Crisp dark metallic curtain-wall mullions
  ctx.fillStyle = '#0f172a'
  for (let x = 0; x < 256; x += 32) ctx.fillRect(x, 0, 4, 256)
  for (let y = 0; y < 256; y += 64) ctx.fillRect(0, y, 256, 6)
  const tex = new T.CanvasTexture(c)
  tex.wrapS = T.RepeatWrapping
  tex.wrapT = T.RepeatWrapping
  tex.repeat.set(4, 2)
  tex.colorSpace = T.SRGBColorSpace
  return tex
}

function createStorywayStorefrontTexture(): T.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 256
  const ctx = c.getContext('2d')!
  // Stainless steel cladding + warm lit store interior window
  ctx.fillStyle = '#cbd5e1'
  ctx.fillRect(0, 0, 512, 256)
  ctx.fillStyle = '#1e293b'
  ctx.fillRect(16, 18, 480, 212)
  // Warm interior retail background
  ctx.fillStyle = '#fef3c7'
  ctx.fillRect(24, 26, 320, 196)
  // Drink & snack shelves
  const prodCols = ['#ef4444', '#3b82f6', '#22c55e', '#f59e0b', '#a855f7', '#0ea5e9']
  for (let row = 0; row < 4; row++) {
    ctx.fillStyle = '#475569'
    ctx.fillRect(32, 56 + row * 42, 300, 5)
    for (let col = 0; col < 14; col++) {
      ctx.fillStyle = prodCols[(row * 5 + col) % prodCols.length]
      ctx.fillRect(38 + col * 21, 34 + row * 42, 15, 22)
    }
  }
  // Sliding glass entrance door on right
  ctx.fillStyle = '#334155'
  ctx.fillRect(358, 26, 130, 200)
  ctx.fillStyle = 'rgba(186, 230, 253, 0.35)'
  ctx.fillRect(366, 34, 54, 186)
  ctx.fillRect(426, 34, 54, 186)
  ctx.fillStyle = '#0052a4'
  ctx.fillRect(366, 118, 114, 14)
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  return tex
}

function createStorywaySignTexture(): T.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 128
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#0052a4'
  ctx.fillRect(0, 0, 512, 128)
  ctx.fillStyle = '#f97316'
  ctx.fillRect(0, 100, 512, 28)
  ctx.fillStyle = '#ffffff'
  ctx.font = 'bold 54px -apple-system, BlinkMacSystemFont, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('STORYWAY  편의점', 256, 68)
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  return tex
}

function createVendingTexture(): T.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 384
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#e2e8f0'
  ctx.fillRect(0, 0, 256, 384)
  // Backlit drink display window
  ctx.fillStyle = '#0f172a'
  ctx.fillRect(16, 20, 224, 190)
  const cols = ['#ef4444', '#38bdf8', '#22c55e', '#f59e0b', '#a855f7', '#0ea5e9']
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 6; col++) {
      ctx.fillStyle = cols[(row * 3 + col) % cols.length]
      ctx.fillRect(26 + col * 34, 34 + row * 44, 22, 32)
    }
  }
  // Card terminal & pickup chute
  ctx.fillStyle = '#334155'
  ctx.fillRect(184, 226, 48, 42)
  ctx.fillStyle = '#1e293b'
  ctx.fillRect(24, 288, 208, 70)
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  return tex
}

function createInfoTotemTexture(nameKo: string): T.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 512
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#071324'
  ctx.fillRect(0, 0, 256, 512)
  ctx.fillStyle = '#0052a4'
  ctx.fillRect(0, 0, 256, 74)
  ctx.fillStyle = '#ffffff'
  ctx.font = 'bold 30px sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(`KTX ${nameKo}역`, 128, 46)

  ctx.strokeStyle = '#38bdf8'
  ctx.lineWidth = 6
  ctx.beginPath()
  ctx.moveTo(64, 120)
  ctx.lineTo(64, 430)
  ctx.stroke()

  const stops = ['서울 Seoul', '광명 Gwangmyeong', '천안아산', '오송 Osong', '대전 Daejeon', '부산 Busan']
  stops.forEach((s, i) => {
    const y = 126 + i * 60
    ctx.fillStyle = s.startsWith(nameKo) ? '#facc15' : '#38bdf8'
    ctx.beginPath()
    ctx.arc(64, y, 10, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = s.startsWith(nameKo) ? '#facc15' : '#e2e8f0'
    ctx.font = 'bold 20px sans-serif'
    ctx.textAlign = 'left'
    ctx.fillText(s, 88, y + 7)
  })
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  return tex
}

function createWaitingSignTexture(): T.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 96
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#0a254d'
  ctx.fillRect(0, 0, 512, 96)
  ctx.fillStyle = '#ffffff'
  ctx.font = 'bold 38px sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('고객대기실  WAITING ROOM', 256, 60)
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  return tex
}

function createRoofNameplateTexture(titleKo: string, titleEn: string): T.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 768
  c.height = 160
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#071c3a'
  ctx.fillRect(0, 0, 768, 160)
  ctx.fillStyle = '#38bdf8'
  ctx.fillRect(0, 0, 768, 10)
  ctx.fillRect(0, 150, 768, 10)
  ctx.fillStyle = '#ffffff'
  ctx.font = 'bold 64px -apple-system, BlinkMacSystemFont, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(titleKo, 384, 78)
  ctx.fillStyle = '#7dd3fc'
  ctx.font = 'bold 28px monospace'
  ctx.fillText(titleEn, 384, 128)
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  return tex
}

/** Curved arched steel-and-glass KTX station roof ribs */
function addCurvedVaultCanopy(
  group: T.Group,
  spanW: number,
  len: number,
  baseY: number,
  archRise: number,
  steelMat: T.Material,
  glassMat: T.Material,
  centerX: number
) {
  const archShape = new T.Shape()
  const hw = spanW / 2
  archShape.moveTo(-hw, 0)
  archShape.quadraticCurveTo(0, archRise, hw, 0)
  archShape.lineTo(hw, 0.28)
  archShape.quadraticCurveTo(0, archRise + 0.28, -hw, 0.28)
  archShape.closePath()

  const glassGeo = new T.ExtrudeGeometry(archShape, { depth: len * 0.94, bevelEnabled: false, curveSegments: 16 })
  glassGeo.translate(centerX, baseY, -len * 0.47)
  const canopy = new T.Mesh(glassGeo, glassMat)
  group.add(canopy)

  // Structural steel arch ribs every 22m
  const ribGeo = new T.ExtrudeGeometry(archShape, { depth: 0.42, bevelEnabled: false, curveSegments: 16 })
  for (let z = -len * 0.45; z <= len * 0.45; z += 22) {
    const rib = new T.Mesh(ribGeo, steelMat)
    rib.position.set(centerX, baseY - 0.12, z)
    rib.castShadow = true
    group.add(rib)
  }
}

export function buildKtxStation(course: Course, st: CourseStation): T.Group {
  const group = new T.Group()
  const f = course.frame(st.d)
  group.position.set(f.x, f.y, f.z)
  group.rotation.order = 'YXZ'
  group.rotation.set(f.pitch, f.yaw, 0)

  const len = st.stop.platformLength
  const platformW = 8.0
  const platformH = 1.15
  const sideOffset = 1.68 + platformW / 2
  const centerX = -2.4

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

  const tileTex = loadTex('/materials/granite_tile_03_Diffuse.webp', 3, 45, true)
  const tileNor = loadTex('/materials/granite_tile_03_nor_gl.webp', 3, 45, false)
  const tileRough = loadTex('/materials/granite_tile_03_Rough.webp', 3, 45, false)
  const concTex = loadTex('/materials/concrete_slab_wall_02_Diffuse.webp', 4, 2, true)

  const concreteMat = new T.MeshStandardMaterial({ map: concTex, color: 0xb8c2ce, roughness: 0.8 })
  const surfaceMat = new T.MeshStandardMaterial({ map: tileTex, normalMap: tileNor, roughnessMap: tileRough, roughness: 0.62, metalness: 0.05 })
  const safetyMat = new T.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 })
  const steelMat = new T.MeshStandardMaterial({ color: 0xd8e0ea, metalness: 0.72, roughness: 0.26 })
  const darkSteelMat = new T.MeshStandardMaterial({ color: 0x334155, metalness: 0.65, roughness: 0.35 })
  const benchMat = new T.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.45 })
  const glassCanopyMat = new T.MeshPhysicalMaterial({
    color: st.stop.style === 'underground' ? 0x334155 : 0xdcf2ff,
    roughness: 0.14,
    metalness: 0.12,
    transparent: st.stop.style !== 'underground',
    opacity: st.stop.style !== 'underground' ? 0.56 : 1.0,
    clearcoat: 0.9,
  })
  const glassCurtainTex = createGlassCurtainTexture()
  const glassCurtainMat = new T.MeshPhysicalMaterial({
    map: glassCurtainTex,
    roughness: 0.16,
    metalness: 0.45,
    transparent: true,
    opacity: 0.88,
    clearcoat: 0.9,
  })
  const warmRoomMat = new T.MeshBasicMaterial({ color: 0xfff3d6 })

  // 1) Granite Platforms + Yellow Safety Lines + Benches + Waiting Booths (고객대기실) + Escalators
  for (const s of [-1, 1]) {
    const px = s === 1 ? sideOffset : -4.8 - sideOffset
    const base = new T.Mesh(new T.BoxGeometry(platformW, platformH, len), concreteMat)
    base.position.set(px, platformH / 2, 0)
    group.add(base)

    const top = new T.Mesh(new T.BoxGeometry(platformW + 0.08, 0.08, len), surfaceMat)
    top.position.set(px, platformH + 0.02, 0)
    top.receiveShadow = true
    group.add(top)

    const edgeX = s === 1 ? 1.68 + 0.48 : -4.8 - 1.68 - 0.48
    const yellow = new T.Mesh(new T.BoxGeometry(0.28, 0.03, len - 2), safetyMat)
    yellow.position.set(edgeX, platformH + 0.06, 0)
    group.add(yellow)

    // Platform waiting benches
    for (let z = -len * 0.38; z <= len * 0.38; z += 42) {
      const bench = new T.Mesh(new T.BoxGeometry(0.65, 0.46, 3.2), benchMat)
      bench.position.set(px + s * 1.1, platformH + 0.25, z)
      group.add(bench)
    }

    // Authentic Korean KTX Glass Platform Waiting Booths (고객대기실) with interior benches & illuminated header
    const waitSignMat = new T.MeshBasicMaterial({ map: createWaitingSignTexture() })
    for (const wz of [-len * 0.22, len * 0.22]) {
      const booth = new T.Group()
      booth.position.set(px + s * 1.2, platformH, wz)
      const frame = new T.Mesh(new T.BoxGeometry(3.2, 2.8, 11.5), glassCurtainMat)
      frame.position.y = 1.4
      booth.add(frame)
      const roofCap = new T.Mesh(new T.BoxGeometry(3.4, 0.24, 11.8), darkSteelMat)
      roofCap.position.y = 2.88
      booth.add(roofCap)
      const glow = new T.Mesh(new T.BoxGeometry(2.4, 0.08, 10.2), warmRoomMat)
      glow.position.y = 2.72
      booth.add(glow)
      // Interior benches inside waiting room
      for (const ibz of [-3.2, 3.2]) {
        const ib = new T.Mesh(new T.BoxGeometry(0.6, 0.45, 3.6), benchMat)
        ib.position.set(s * 0.6, 0.24, ibz)
        booth.add(ib)
      }
      // Illuminated "고객대기실 WAITING ROOM" sign facing tracks
      const wSign = new T.Mesh(new T.PlaneGeometry(4.4, 0.65), waitSignMat)
      wSign.position.set(-s * 1.72, 2.88, 0)
      wSign.rotation.y = s > 0 ? -Math.PI / 2 : Math.PI / 2
      booth.add(wSign)
      group.add(booth)
    }

    // Escalator / Stairway Enclosure with visible stepped stairs & black moving handrails
    const escGroup = new T.Group()
    escGroup.position.set(px + s * 1.1, platformH, 0)
    const esc = new T.Mesh(new T.BoxGeometry(3.4, 4.4, 16), glassCurtainMat)
    esc.position.y = 2.2
    escGroup.add(esc)
    const escRoof = new T.Mesh(new T.BoxGeometry(3.7, 0.26, 16.4), steelMat)
    escRoof.position.y = 4.48
    escGroup.add(escRoof)
    for (let stp = 0; stp < 10; stp++) {
      const step = new T.Mesh(new T.BoxGeometry(1.5, 0.22, 0.7), steelMat)
      step.position.set(0, 0.25 + stp * 0.36, -4.5 + stp * 0.9)
      escGroup.add(step)
    }
    group.add(escGroup)

    // Right-hand main platform rich Korean KTX props: Storyway kiosk, vending machines, info totems, recycling bins
    if (s === 1) {
      // 1) STORYWAY KTX Platform Convenience Kiosk with full lit storefront window
      const story = new T.Group()
      story.position.set(px + 1.3, platformH, -len * 0.08)
      const cladMat = new T.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.42, metalness: 0.45 })
      const storefrontMat = new T.MeshBasicMaterial({ map: createStorywayStorefrontTexture() })
      const sBody = new T.Mesh(
        new T.BoxGeometry(2.8, 2.7, 7.2),
        [cladMat, storefrontMat, cladMat, cladMat, cladMat, cladMat]
      )
      sBody.position.y = 1.35
      story.add(sBody)
      const sSign = new T.Mesh(new T.BoxGeometry(2.96, 0.72, 7.36), new T.MeshBasicMaterial({ map: createStorywaySignTexture() }))
      sSign.position.set(0, 2.86, 0)
      story.add(sSign)
      group.add(story)

      // 2) Illuminated Beverage Vending Machines (2 units)
      const vendMat = new T.MeshBasicMaterial({ map: createVendingTexture() })
      const vendSideMat = new T.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.4, metalness: 0.3 })
      for (const vz of [len * 0.09, len * 0.09 + 1.6]) {
        const vm = new T.Mesh(
          new T.BoxGeometry(0.95, 1.95, 1.25),
          [vendSideMat, vendMat, vendSideMat, vendSideMat, vendSideMat, vendSideMat]
        )
        vm.position.set(px + 1.8, platformH + 0.98, vz)
        group.add(vm)
      }

      // 3) KTX Digital Route Information Totems (2 units)
      const totemMat = new T.MeshBasicMaterial({ map: createInfoTotemTexture(st.stop.name) })
      for (const tz of [-len * 0.14, len * 0.14]) {
        const totem = new T.Mesh(
          new T.BoxGeometry(0.28, 2.35, 1.05),
          [darkSteelMat, totemMat, darkSteelMat, darkSteelMat, darkSteelMat, darkSteelMat]
        )
        totem.position.set(px - 1.1, platformH + 1.18, tz)
        group.add(totem)
      }

      // 4) Color-coded Stainless Recycling Bins (분리수거함)
      const binColors = [0x3b82f6, 0x22c55e, 0xf59e0b]
      for (const bz of [-len * 0.3, len * 0.3]) {
        for (let b = 0; b < 3; b++) {
          const bin = new T.Mesh(new T.BoxGeometry(0.48, 0.88, 0.45), steelMat)
          bin.position.set(px + 1.9, platformH + 0.44, bz + b * 0.52)
          group.add(bin)
          const lid = new T.Mesh(new T.BoxGeometry(0.5, 0.1, 0.47), new T.MeshStandardMaterial({ color: binColors[b], roughness: 0.4 }))
          lid.position.set(px + 1.9, platformH + 0.92, bz + b * 0.52)
          group.add(lid)
        }
      }
    }
  }

  // 2) Station-Specific Iconic Architecture!
  const roofH = st.stop.style === 'underground' ? 9.5 : 10.4
  const spanW = 26.0

  if (st.stop.code === 'SEL') {
    // --- SEOUL STATION (서울역): Grand Curved Steel Arch Canopy + Elevated Glass Concourse + Historic Red-Brick Old Seoul Station ---
    addCurvedVaultCanopy(group, spanW, len, roofH, 4.6, steelMat, glassCanopyMat, centerX)

    // Modern Elevated Glass Concourse Terminal Bridge spanning overhead across all platforms
    const concourse = new T.Mesh(new T.BoxGeometry(38, 7.2, 34), glassCurtainMat)
    concourse.position.set(centerX + 4, roofH + 1.8, -18)
    group.add(concourse)
    const concRoof = new T.Mesh(new T.BoxGeometry(40, 0.8, 36), steelMat)
    concRoof.position.set(centerX + 4, roofH + 5.6, -18)
    group.add(concRoof)

    // Iconic Old Seoul Station (구 서울역사 - 문화역서울284: detailed red-brick masonry + arched windows + copper dome!)
    const oldStation = new T.Group()
    oldStation.position.set(sideOffset + 22, 0, -28)
    const brickTex = createOldSeoulBrickTexture()
    const brickMat = new T.MeshStandardMaterial({ map: brickTex, roughness: 0.82 })
    const stoneMat = new T.MeshStandardMaterial({ color: 0xd6cfc2, roughness: 0.78 })
    const copperMat = new T.MeshStandardMaterial({ color: 0x3b7a6c, roughness: 0.42, metalness: 0.5 })

    const mainHall = new T.Mesh(new T.BoxGeometry(22, 16, 46), brickMat)
    mainHall.position.y = 8
    oldStation.add(mainHall)
    const cornice = new T.Mesh(new T.BoxGeometry(23, 1.4, 47), stoneMat)
    cornice.position.y = 15.8
    oldStation.add(cornice)
    const dome = new T.Mesh(new T.SphereGeometry(8.5, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), copperMat)
    dome.position.y = 16.2
    oldStation.add(dome)
    const lantern = new T.Mesh(new T.CylinderGeometry(1.4, 2.2, 4.2, 10), copperMat)
    lantern.position.y = 25.4
    oldStation.add(lantern)
    group.add(oldStation)
  } else if (st.stop.code === 'GMY') {
    // --- GWANGMYEONG STATION (광명역): Colossal Vaulted Underground/Semi-Underground Cavern Hall with Skylights ---
    const wallMat = new T.MeshStandardMaterial({ map: concTex, color: 0x64748b, roughness: 0.88 })
    for (const wx of [centerX - 16, centerX + 16]) {
      const cavernWall = new T.Mesh(new T.BoxGeometry(1.2, 16, len), wallMat)
      cavernWall.position.set(wx, 8, 0)
      group.add(cavernWall)
    }
    addCurvedVaultCanopy(group, 33, len, 11.5, 5.5, steelMat, glassCanopyMat, centerX)
    // Upper concourse gallery decks along both sides
    for (const gx of [centerX - 13, centerX + 13]) {
      const deck = new T.Mesh(new T.BoxGeometry(4.5, 0.7, len * 0.85), concreteMat)
      deck.position.set(gx, 7.6, 0)
      group.add(deck)
    }
  } else if (st.stop.code === 'CAA') {
    // --- CHEONAN-ASAN STATION (천안아산역): Elevated Winged Wave Glass Canopy + Glass Terminal Building ---
    addCurvedVaultCanopy(group, spanW + 2, len, roofH, 3.8, steelMat, glassCanopyMat, centerX)
    const terminal = new T.Mesh(new T.BoxGeometry(18, 14, 68), glassCurtainMat)
    terminal.position.set(sideOffset + 13, 3, 0)
    group.add(terminal)
    const termRoof = new T.Mesh(new T.BoxGeometry(20, 0.9, 72), steelMat)
    termRoof.position.set(sideOffset + 13, 10.4, 0)
    group.add(termRoof)
  } else {
    // --- OSONG STATION (오송역): Grand HSR Junction Twin Vault Canopy + Elevated Concourse Bridge ---
    addCurvedVaultCanopy(group, spanW + 4, len, roofH, 4.8, steelMat, glassCanopyMat, centerX)
    const bridge = new T.Mesh(new T.BoxGeometry(36, 5.8, 28), glassCurtainMat)
    bridge.position.set(centerX, roofH + 1.2, 0)
    group.add(bridge)
    const bridgeRoof = new T.Mesh(new T.BoxGeometry(38, 0.7, 30), steelMat)
    bridgeRoof.position.set(centerX, roofH + 4.4, 0)
    group.add(bridgeRoof)
  }

  // Support steel columns along both platforms + overhead LED strips
  const ledBarMat = new T.MeshBasicMaterial({ color: 0xfff8eb })
  for (const lx of [sideOffset - 0.5, -4.8 - sideOffset + 0.5]) {
    const strip = new T.Mesh(new T.BoxGeometry(0.32, 0.08, len * 0.88), ledBarMat)
    strip.position.set(lx, roofH - 0.35, 0)
    group.add(strip)
  }
  for (let z = -len * 0.44; z <= len * 0.44; z += 22) {
    for (const cx of [sideOffset + 1.6, -4.8 - sideOffset - 1.6]) {
      const col = new T.Mesh(new T.CylinderGeometry(0.24, 0.30, roofH - platformH, 12), steelMat)
      col.position.set(cx, platformH + (roofH - platformH) / 2, z)
      col.castShadow = true
      group.add(col)
    }
  }

  // 3) Grand Illuminated Station Nameplate spanning above track entry + Platform Signs + Car Boarding Signs (1~10호차)
  const roofPlateTex = createRoofNameplateTexture(`${st.stop.name}역`, `${st.stop.en.toUpperCase()} KTX STATION`)
  const roofPlateMat = new T.MeshBasicMaterial({ map: roofPlateTex })
  for (const rz of [-len * 0.42, len * 0.42]) {
    const plate = new T.Mesh(new T.BoxGeometry(11.5, 2.1, 0.35), roofPlateMat)
    plate.position.set(centerX, roofH - 0.4, rz)
    group.add(plate)
  }

  const signTex = createStationSignTexture(st.stop.name, st.stop.en, st.stop.code)
  const signMat = new T.MeshBasicMaterial({ map: signTex })
  const ledTex = createLedBoardTexture(st.stop.name)
  const ledMat = new T.MeshBasicMaterial({ map: ledTex })

  for (const sz of [-len * 0.3, 0, len * 0.3]) {
    const board = new T.Mesh(new T.BoxGeometry(0.14, 1.15, 3.8), signMat)
    board.position.set(sideOffset - 0.6, platformH + 3.4, sz)
    group.add(board)
  }
  for (const sz of [-len * 0.15, len * 0.15]) {
    const ledBoard = new T.Mesh(new T.BoxGeometry(2.6, 0.72, 0.16), ledMat)
    ledBoard.position.set(sideOffset - 1.2, platformH + 3.5, sz)
    group.add(ledBoard)
  }

  // Hanging KTX Car Boarding Number Signs (1호차..10호차 every ~20m along platform)
  for (let carNum = 1; carNum <= 10; carNum++) {
    const cz = -course.halfTrain + (carNum - 0.5) * 20.1
    const cTex = createCarNumberTexture(carNum)
    const cBoard = new T.Mesh(new T.BoxGeometry(1.1, 0.66, 0.1), new T.MeshBasicMaterial({ map: cTex }))
    cBoard.position.set(2.85, platformH + 3.3, cz)
    group.add(cBoard)
  }

  // "10 정지" KTX-Sancheon Stop Target Sign on Steel Pole
  const stopCanvas = document.createElement('canvas')
  stopCanvas.width = 128
  stopCanvas.height = 128
  const sctx = stopCanvas.getContext('2d')!
  sctx.fillStyle = '#ffffff'
  sctx.fillRect(0, 0, 128, 128)
  sctx.strokeStyle = '#dc2626'
  sctx.lineWidth = 12
  sctx.strokeRect(6, 6, 116, 116)
  sctx.fillStyle = '#dc2626'
  sctx.font = 'bold 42px sans-serif'
  sctx.textAlign = 'center'
  sctx.fillText('10', 64, 58)
  sctx.fillStyle = '#0f172a'
  sctx.font = 'bold 30px sans-serif'
  sctx.fillText('정지', 64, 102)
  const stopTex = new T.CanvasTexture(stopCanvas)
  stopTex.colorSpace = T.SRGBColorSpace
  const stopPole = new T.Mesh(new T.CylinderGeometry(0.04, 0.04, 1.6, 8), steelMat)
  stopPole.position.set(2.35, platformH + 0.8, -course.halfTrain)
  group.add(stopPole)
  const stopBoard = new T.Mesh(new T.BoxGeometry(0.42, 0.42, 0.04), new T.MeshBasicMaterial({ map: stopTex }))
  stopBoard.position.set(2.35, platformH + 1.55, -course.halfTrain)
  group.add(stopBoard)

  // Populate platform with real 3D .glb waiting KTX passengers (reused from seoul-line2)
  for (let p = 0; p < 10; p++) {
    const url = PASSENGER_MODELS[(p + st.index * 3) % PASSENGER_MODELS.length]
    const pz = -len * 0.34 + p * (len * 0.072)
    const px = sideOffset - 1.6 + (p % 3) * 0.95
    gltfLoader.load(
      url,
      (gltf) => {
        const person = gltf.scene
        person.scale.setScalar(1.95)
        person.position.set(px, platformH + 0.06, pz)
        person.rotation.y = -Math.PI / 2 + ((p % 5) - 2) * 0.25
        group.add(person)
      },
      undefined,
      () => {}
    )
  }

  return group
}
