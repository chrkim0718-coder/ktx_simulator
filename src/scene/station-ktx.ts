import * as T from 'three'
import type { Course, CourseStation } from '../course.ts'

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
  ctx.fillStyle = '#090f1a'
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

export function buildKtxStation(course: Course, st: CourseStation): T.Group {
  const group = new T.Group()
  const f = course.frame(st.d)
  group.position.set(f.x, f.y, f.z)
  group.rotation.order = 'YXZ'
  group.rotation.set(f.pitch, f.yaw, 0)

  const len = st.stop.platformLength
  const platformW = 7.6
  const platformH = 1.15
  const sideOffset = 1.68 + platformW / 2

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
  const concreteMat = new T.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.8 })
  const surfaceMat = new T.MeshStandardMaterial({ map: tileTex, normalMap: tileNor, roughnessMap: tileRough, roughness: 0.65, metalness: 0.05 })
  const safetyMat = new T.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 })
  const steelMat = new T.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.65, roughness: 0.3 })
  const benchMat = new T.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.5 })
  const glassCanopyMat = new T.MeshPhysicalMaterial({
    color: st.stop.style === 'underground' ? 0x334155 : 0xe0f2fe,
    roughness: 0.18,
    metalness: 0.1,
    transparent: st.stop.style !== 'underground',
    opacity: st.stop.style !== 'underground' ? 0.58 : 1.0,
    clearcoat: 0.8,
  })

  // Platforms on both sides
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

    // Waiting benches along platform
    for (let z = -len * 0.36; z <= len * 0.36; z += 36) {
      const bench = new T.Mesh(new T.BoxGeometry(0.65, 0.46, 3.2), benchMat)
      bench.position.set(px + s * 0.8, platformH + 0.25, z)
      group.add(bench)
    }
  }

  // Bright arched steel-and-glass KTX station canopy
  const spanW = 24.5
  const roofH = st.stop.style === 'underground' ? 8.8 : 10.6
  const canopy = new T.Mesh(new T.BoxGeometry(spanW, 0.28, len * 0.94), glassCanopyMat)
  canopy.position.set(-2.4, roofH, 0)
  group.add(canopy)

  // Overhead platform LED light bars
  const ledBarMat = new T.MeshBasicMaterial({ color: 0xf8fbff })
  for (const lx of [sideOffset - 0.5, -4.8 - sideOffset + 0.5]) {
    const strip = new T.Mesh(new T.BoxGeometry(0.35, 0.1, len * 0.88), ledBarMat)
    strip.position.set(lx, roofH - 0.45, 0)
    group.add(strip)
  }

  // Bright white/silver structural steel columns & trusses
  for (let z = -len * 0.44; z <= len * 0.44; z += 24) {
    for (const cx of [sideOffset + 1.4, -4.8 - sideOffset - 1.4]) {
      const col = new T.Mesh(new T.CylinderGeometry(0.24, 0.28, roofH - platformH, 12), steelMat)
      col.position.set(cx, platformH + (roofH - platformH) / 2, z)
      group.add(col)
    }
    const truss = new T.Mesh(new T.BoxGeometry(spanW, 0.38, 0.34), steelMat)
    truss.position.set(-2.4, roofH - 0.28, z)
    group.add(truss)
  }

  // Crisp Korail station signboards & digital LED departure boards
  const signTex = createStationSignTexture(st.stop.name, st.stop.en, st.stop.code)
  const signMat = new T.MeshBasicMaterial({ map: signTex })
  const ledTex = createLedBoardTexture(st.stop.name)
  const ledMat = new T.MeshBasicMaterial({ map: ledTex })

  for (const sz of [-len * 0.3, 0, len * 0.3]) {
    const board = new T.Mesh(new T.BoxGeometry(0.14, 1.15, 3.8), signMat)
    board.position.set(sideOffset - 0.6, platformH + 3.4, sz)
    group.add(board)
  }
  for (const sz of [-len * 0.16, len * 0.16]) {
    const ledBoard = new T.Mesh(new T.BoxGeometry(2.6, 0.72, 0.16), ledMat)
    ledBoard.position.set(sideOffset - 1.2, platformH + 3.5, sz)
    group.add(ledBoard)
  }

  // Realistic steel pole + "10량 정지" KTX-Sancheon stop target marker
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

  return group
}
