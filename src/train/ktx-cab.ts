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

/** Far-Left Panel (112051 plaque + analog pressure gauge + 2x3 illuminated yellow/white/green/blue buttons, exact KORAIL VR match!) */
function createFarLeftPanelTexture(): T.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 384
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#181e27'
  ctx.fillRect(0, 0, 256, 384)
  ctx.strokeStyle = '#334155'
  ctx.lineWidth = 3
  ctx.strokeRect(4, 4, 248, 376)

  // Metallic "112051" trainset number plaque at top
  ctx.fillStyle = '#cbd5e1'
  ctx.fillRect(58, 14, 140, 26)
  ctx.fillStyle = '#0f172a'
  ctx.font = 'bold 20px monospace'
  ctx.textAlign = 'center'
  ctx.fillText('112051', 128, 34)

  // Large white-dial analog main brake pressure gauge
  const cx = 128
  const cy = 114
  ctx.beginPath()
  ctx.arc(cx, cy, 52, 0, Math.PI * 2)
  ctx.fillStyle = '#e8edf3'
  ctx.fill()
  ctx.lineWidth = 6
  ctx.strokeStyle = '#334155'
  ctx.stroke()
  for (let i = 0; i <= 12; i++) {
    const a = Math.PI * 0.75 + (i / 12) * Math.PI * 1.5
    ctx.beginPath()
    ctx.moveTo(cx + Math.cos(a) * 36, cy + Math.sin(a) * 36)
    ctx.lineTo(cx + Math.cos(a) * 46, cy + Math.sin(a) * 46)
    ctx.strokeStyle = '#0f172a'
    ctx.lineWidth = 2.5
    ctx.stroke()
  }
  ctx.strokeStyle = '#1e293b'
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.moveTo(cx, cy)
  ctx.lineTo(cx + 30, cy - 22)
  ctx.stroke()

  // 2x3 Illuminated round push buttons (yellow, white, green, blue) with white label strips
  const btnColors = ['#facc15', '#e2e8f0', '#e2e8f0', '#facc15', '#22c55e', '#38bdf8']
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 2; col++) {
      const bx = 74 + col * 108
      const by = 212 + row * 56
      ctx.beginPath()
      ctx.arc(bx, by, 18, 0, Math.PI * 2)
      ctx.fillStyle = btnColors[row * 2 + col]
      ctx.fill()
      ctx.lineWidth = 3
      ctx.strokeStyle = '#475569'
      ctx.stroke()
      ctx.fillStyle = '#e2e8f0'
      ctx.fillRect(bx - 32, by + 22, 64, 12)
    }
  }

  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  return tex
}

/** Far-Right Panel (rotary knob + 3 toggle switches + green & yellow push buttons, exact KORAIL VR match!) */
function createFarRightPanelTexture(): T.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 192
  c.height = 384
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#181e27'
  ctx.fillRect(0, 0, 192, 384)
  ctx.strokeStyle = '#334155'
  ctx.lineWidth = 3
  ctx.strokeRect(4, 4, 184, 376)

  // Top rotary selector knob
  ctx.beginPath()
  ctx.arc(96, 62, 28, 0, Math.PI * 2)
  ctx.fillStyle = '#0f172a'
  ctx.fill()
  ctx.strokeStyle = '#64748b'
  ctx.stroke()
  ctx.fillStyle = '#cbd5e1'
  ctx.fillRect(92, 38, 8, 28)

  // 3 metallic toggle switches
  for (let i = 0; i < 3; i++) {
    const x = 32 + i * 48
    ctx.fillStyle = '#262f3d'
    ctx.fillRect(x, 184, 32, 54)
    ctx.strokeStyle = '#94a3b8'
    ctx.strokeRect(x, 184, 32, 54)
    ctx.fillStyle = '#e2e8f0'
    ctx.fillRect(x + 10, 198, 12, 26)
  }

  // Bottom large green & yellow illuminated push buttons
  for (const [bx, col] of [
    [56, '#16a34a'],
    [136, '#eab308'],
  ] as [number, string][]) {
    ctx.beginPath()
    ctx.arc(bx, 304, 24, 0, Math.PI * 2)
    ctx.fillStyle = col
    ctx.fill()
    ctx.lineWidth = 4
    ctx.strokeStyle = '#e2e8f0'
    ctx.stroke()
    ctx.fillStyle = '#e2e8f0'
    ctx.fillRect(bx - 28, 336, 56, 14)
  }

  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  return tex
}

/**
 * 1:1 Authentic KTX-Sancheon (110000 Series) Driver Cockpit matching real KORAIL VR cockpit photo:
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

  // 2) Iconic Raised Sloped Brushed-Silver Center Console Pod (exact foreground centerpiece from KORAIL VR shot!)
  const podTex = createCenterPodTexture()
  const podTopMat = new T.MeshStandardMaterial({ map: podTex, roughness: 0.34, metalness: 0.44 })
  const podSideMat = new T.MeshStandardMaterial({ color: 0x252c36, roughness: 0.65, metalness: 0.3 })
  const centerPod = new T.Mesh(
    new T.BoxGeometry(0.76, 0.17, 0.56),
    [podSideMat, podSideMat, podTopMat, podSideMat, podSideMat, podSideMat]
  )
  centerPod.position.set(0, F + 0.96, bayZ + 0.48)
  centerPod.rotation.x = 0.24
  centerPod.receiveShadow = true
  g.add(centerPod)

  // 3) Full-Width Sleek KTX-Sancheon Glare-Shield Hood spanning all 5 modules
  const hood = new T.Mesh(new T.BoxGeometry(2.56, 0.055, 0.48), consoleMat)
  hood.position.set(0, F + 1.44, bayZ - 0.02)
  hood.rotation.x = 0.04
  g.add(hood)
  const hoodTrim = new T.Mesh(new T.BoxGeometry(2.56, 0.014, 0.06), frpLightGreyMat)
  hoodTrim.position.set(0, F + 1.472, bayZ - 0.18)
  g.add(hoodTrim)

  // Recessed full-width matte-black instrument wall
  const mainWall = new T.Mesh(new T.BoxGeometry(2.54, 0.58, 0.06), bayMat)
  mainWall.position.set(0, F + 1.16, bayZ - 0.12)
  mainWall.rotation.x = -0.15
  g.add(mainWall)

  // 4) Authentic 5-Module KTX-Sancheon Instrument Wall (exact KORAIL VR layout left-to-right!)
  // --- MODULE 0 (Far-Left): "112051" Plaque + Large Analog Pressure Gauge + 2x3 Illuminated Buttons ---
  const farLeftPanel = new T.Mesh(
    new T.PlaneGeometry(0.32, 0.46),
    new T.MeshBasicMaterial({ map: createFarLeftPanelTexture() })
  )
  farLeftPanel.position.set(-1.02, F + 1.15, bayZ + 0.02)
  farLeftPanel.rotation.set(-0.14, 0.34, 0)
  g.add(farLeftPanel)

  // --- MODULE 1 (Left-Center): Wide Digital Gauges & Traction/Voltage Bar Monitor + Yellow Safety Sticker ---
  const leftTractionMat = new T.MeshBasicMaterial({ map: createLeftTractionScreenTexture() })
  const leftScreen = new T.Mesh(new T.PlaneGeometry(0.42, 0.29), leftTractionMat)
  leftScreen.position.set(-0.56, F + 1.21, bayZ - 0.075)
  leftScreen.rotation.x = -0.15
  g.add(leftScreen)
  const yellowStickerL = new T.Mesh(new T.PlaneGeometry(0.22, 0.055), new T.MeshBasicMaterial({ color: 0xfacc15 }))
  yellowStickerL.position.set(-0.62, F + 1.01, bayZ - 0.045)
  yellowStickerL.rotation.x = -0.15
  g.add(yellowStickerL)

  // Red circular illuminated indicator button below left screen (exact match to photo!)
  const redBtnRing = new T.Mesh(new T.CylinderGeometry(0.022, 0.022, 0.014, 16), chromeMat)
  redBtnRing.rotation.x = Math.PI / 2 - 0.15
  redBtnRing.position.set(-0.44, F + 1.00, bayZ - 0.035)
  g.add(redBtnRing)
  const redBtn = new T.Mesh(new T.CircleGeometry(0.016, 16), new T.MeshBasicMaterial({ color: 0xdc2626 }))
  redBtn.position.set(-0.44, F + 1.00, bayZ - 0.026)
  redBtn.rotation.x = -0.15
  g.add(redBtn)

  // --- MODULE 2 (DEAD CENTER): Twin Side-by-Side Portrait DMI Units with Softkey Bezels! ---
  const dmiBezelMat = new T.MeshBasicMaterial({ map: createDmiBezelTexture() })
  for (const [dx, tex] of [
    [-0.15, leftTex],
    [0.13, centerTex],
  ] as [number, T.CanvasTexture][]) {
    const frame = new T.Mesh(new T.PlaneGeometry(0.27, 0.35), dmiBezelMat)
    frame.position.set(dx, F + 1.19, bayZ - 0.078)
    frame.rotation.x = -0.15
    g.add(frame)
    const lcd = new T.Mesh(new T.PlaneGeometry(0.20, 0.24), new T.MeshBasicMaterial({ map: tex }))
    lcd.position.set(dx - 0.016, F + 1.225, bayZ - 0.072)
    lcd.rotation.x = -0.15
    g.add(lcd)
  }

  // Twin glowing green status buttons directly beneath the twin DMI units
  for (const gx of [-0.05, 0.04]) {
    const gBtn = new T.Mesh(new T.BoxGeometry(0.036, 0.034, 0.016), new T.MeshBasicMaterial({ color: 0x16a34a }))
    gBtn.position.set(gx, F + 0.98, bayZ - 0.03)
    g.add(gBtn)
  }

  // --- MODULE 3 (Right-Center): Black MCB / PANTO / Toggle Switch & Yellow DOOR CLOSE Panel ---
  const switchPanel = new T.Mesh(
    new T.PlaneGeometry(0.32, 0.36),
    new T.MeshBasicMaterial({ map: createRightSwitchPanelTexture() })
  )
  switchPanel.position.set(0.44, F + 1.19, bayZ - 0.075)
  switchPanel.rotation.x = -0.15
  g.add(switchPanel)

  // --- MODULE 4 (Right-Mid): Wide KTX-Sancheon TCMS Monitor + Red Emergency Button + Sticker ---
  const rightTcms = new T.Mesh(new T.PlaneGeometry(0.38, 0.26), new T.MeshBasicMaterial({ map: rightTex }))
  rightTcms.position.set(0.82, F + 1.22, bayZ - 0.055)
  rightTcms.rotation.set(-0.15, -0.16, 0)
  g.add(rightTcms)
  const ebRedBtn = new T.Mesh(new T.CylinderGeometry(0.026, 0.022, 0.024, 16), new T.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.3 }))
  ebRedBtn.rotation.x = Math.PI / 2 - 0.15
  ebRedBtn.position.set(0.68, F + 1.02, bayZ - 0.02)
  g.add(ebRedBtn)
  const yellowStickerR = new T.Mesh(new T.PlaneGeometry(0.22, 0.055), new T.MeshBasicMaterial({ color: 0xe2e8f0 }))
  yellowStickerR.position.set(0.86, F + 1.01, bayZ - 0.02)
  yellowStickerR.rotation.set(-0.15, -0.16, 0)
  g.add(yellowStickerR)

  // --- MODULE 5 (Far-Right): Vertical Rotary + 3 Toggles + Green/Yellow Push Button Panel ---
  const farRightPanel = new T.Mesh(
    new T.PlaneGeometry(0.24, 0.44),
    new T.MeshBasicMaterial({ map: createFarRightPanelTexture() })
  )
  farRightPanel.position.set(1.12, F + 1.15, bayZ + 0.06)
  farRightPanel.rotation.set(-0.14, -0.36, 0)
  g.add(farRightPanel)

  // Subtle realistic cool-white instrument glow
  const cowlLight = new T.PointLight(0xdbeafe, 0.34, 2.0, 2.0)
  cowlLight.position.set(0, F + 1.36, bayZ + 0.22)
  g.add(cowlLight)

  // 5) Left & Right Ergonomic KTX-Sancheon Ball-Top Levers flanking the raised brushed-silver center pod
  const blueBootMat = new T.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.45 })
  const powerHandle = new T.Group()
  powerHandle.position.set(-0.46, F + 0.90, bayZ + 0.50)
  const pBoot = new T.Mesh(new T.CylinderGeometry(0.024, 0.036, 0.03, 12), blueBootMat)
  pBoot.position.y = 0.015
  powerHandle.add(pBoot)
  const pShaft = new T.Mesh(new T.CylinderGeometry(0.012, 0.015, 0.17, 12), blackGripMat)
  pShaft.position.y = 0.095
  powerHandle.add(pShaft)
  const pGrip = new T.Mesh(new T.SphereGeometry(0.028, 14, 12), blackGripMat)
  pGrip.position.y = 0.185
  powerHandle.add(pGrip)
  g.add(powerHandle)

  const brakeHandle = new T.Group()
  brakeHandle.position.set(0.46, F + 0.90, bayZ + 0.50)
  const bBoot = new T.Mesh(new T.CylinderGeometry(0.024, 0.036, 0.03, 12), blueBootMat)
  bBoot.position.y = 0.015
  brakeHandle.add(bBoot)
  const bShaft = new T.Mesh(new T.CylinderGeometry(0.012, 0.015, 0.17, 12), blackGripMat)
  bShaft.position.y = 0.095
  brakeHandle.add(bShaft)
  const bCap = new T.Mesh(new T.SphereGeometry(0.028, 14, 12), blackGripMat)
  bCap.position.y = 0.185
  brakeHandle.add(bCap)
  g.add(brakeHandle)

  // Right-side desk auxiliary joystick + red mushroom Emergency Stop + yellow warning sticker + radio handset
  const rJoy = new T.Mesh(new T.CylinderGeometry(0.018, 0.024, 0.13, 12), blackGripMat)
  rJoy.position.set(0.68, F + 0.94, bayZ + 0.42)
  g.add(rJoy)
  const rEbMushroom = new T.Mesh(new T.CylinderGeometry(0.036, 0.028, 0.045, 16), new T.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.3 }))
  rEbMushroom.position.set(0.86, F + 0.90, bayZ + 0.54)
  g.add(rEbMushroom)
  const rWarnPlaque = new T.Mesh(new T.BoxGeometry(0.20, 0.01, 0.08), new T.MeshBasicMaterial({ color: 0xfacc15 }))
  rWarnPlaque.position.set(0.86, F + 0.89, bayZ + 0.64)
  rWarnPlaque.rotation.x = 0.06
  g.add(rWarnPlaque)
  // Black train radio handset (열차무선전화) on right wing
  const handset = new T.Mesh(new T.BoxGeometry(0.07, 0.24, 0.07), blackGripMat)
  handset.position.set(1.12, F + 0.96, bayZ + 0.56)
  handset.rotation.set(0.25, -0.35, 0.15)
  g.add(handset)

  // Left-side mounted white-screen auxiliary monitor + sloped lower-left push-button panel (exact VR left-side view!)
  const auxLeftFrame = new T.Mesh(new T.BoxGeometry(0.32, 0.24, 0.03), blackGripMat)
  auxLeftFrame.position.set(-1.14, F + 1.24, bayZ + 0.34)
  auxLeftFrame.rotation.y = 0.85
  g.add(auxLeftFrame)
  const auxLeftLcd = new T.Mesh(new T.PlaneGeometry(0.27, 0.19), new T.MeshBasicMaterial({ color: 0xeff6ff }))
  auxLeftLcd.position.set(-1.125, F + 1.24, bayZ + 0.352)
  auxLeftLcd.rotation.y = 0.85
  g.add(auxLeftLcd)

  const lowerLeftPanel = new T.Mesh(
    new T.PlaneGeometry(0.42, 0.34),
    new T.MeshBasicMaterial({ map: createFarLeftPanelTexture() })
  )
  lowerLeftPanel.position.set(-1.04, F + 0.68, bayZ + 0.62)
  lowerLeftPanel.rotation.set(-0.45, 0.62, 0)
  g.add(lowerLeftPanel)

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

    // Light-grey molded interior upper & lower FRP side walls framing the cockpit side windows
    const sideUpper = new T.Mesh(new T.BoxGeometry(0.16, 0.36, 1.65), frpLightGreyMat)
    sideUpper.position.set(side * (W / 2 - 0.14), F + 2.22, bayZ + 0.68)
    g.add(sideUpper)
    const sideLower = new T.Mesh(new T.BoxGeometry(0.16, 0.82, 1.65), frpLightGreyMat)
    sideLower.position.set(side * (W / 2 - 0.14), F + 1.02, bayZ + 0.72)
    g.add(sideLower)
  }

  // Light-grey curved upper cockpit ceiling arch + Motorola overhead speaker + horizontal roller sunshade + twin warm LED spotlights!
  const ceilingArch = new T.Mesh(new T.BoxGeometry(2.54, 0.22, 0.92), frpLightGreyMat)
  ceilingArch.position.set(0, F + 2.34, bayZ + 0.72)
  g.add(ceilingArch)

  // Black overhead speaker grille on ceiling-left (matches KORAIL VR ceiling shot!)
  const ceilingSpeaker = new T.Mesh(new T.BoxGeometry(0.24, 0.03, 0.24), blackGripMat)
  ceilingSpeaker.position.set(-0.42, F + 2.22, bayZ + 0.66)
  g.add(ceilingSpeaker)

  const rollerShade = new T.Mesh(
    new T.BoxGeometry(1.42, 0.13, 0.012),
    new T.MeshStandardMaterial({ color: 0xcbd2da, roughness: 0.85, side: T.DoubleSide })
  )
  rollerShade.position.set(0, F + 2.18, bayZ + 0.30)
  rollerShade.rotation.x = 0.50
  g.add(rollerShade)

  // Overhead twin reading spotlight pod with warm glowing lenses (matches KORAIL VR ceiling shot!)
  for (const sx of [-0.14, 0.14]) {
    const lampCan = new T.Mesh(new T.CylinderGeometry(0.048, 0.048, 0.10, 14), frpLightGreyMat)
    lampCan.position.set(sx + 0.28, F + 2.22, bayZ + 0.62)
    lampCan.rotation.set(0.32, 0, sx * -1.1)
    g.add(lampCan)
    const bulb = new T.Mesh(new T.CircleGeometry(0.036, 12), new T.MeshBasicMaterial({ color: 0xfffbeb }))
    bulb.rotation.x = Math.PI / 2 + 0.32
    bulb.position.set(sx + 0.28, F + 2.17, bayZ + 0.60)
    g.add(bulb)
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
