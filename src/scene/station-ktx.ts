import * as T from 'three'
import type { Course, CourseStation } from '../course.ts'

function createStationSignTexture(nameKo: string, nameEn: string, code: string): T.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 160
  const ctx = canvas.getContext('2d')!

  // Korail KTX station signboard style (white + Korail royal blue band)
  ctx.fillStyle = '#0a254d'
  ctx.fillRect(0, 0, 512, 160)
  ctx.fillStyle = '#0052a4'
  ctx.fillRect(0, 114, 512, 46)
  ctx.fillStyle = '#38bdf8'
  ctx.fillRect(0, 110, 512, 5)

  // Station badge
  ctx.fillStyle = '#ffffff'
  ctx.font = 'bold 54px -apple-system, BlinkMacSystemFont, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(nameKo, 256, 58)

  ctx.fillStyle = '#dbeafe'
  ctx.font = '600 24px -apple-system, BlinkMacSystemFont, sans-serif'
  ctx.fillText(`${nameEn}  ·  ${code}`, 256, 137)

  const tex = new T.CanvasTexture(canvas)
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
  const platformW = 7.2
  const platformH = 1.12
  const sideOffset = 1.65 + platformW / 2 // right-hand side (+X)

  const concreteMat = new T.MeshStandardMaterial({ color: 0x9aa4b2, roughness: 0.85 })
  const surfaceMat = new T.MeshStandardMaterial({ color: 0xcbd4df, roughness: 0.7 })
  const safetyMat = new T.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 })
  const steelMat = new T.MeshStandardMaterial({ color: 0x334155, metalness: 0.65, roughness: 0.35 })
  const glassCanopyMat = new T.MeshStandardMaterial({
    color: st.stop.style === 'underground' ? 0x1e293b : 0xbae6fd,
    roughness: 0.25,
    metalness: 0.3,
    transparent: st.stop.style !== 'underground',
    opacity: st.stop.style !== 'underground' ? 0.55 : 1.0,
  })

  // Main platform deck (both sides for symmetrical HSR look)
  for (const s of [-1, 1]) {
    const px = s === 1 ? sideOffset : -4.8 - sideOffset
    const base = new T.Mesh(new T.BoxGeometry(platformW, platformH, len), concreteMat)
    base.position.set(px, platformH / 2, 0)
    group.add(base)

    const top = new T.Mesh(new T.BoxGeometry(platformW + 0.08, 0.08, len), surfaceMat)
    top.position.set(px, platformH + 0.02, 0)
    group.add(top)

    // Yellow tactile safety line
    const edgeX = s === 1 ? 1.65 + 0.45 : -4.8 - 1.65 - 0.45
    const yellow = new T.Mesh(new T.BoxGeometry(0.24, 0.03, len - 2), safetyMat)
    yellow.position.set(edgeX, platformH + 0.06, 0)
    group.add(yellow)
  }

  // Grand KTX arched steel canopy roof spanning over both tracks & platforms
  const spanW = 24
  const roofH = st.stop.style === 'underground' ? 8.5 : 10.2
  const canopy = new T.Mesh(new T.BoxGeometry(spanW, 0.35, len * 0.92), glassCanopyMat)
  canopy.position.set(-2.4, roofH, 0)
  group.add(canopy)

  // Steel support columns every 24 m
  for (let z = -len * 0.44; z <= len * 0.44; z += 24) {
    for (const cx of [sideOffset + 1.2, -4.8 - sideOffset - 1.2]) {
      const col = new T.Mesh(new T.CylinderGeometry(0.24, 0.28, roofH - platformH, 10), steelMat)
      col.position.set(cx, platformH + (roofH - platformH) / 2, z)
      group.add(col)
    }
    const truss = new T.Mesh(new T.BoxGeometry(spanW, 0.42, 0.36), steelMat)
    truss.position.set(-2.4, roofH - 0.32, z)
    group.add(truss)
  }

  // Station signboards along the right-hand platform
  const signTex = createStationSignTexture(st.stop.name, st.stop.en, st.stop.code)
  const signMat = new T.MeshBasicMaterial({ map: signTex })
  for (const sz of [-len * 0.28, 0, len * 0.28]) {
    const board = new T.Mesh(new T.BoxGeometry(0.14, 1.15, 3.6), signMat)
    board.position.set(sideOffset - 0.6, platformH + 3.2, sz)
    group.add(board)
  }

  // Stop marker ("정지" / 10-car KTX-Sancheon stop board) near front of train (-halfTrain)
  const stopBoard = new T.Mesh(
    new T.BoxGeometry(0.65, 0.65, 0.08),
    new T.MeshBasicMaterial({ color: 0xef4444 })
  )
  stopBoard.position.set(2.3, platformH + 1.4, -course.halfTrain)
  group.add(stopBoard)

  return group
}
