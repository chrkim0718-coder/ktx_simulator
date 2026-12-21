import * as T from 'three'
import type { KtxTrainSpec } from './fleet.ts'

export interface KtxCabRig {
  group: T.Group
  powerHandle: T.Object3D
  brakeHandle: T.Object3D
  wipers: T.Object3D[]
}

/** Fine-grained matte charcoal KTX-Sancheon console texture */
function createCabPanelTexture(): T.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 256
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#1d222a'
  ctx.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 6000; i++) {
    const x = (i * 73 + Math.floor(i / 17) * 11) % 256
    const y = (i * 151 + Math.floor(i / 13) * 19) % 256
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.08)'
    ctx.fillRect(x, y, 2, 2)
  }
  const tex = new T.CanvasTexture(c)
  tex.wrapS = T.RepeatWrapping
  tex.wrapT = T.RepeatWrapping
  tex.repeat.set(3, 2)
  tex.colorSpace = T.SRGBColorSpace
  return tex
}

/** Panel 1 (Left-Center): Authentic KTX-Sancheon Digital Gauges & Traction/Pressure Bar Graph Screen */
function createLeftTractionScreenTexture(): T.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 384
  c.height = 256
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#090e16'
  ctx.fillRect(0, 0, 384, 256)
  ctx.strokeStyle = '#334155'
  ctx.lineWidth = 3
  ctx.strokeRect(4, 4, 376, 248)

  // Left column: 3 stacked semicircular digital pressure/voltage gauges (matches photo!)
  const labels = ['8.6', '5.0', '0.0']
  for (let i = 0; i < 3; i++) {
    const cy = 58 + i * 62
    ctx.beginPath()
    ctx.arc(62, cy + 12, 34, Math.PI, 0)
    ctx.strokeStyle = '#94a3b8'
    ctx.lineWidth = 4
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(62, cy + 12, 34, Math.PI, Math.PI + (0.65 - i * 0.18) * Math.PI)
    ctx.strokeStyle = i === 0 ? '#38bdf8' : i === 1 ? '#22c55e' : '#eab308'
    ctx.lineWidth = 5
    ctx.stroke()
    ctx.fillStyle = '#f8fafc'
    ctx.font = 'bold 14px monospace'
    ctx.textAlign = 'center'
    ctx.fillText(labels[i], 62, cy + 10)
  }

  // Center vertical red/blue voltage column (26.3 kV)
  ctx.fillStyle = '#e2e8f0'
  ctx.font = 'bold 12px monospace'
  ctx.fillText('26.3', 136, 36)
  ctx.fillStyle = '#1e293b'
  ctx.fillRect(126, 46, 20, 148)
  ctx.fillStyle = '#ef4444'
  ctx.fillRect(128, 72, 16, 120)

  // Right horizontal traction/brake effort bar graphs (blue/yellow/green)
  const barCols = ['#38bdf8', '#38bdf8', '#facc15', '#facc15', '#22c55e']
  for (let b = 0; b < 5; b++) {
    const by = 46 + b * 28
    ctx.fillStyle = '#1e293b'
    ctx.fillRect(164, by, 198, 12)
    ctx.fillStyle = barCols[b]
    ctx.fillRect(164, by, 120 + ((b * 23) % 68), 12)
  }

  // Bottom status grid
  ctx.strokeStyle = '#334155'
  ctx.lineWidth = 1.5
  for (let gx = 16; gx < 368; gx += 28) {
    ctx.strokeRect(gx, 206, 26, 34)
  }

  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  return tex
}

/** Panel 2 (Dead Center): Twin Portrait DMI Softkey Button Frame (F1..F8 right + 0..9 bottom, exact KTX-Sancheon DMI!) */
function createDmiBezelTexture(): T.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 320
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#141820'
  ctx.fillRect(0, 0, 256, 320)
  ctx.strokeStyle = '#334155'
  ctx.lineWidth = 3
  ctx.strokeRect(3, 3, 250, 314)

  // Right vertical softkeys (F1..F8)
  for (let i = 0; i < 9; i++) {
    const y = 18 + i * 26
    ctx.fillStyle = '#1e2430'
    ctx.fillRect(216, y, 28, 20)
    ctx.strokeStyle = '#64748b'
    ctx.lineWidth = 1.5
    ctx.strokeRect(216, y, 28, 20)
    ctx.fillStyle = '#cbd5e1'
    ctx.font = 'bold 10px monospace'
    ctx.textAlign = 'center'
    ctx.fillText(`F${i + 1}`, 230, y + 14)
  }

  // Bottom 2 rows of numeric/function keypad buttons
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', 'C', 'E']
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 6; col++) {
      const x = 16 + col * 32
      const y = 260 + row * 26
      ctx.fillStyle = '#1e2430'
      ctx.fillRect(x, y, 26, 20)
      ctx.strokeStyle = '#64748b'
      ctx.strokeRect(x, y, 26, 20)
      ctx.fillStyle = '#e2e8f0'
      ctx.font = 'bold 11px monospace'
      ctx.textAlign = 'center'
      ctx.fillText(keys[row * 6 + col], x + 13, y + 14)
    }
  }

  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  return tex
}

/** Panel 3 (Right-Center): Authentic KTX-Sancheon Switch, Breaker & DOOR CLOSE Panel (matches photo!) */
function createRightSwitchPanelTexture(): T.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 256
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#141820'
  ctx.fillRect(0, 0, 256, 256)
  ctx.strokeStyle = '#2d3748'
  ctx.lineWidth = 3
  ctx.strokeRect(4, 4, 248, 248)

  // Red circular MCB/Emergency button + white plaque "MCB"
  ctx.beginPath()
  ctx.arc(82, 46, 18, 0, Math.PI * 2)
  ctx.fillStyle = '#dc2626'
  ctx.fill()
  ctx.lineWidth = 3
  ctx.strokeStyle = '#e2e8f0'
  ctx.stroke()
  ctx.fillStyle = '#e2e8f0'
  ctx.fillRect(58, 72, 48, 16)
  ctx.fillStyle = '#0f172a'
  ctx.font = 'bold 11px monospace'
  ctx.textAlign = 'center'
  ctx.fillText('MCB', 82, 84)

  // Secondary dark round dial on upper-right + white plaque "고속"
  ctx.beginPath()
  ctx.arc(182, 52, 26, 0, Math.PI * 2)
  ctx.fillStyle = '#0b0f17'
  ctx.fill()
  ctx.strokeStyle = '#475569'
  ctx.stroke()
  ctx.fillStyle = '#e2e8f0'
  ctx.fillRect(156, 86, 52, 16)
  ctx.fillStyle = '#0f172a'
  ctx.fillText('PANTO', 182, 98)

  // 2 rows of toggle switches with metallic guards
  for (let r = 0; r < 2; r++) {
    for (let col = 0; col < 6; col++) {
      const x = 24 + col * 36
      const y = 118 + r * 38
      ctx.fillStyle = '#262f3d'
      ctx.fillRect(x, y, 22, 26)
      ctx.strokeStyle = '#64748b'
      ctx.lineWidth = 1.5
      ctx.strokeRect(x, y, 22, 26)
      ctx.fillStyle = r === 0 && col % 2 === 0 ? '#22c55e' : '#94a3b8'
      ctx.fillRect(x + 7, y + 6, 8, 14)
    }
  }

  // Bottom yellow-ringed DOOR OPEN / DOOR CLOSE push buttons (matches photo bottom-right!)
  for (const [bx, txt] of [
    [76, 'DOOR OPEN'],
    [176, 'DOOR CLOSE'],
  ] as [number, string][]) {
    ctx.beginPath()
    ctx.arc(bx, 214, 17, 0, Math.PI * 2)
    ctx.fillStyle = '#ca8a04'
    ctx.fill()
    ctx.lineWidth = 3
    ctx.strokeStyle = '#fef08a'
    ctx.stroke()
    ctx.fillStyle = '#e2e8f0'
    ctx.fillRect(bx - 36, 236, 72, 14)
    ctx.fillStyle = '#0f172a'
    ctx.font = 'bold 9px monospace'
    ctx.fillText(txt, bx, 246)
  }

  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  return tex
}

/** Raised Sloped Brushed-Silver Center Console Pod Texture (white traction/brake notch scales + timetable sheet!) */
function createCenterPodTexture(): T.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 384
  const ctx = c.getContext('2d')!

  // Brushed anodized aluminum gradient
  const grad = ctx.createLinearGradient(0, 0, 0, 384)
  grad.addColorStop(0, '#a8b1bc')
  grad.addColorStop(0.5, '#c4ccd6')
  grad.addColorStop(1, '#9aa4b0')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 512, 384)

  // Left & Right white notch-scale decals (exact match to KTX-Sancheon center pod photo!)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(24, 34, 24, 150)
  ctx.fillRect(464, 34, 24, 150)
  ctx.fillStyle = '#0f172a'
  ctx.font = 'bold 13px monospace'
  ctx.textAlign = 'center'
  const leftTicks = ['P5', 'P3', 'P1', 'N', 'B1', 'B5', 'EB']
  leftTicks.forEach((t, i) => {
    ctx.fillText(t, 36, 52 + i * 21)
    ctx.fillText(t, 476, 52 + i * 21)
  })

  // Crisp white printed KTX 운전시각표 sheet resting in center of sloped pod
  ctx.fillStyle = '#f8fafc'
  ctx.fillRect(146, 28, 220, 178)
  ctx.strokeStyle = '#94a3b8'
  ctx.lineWidth = 2
  ctx.strokeRect(146, 28, 220, 178)
  ctx.fillStyle = '#0052a4'
  ctx.fillRect(146, 28, 220, 26)
  ctx.fillStyle = '#ffffff'
  ctx.font = 'bold 13px sans-serif'
  ctx.fillText('KTX-산천 운전시각표 (104)', 256, 46)
  ctx.fillStyle = '#334155'
  ctx.font = '12px monospace'
  const rows = [
    '서울      00:00   80 km/h',
    '광명      14:00  230 km/h',
    '천안아산  35:00  300 km/h',
    '오송      45:00  300 km/h',
  ]
  rows.forEach((r, idx) => {
    ctx.fillText(r, 256, 78 + idx * 28)
  })

  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  return tex
}

/**
 * 1:1 Authentic KTX-Sancheon (110000 Series) Driver Cockpit matching real KORAIL cockpit photos:
 * - Light-grey molded curved FRP interior pillars & ceiling arch with thin crisp black windshield gasket
 * - Full-width 4-module dark instrument wall:
 *   (1) Left digital gauges & traction bar screen
 *   (2) Dead-center TWIN portrait DMI units with softkey F1..F9 & numeric keypad bezels
 *   (3) Right-center black MCB / PANTO / toggle switch & yellow-ring DOOR CLOSE panel
 *   (4) Far-right TCMS diagnostic monitor
 * - Raised sloped brushed-silver center console pod with traction/brake notch scales & printed 운전시각표
 * - Twin overhead ceiling reading spotlights + horizontal roller sunshade + center-mounted wiper
 */
export function buildKtxCabInterior(
  spec: KtxTrainSpec,
  leftTex: T.CanvasTexture,
  centerTex: T.CanvasTexture,
  rightTex: T.CanvasTexture
): KtxCabRig {
  const g = new T.Group()
  const L = spec.powerCarLength
  const W = spec.width
  const F = spec.floorHeight
  const frontZ = -L / 2
  const bayZ = frontZ + 3.62

  const panelTex = createCabPanelTexture()
  const consoleMat = new T.MeshStandardMaterial({
    map: panelTex,
    bumpMap: panelTex,
    bumpScale: 0.006,
    color: 0xd0d7e0,
    roughness: 0.78,
    metalness: 0.16,
  })
  const bayMat = new T.MeshStandardMaterial({ color: 0x0d1118, roughness: 0.76, metalness: 0.22 })
  const frpLightGreyMat = new T.MeshStandardMaterial({ color: 0xd6dce3, roughness: 0.46, metalness: 0.08 })
  const gasketMat = new T.MeshStandardMaterial({ color: 0x11151b, roughness: 0.88, metalness: 0.06 })
  const chromeMat = new T.MeshStandardMaterial({ color: 0xdbe4ee, roughness: 0.16, metalness: 0.9 })
  const blackGripMat = new T.MeshStandardMaterial({ color: 0x11151c, roughness: 0.45, metalness: 0.35 })

  // 1) Wide Dark Curved KTX-Sancheon Driver Desk + Pedestal
  const deskW = W * 0.92
  const mainDesk = new T.Mesh(new T.BoxGeometry(deskW, 0.08, 0.80), consoleMat)
  mainDesk.position.set(0, F + 0.84, bayZ + 0.48)
  mainDesk.rotation.x = 0.05
  mainDesk.receiveShadow = true
  g.add(mainDesk)

  const pedestal = new T.Mesh(new T.BoxGeometry(deskW, 0.78, 0.98), consoleMat)
  pedestal.position.set(0, F + 0.44, bayZ + 0.32)
  g.add(pedestal)

  // 2) Iconic Raised Sloped Brushed-Silver Center Console Pod (exact foreground centerpiece from both photos!)
  const podTex = createCenterPodTexture()
  const podTopMat = new T.MeshStandardMaterial({ map: podTex, roughness: 0.36, metalness: 0.42 })
  const podSideMat = new T.MeshStandardMaterial({ color: 0x252c36, roughness: 0.65, metalness: 0.3 })
  const centerPod = new T.Mesh(
    new T.BoxGeometry(0.76, 0.15, 0.56),
    [podSideMat, podSideMat, podTopMat, podSideMat, podSideMat, podSideMat]
  )
  centerPod.position.set(0, F + 0.94, bayZ + 0.50)
  centerPod.rotation.x = 0.22
  centerPod.receiveShadow = true
  g.add(centerPod)

  // 3) Full-Width Sleek KTX-Sancheon Glare-Shield Hood (smooth low-profile beveled lip with light-grey upper edge!)
  const hood = new T.Mesh(new T.BoxGeometry(2.18, 0.055, 0.46), consoleMat)
  hood.position.set(0, F + 1.44, bayZ - 0.02)
  hood.rotation.x = 0.04
  g.add(hood)
  const hoodTrim = new T.Mesh(new T.BoxGeometry(2.18, 0.014, 0.06), frpLightGreyMat)
  hoodTrim.position.set(0, F + 1.472, bayZ - 0.18)
  g.add(hoodTrim)

  // Recessed full-width matte-black instrument wall
  const mainWall = new T.Mesh(new T.BoxGeometry(2.16, 0.56, 0.06), bayMat)
  mainWall.position.set(0, F + 1.16, bayZ - 0.12)
  mainWall.rotation.x = -0.15
  g.add(mainWall)

  // 4) Authentic 4-Module KTX-Sancheon Instrument Wall (Left → Center Twin DMI → Right Switches → Far-Right TCMS)
  // --- MODULE 1 (Left-Center): Wide Digital Gauges & Traction/Voltage Bar Monitor ---
  const leftTractionMat = new T.MeshBasicMaterial({ map: createLeftTractionScreenTexture() })
  const leftScreen = new T.Mesh(new T.PlaneGeometry(0.46, 0.31), leftTractionMat)
  leftScreen.position.set(-0.62, F + 1.19, bayZ - 0.075)
  leftScreen.rotation.x = -0.15
  g.add(leftScreen)

  // Red circular illuminated indicator button below left screen (exact match to photo!)
  const redBtnRing = new T.Mesh(new T.CylinderGeometry(0.024, 0.024, 0.014, 16), chromeMat)
  redBtnRing.rotation.x = Math.PI / 2 - 0.15
  redBtnRing.position.set(-0.46, F + 0.98, bayZ - 0.03)
  g.add(redBtnRing)
  const redBtn = new T.Mesh(new T.CircleGeometry(0.018, 16), new T.MeshBasicMaterial({ color: 0xdc2626 }))
  redBtn.position.set(-0.46, F + 0.98, bayZ - 0.021)
  redBtn.rotation.x = -0.15
  g.add(redBtn)

  // --- MODULE 2 (DEAD CENTER): Twin Side-by-Side Portrait DMI Units with Softkey Bezels! ---
  const dmiBezelMat = new T.MeshBasicMaterial({ map: createDmiBezelTexture() })
  for (const [dx, tex] of [
    [-0.16, leftTex],
    [0.14, centerTex],
  ] as [number, T.CanvasTexture][]) {
    const frame = new T.Mesh(new T.PlaneGeometry(0.29, 0.36), dmiBezelMat)
    frame.position.set(dx, F + 1.18, bayZ - 0.078)
    frame.rotation.x = -0.15
    g.add(frame)
    const lcd = new T.Mesh(new T.PlaneGeometry(0.22, 0.25), new T.MeshBasicMaterial({ map: tex }))
    lcd.position.set(dx - 0.018, F + 1.215, bayZ - 0.072)
    lcd.rotation.x = -0.15
    g.add(lcd)
  }

  // Twin glowing green status buttons directly beneath the twin DMI units (matches photo!)
  for (const gx of [-0.05, 0.04]) {
    const gBtn = new T.Mesh(new T.BoxGeometry(0.038, 0.036, 0.016), new T.MeshBasicMaterial({ color: 0x16a34a }))
    gBtn.position.set(gx, F + 0.96, bayZ - 0.03)
    g.add(gBtn)
  }

  // --- MODULE 3 (Right-Center): Black MCB / PANTO / Toggle Switch & Yellow DOOR CLOSE Panel ---
  const switchPanel = new T.Mesh(
    new T.PlaneGeometry(0.36, 0.36),
    new T.MeshBasicMaterial({ map: createRightSwitchPanelTexture() })
  )
  switchPanel.position.set(0.50, F + 1.18, bayZ - 0.075)
  switchPanel.rotation.x = -0.15
  g.add(switchPanel)

  // --- MODULE 4 (Far Right): Wide KTX-Sancheon TCMS Diagnostic Monitor ---
  const rightTcms = new T.Mesh(new T.PlaneGeometry(0.36, 0.28), new T.MeshBasicMaterial({ map: rightTex }))
  rightTcms.position.set(0.88, F + 1.18, bayZ - 0.02)
  rightTcms.rotation.set(-0.14, -0.32, 0)
  g.add(rightTcms)

  // Subtle realistic cool-white instrument glow
  const cowlLight = new T.PointLight(0xdbeafe, 0.34, 2.0, 2.0)
  cowlLight.position.set(0, F + 1.36, bayZ + 0.22)
  g.add(cowlLight)

  // 5) Left & Right Ergonomic KTX-Sancheon Levers flanking the raised brushed-silver center pod
  const powerHandle = new T.Group()
  powerHandle.position.set(-0.46, F + 0.90, bayZ + 0.50)
  const pShaft = new T.Mesh(new T.CylinderGeometry(0.014, 0.018, 0.18, 12), chromeMat)
  pShaft.position.y = 0.09
  powerHandle.add(pShaft)
  const pGrip = new T.Mesh(new T.CylinderGeometry(0.022, 0.020, 0.13, 14), blackGripMat)
  pGrip.rotation.z = Math.PI / 2
  pGrip.position.set(-0.03, 0.18, 0)
  powerHandle.add(pGrip)
  g.add(powerHandle)

  const brakeHandle = new T.Group()
  brakeHandle.position.set(0.46, F + 0.90, bayZ + 0.50)
  const bShaft = new T.Mesh(new T.CylinderGeometry(0.015, 0.019, 0.17, 12), chromeMat)
  bShaft.position.y = 0.085
  brakeHandle.add(bShaft)
  const bCap = new T.Mesh(new T.SphereGeometry(0.028, 12, 10), blackGripMat)
  bCap.position.y = 0.18
  brakeHandle.add(bCap)
  g.add(brakeHandle)

  // 6) Signature Light-Grey Molded Curved FRP KTX-Sancheon Cockpit Shell & Thin Black Windshield Gasket!
  for (const side of [-1, 1]) {
    // Wide smooth light-grey molded FRP front A-pillar fairing (exact match to photo!)
    const frpPillar = new T.Mesh(new T.BoxGeometry(0.32, 1.56, 0.18), frpLightGreyMat)
    frpPillar.position.set(side * 0.96, F + 1.88, bayZ + 0.14)
    frpPillar.rotation.set(0.54, 0, side * -0.28)
    g.add(frpPillar)

    // Thin crisp black rubber window gasket along the inner windshield edge
    const gasket = new T.Mesh(new T.BoxGeometry(0.032, 1.54, 0.05), gasketMat)
    gasket.position.set(side * 0.80, F + 1.88, bayZ + 0.11)
    gasket.rotation.set(0.54, 0, side * -0.28)
    g.add(gasket)

    // Light-grey molded interior upper side-wall paneling above side windows
    const sideUpper = new T.Mesh(new T.BoxGeometry(0.16, 0.36, 1.38), frpLightGreyMat)
    sideUpper.position.set(side * (W / 2 - 0.14), F + 2.22, bayZ + 0.56)
    g.add(sideUpper)
  }

  // Light-grey curved upper cockpit ceiling arch + horizontal roller sunshade + twin overhead spotlights!
  const ceilingArch = new T.Mesh(new T.BoxGeometry(2.54, 0.22, 0.72), frpLightGreyMat)
  ceilingArch.position.set(0, F + 2.34, bayZ + 0.62)
  g.add(ceilingArch)

  const rollerShade = new T.Mesh(
    new T.BoxGeometry(1.42, 0.13, 0.012),
    new T.MeshStandardMaterial({ color: 0xcbd2da, roughness: 0.85, side: T.DoubleSide })
  )
  rollerShade.position.set(0, F + 2.18, bayZ + 0.30)
  rollerShade.rotation.x = 0.50
  g.add(rollerShade)

  // Overhead twin reading spotlight pod (light-grey housing with warm LED lenses)
  for (const sx of [-0.14, 0.14]) {
    const lampCan = new T.Mesh(new T.CylinderGeometry(0.048, 0.048, 0.10, 14), frpLightGreyMat)
    lampCan.position.set(sx, F + 2.22, bayZ + 0.54)
    lampCan.rotation.set(0.32, 0, sx * -1.1)
    g.add(lampCan)
  }

  // 7) Authentic Right-Swept KTX-Sancheon Windshield Wiper (matches both photos!)
  const wipers: T.Object3D[] = []
  const wPivot = new T.Group()
  wPivot.position.set(0.24, F + 1.46, bayZ - 0.24)
  const wArm1 = new T.Mesh(new T.BoxGeometry(0.015, 0.68, 0.015), blackGripMat)
  wArm1.position.set(0, 0.34, 0)
  wPivot.add(wArm1)
  const wArm2 = new T.Mesh(new T.BoxGeometry(0.010, 0.62, 0.010), blackGripMat)
  wArm2.position.set(0.038, 0.31, 0)
  wPivot.add(wArm2)
  const wBlade = new T.Mesh(new T.BoxGeometry(0.014, 0.50, 0.020), gasketMat)
  wBlade.position.set(0.02, 0.52, -0.01)
  wPivot.add(wBlade)
  wPivot.rotation.z = -0.64
  g.add(wPivot)
  wipers.push(wPivot)

  return { group: g, powerHandle, brakeHandle, wipers }
}
