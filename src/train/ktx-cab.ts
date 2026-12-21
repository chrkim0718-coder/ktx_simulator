import * as T from 'three'
import type { KtxTrainSpec } from './fleet.ts'

export interface KtxCabRig {
  group: T.Group
  powerHandle: T.Object3D
  brakeHandle: T.Object3D
  wipers: T.Object3D[]
}

/**
 * Authentic KTX-Sancheon (110000 Series) Driver Cockpit matching real KORAIL/MBC cab photos:
 * - Angular multi-faceted matte-charcoal console (NOT rounded N700S arch)
 * - Left angled auxiliary TCMS/status screen on left wing
 * - Center main black instrument face: 3 stacked round analog pressure gauges, TVM-430 ATC monitor,
 *   central timetable/speedometer screen, illuminated push-button switch array
 * - Wide sloped driver desk with open 2-page illuminated KTX 운전시각표 binder + left traction & right brake levers
 * - Thick trapezoidal KTX-Sancheon front windshield frame + wide side windows
 * - Light-grey curved upper cabin ceiling + horizontal roller sunshade + twin cylindrical overhead reading spotlights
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

  const consoleMat = new T.MeshStandardMaterial({ color: 0x1e232b, roughness: 0.74, metalness: 0.18 })
  const deskMat = new T.MeshStandardMaterial({ color: 0x282e38, roughness: 0.68, metalness: 0.2 })
  const bayMat = new T.MeshStandardMaterial({ color: 0x0d1117, roughness: 0.72, metalness: 0.2 })
  const ceilingMat = new T.MeshStandardMaterial({ color: 0xcad1da, roughness: 0.56, metalness: 0.1 })
  const frameMat = new T.MeshStandardMaterial({ color: 0x2c333e, roughness: 0.52, metalness: 0.35 })
  const chromeMat = new T.MeshStandardMaterial({ color: 0xdbe4ee, roughness: 0.18, metalness: 0.88 })
  const steelPlateMat = new T.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.34, metalness: 0.75 })
  const blackGripMat = new T.MeshStandardMaterial({ color: 0x11151c, roughness: 0.45, metalness: 0.35 })

  // 1) Wide Sloped Matte-Charcoal KTX-Sancheon Driver Desk + Pedestal
  const deskW = W * 0.88
  const mainDesk = new T.Mesh(new T.BoxGeometry(deskW, 0.09, 0.76), deskMat)
  mainDesk.position.set(0, F + 0.85, bayZ + 0.48)
  mainDesk.rotation.x = 0.07
  mainDesk.receiveShadow = true
  g.add(mainDesk)

  const pedestal = new T.Mesh(new T.BoxGeometry(deskW, 0.78, 0.96), consoleMat)
  pedestal.position.set(0, F + 0.44, bayZ + 0.32)
  g.add(pedestal)

  // 2) Angular Multi-Faceted KTX-Sancheon Main Instrument Hood (flat-topped trapezoidal shroud!)
  const mainHoodTop = new T.Mesh(new T.BoxGeometry(1.56, 0.07, 0.52), consoleMat)
  mainHoodTop.position.set(0.06, F + 1.44, bayZ + 0.02)
  mainHoodTop.rotation.x = 0.06
  g.add(mainHoodTop)

  // Angled matte-black instrument face recessed beneath the flat-topped hood
  const mainFace = new T.Mesh(new T.BoxGeometry(1.52, 0.54, 0.06), bayMat)
  mainFace.position.set(0.06, F + 1.16, bayZ - 0.10)
  mainFace.rotation.x = -0.18
  g.add(mainFace)

  // Left & right angled side wings of the KTX-Sancheon wrap-around cockpit console
  const leftWing = new T.Mesh(new T.BoxGeometry(0.68, 0.56, 0.46), consoleMat)
  leftWing.position.set(-0.92, F + 1.15, bayZ + 0.16)
  leftWing.rotation.y = 0.48
  g.add(leftWing)

  const rightWing = new T.Mesh(new T.BoxGeometry(0.64, 0.56, 0.46), consoleMat)
  rightWing.position.set(0.96, F + 1.15, bayZ + 0.16)
  rightWing.rotation.y = -0.46
  g.add(rightWing)

  // 3) Authentic KTX-Sancheon Instrument Cluster Layout
  // --- LEFT WING: Angled Auxiliary TCMS / Train Info Monitor (matches far-left bright screen in MBC photo!) ---
  const leftAuxScreen = new T.Mesh(new T.PlaneGeometry(0.44, 0.32), new T.MeshBasicMaterial({ map: rightTex }))
  leftAuxScreen.position.set(-0.82, F + 1.14, bayZ + 0.34)
  leftAuxScreen.rotation.set(-0.14, 0.48, 0)
  g.add(leftAuxScreen)

  // --- MAIN FACE LEFT: 3 Stacked Round Analog Air/Brake Pressure Gauges (white dials + chrome bezels) ---
  const gaugePositions: [number, number][] = [
    [-0.50, F + 1.24],
    [-0.50, F + 1.09],
    [-0.38, F + 1.16],
  ]
  for (const [gx, gy] of gaugePositions) {
    const ring = new T.Mesh(new T.TorusGeometry(0.036, 0.006, 10, 20), chromeMat)
    ring.position.set(gx, gy, bayZ - 0.05)
    ring.rotation.x = -0.18
    g.add(ring)
    const face = new T.Mesh(new T.CircleGeometry(0.033, 20), new T.MeshBasicMaterial({ color: 0xe2e8f0 }))
    face.position.set(gx, gy, bayZ - 0.052)
    face.rotation.x = -0.18
    g.add(face)
    const needle = new T.Mesh(new T.BoxGeometry(0.004, 0.026, 0.004), new T.MeshBasicMaterial({ color: 0xdc2626 }))
    needle.position.set(gx, gy + 0.004, bayZ - 0.048)
    needle.rotation.set(-0.18, 0, -0.45)
    g.add(needle)
  }

  // Vertical status LED lamps + tactile toggle switches beside gauges
  const ledColors = [0xff4422, 0xf59e0b, 0x22c55e, 0x22c55e]
  for (let i = 0; i < ledColors.length; i++) {
    const led = new T.Mesh(new T.BoxGeometry(0.022, 0.022, 0.014), new T.MeshBasicMaterial({ color: ledColors[i] }))
    led.position.set(-0.56 + i * 0.04, F + 1.34, bayZ - 0.06)
    g.add(led)
  }
  for (let s = 0; s < 5; s++) {
    const sw = new T.Mesh(new T.CylinderGeometry(0.011, 0.013, 0.02, 10), chromeMat)
    sw.rotation.x = Math.PI / 2 - 0.18
    sw.position.set(-0.56 + s * 0.052, F + 0.98, bayZ - 0.02)
    g.add(sw)
  }

  // --- MAIN FACE CENTER-LEFT: Digital TVM-430 Cab Signal & Speed Display ---
  const atcScreen = new T.Mesh(new T.PlaneGeometry(0.46, 0.34), new T.MeshBasicMaterial({ map: leftTex }))
  atcScreen.position.set(-0.04, F + 1.18, bayZ - 0.06)
  atcScreen.rotation.x = -0.18
  g.add(atcScreen)

  // --- MAIN FACE CENTER-RIGHT: Timetable & Speedometer/Signal Panel ---
  const centerScreen = new T.Mesh(new T.PlaneGeometry(0.46, 0.34), new T.MeshBasicMaterial({ map: centerTex }))
  centerScreen.position.set(0.46, F + 1.18, bayZ - 0.06)
  centerScreen.rotation.x = -0.18
  g.add(centerScreen)

  // Push-button switch row underneath screens
  for (let b = 0; b < 6; b++) {
    const btn = new T.Mesh(
      new T.BoxGeometry(0.028, 0.02, 0.016),
      new T.MeshBasicMaterial({ color: b % 3 === 0 ? 0x38bdf8 : 0x475569 })
    )
    btn.position.set(0.28 + b * 0.055, F + 0.96, bayZ - 0.01)
    g.add(btn)
  }

  // Subtle warm console illumination
  const cowlLight = new T.PointLight(0xdbeafe, 0.32, 2.0, 2.0)
  cowlLight.position.set(0, F + 1.38, bayZ + 0.25)
  g.add(cowlLight)

  // 4) Open 2-Page Illuminated KTX 운전시각표 Binder right on the center desk (matches real MBC cab photo!)
  const binderBase = new T.Mesh(new T.BoxGeometry(0.46, 0.018, 0.28), new T.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 }))
  binderBase.position.set(0.08, F + 0.905, bayZ + 0.44)
  binderBase.rotation.x = 0.07
  g.add(binderBase)
  for (const px of [-0.105, 0.105]) {
    const page = new T.Mesh(new T.BoxGeometry(0.195, 0.008, 0.24), new T.MeshBasicMaterial({ color: 0xe6edf5 }))
    page.position.set(0.08 + px, F + 0.916, bayZ + 0.44)
    page.rotation.x = 0.07
    g.add(page)
  }

  // 5) Authentic KTX-Sancheon Controls: Left Master Traction Controller + Right Brake Lever
  const powerPlate = new T.Mesh(new T.BoxGeometry(0.13, 0.014, 0.30), steelPlateMat)
  powerPlate.position.set(-0.34, F + 0.902, bayZ + 0.46)
  powerPlate.rotation.x = 0.07
  g.add(powerPlate)
  const powerHandle = new T.Group()
  powerHandle.position.set(-0.34, F + 0.91, bayZ + 0.46)
  const pShaft = new T.Mesh(new T.CylinderGeometry(0.015, 0.019, 0.20, 12), chromeMat)
  pShaft.position.y = 0.10
  powerHandle.add(pShaft)
  const pGrip = new T.Mesh(new T.CylinderGeometry(0.024, 0.022, 0.16, 16), blackGripMat)
  pGrip.rotation.z = Math.PI / 2
  pGrip.position.set(-0.04, 0.20, 0)
  powerHandle.add(pGrip)
  g.add(powerHandle)

  const brakePlate = new T.Mesh(new T.BoxGeometry(0.13, 0.014, 0.26), steelPlateMat)
  brakePlate.position.set(0.46, F + 0.902, bayZ + 0.46)
  brakePlate.rotation.x = 0.07
  g.add(brakePlate)
  const brakeHandle = new T.Group()
  brakeHandle.position.set(0.46, F + 0.91, bayZ + 0.46)
  const bNeck = new T.Mesh(new T.CylinderGeometry(0.018, 0.022, 0.16, 12), chromeMat)
  bNeck.position.y = 0.08
  brakeHandle.add(bNeck)
  const bCap = new T.Mesh(new T.BoxGeometry(0.085, 0.036, 0.045), blackGripMat)
  bCap.position.set(0, 0.17, 0)
  brakeHandle.add(bCap)
  g.add(brakeHandle)

  // 6) Thick Angular Trapezoidal KTX-Sancheon Front Windshield Frame + Wide Side Window Framing!
  for (const side of [-1, 1]) {
    // Broad flat-profile angled KTX-Sancheon front window mullions (NOT round pipes!)
    const pillar = new T.Mesh(new T.BoxGeometry(0.14, 1.48, 0.16), frameMat)
    pillar.position.set(side * 0.86, F + 1.88, bayZ + 0.16)
    pillar.rotation.set(0.56, 0, side * -0.22)
    g.add(pillar)

    // Light-grey molded interior upper side-wall paneling above side windows
    const sideUpper = new T.Mesh(new T.BoxGeometry(0.14, 0.34, 1.35), ceilingMat)
    sideUpper.position.set(side * (W / 2 - 0.16), F + 2.22, bayZ + 0.56)
    g.add(sideUpper)

    // Side window sill
    const sideSill = new T.Mesh(new T.BoxGeometry(0.22, 0.16, 1.28), consoleMat)
    sideSill.position.set(side * (W / 2 - 0.14), F + 1.16, bayZ + 0.44)
    g.add(sideSill)
  }

  // Light-grey KTX-Sancheon upper cabin ceiling + horizontal roller sunshade + twin cylindrical reading spotlights!
  const header = new T.Mesh(new T.BoxGeometry(2.48, 0.20, 0.68), ceilingMat)
  header.position.set(0, F + 2.34, bayZ + 0.62)
  g.add(header)

  const rollerBar = new T.Mesh(new T.CylinderGeometry(0.026, 0.026, 1.48, 12), frameMat)
  rollerBar.rotation.z = Math.PI / 2
  rollerBar.position.set(0, F + 2.22, bayZ + 0.34)
  g.add(rollerBar)

  const sunshadeMat = new T.MeshStandardMaterial({ color: 0xd8dde4, roughness: 0.85, side: T.DoubleSide })
  const rollerShade = new T.Mesh(new T.BoxGeometry(1.44, 0.13, 0.012), sunshadeMat)
  rollerShade.position.set(0, F + 2.16, bayZ + 0.32)
  rollerShade.rotation.x = 0.50
  g.add(rollerShade)

  // Twin cylindrical overhead driver reading spotlights (matching MBC KTX-Sancheon cab ceiling!)
  for (const sx of [-0.14, 0.14]) {
    const lampCan = new T.Mesh(new T.CylinderGeometry(0.052, 0.052, 0.12, 14), ceilingMat)
    lampCan.position.set(sx, F + 2.22, bayZ + 0.54)
    lampCan.rotation.set(0.32, 0, sx * -1.1)
    g.add(lampCan)
  }

  // 7) Authentic Center-Mounted KTX-Sancheon Pantograph Windshield Wiper
  const wipers: T.Object3D[] = []
  const wPivot = new T.Group()
  wPivot.position.set(0.06, F + 1.46, bayZ - 0.24)
  const wArm1 = new T.Mesh(new T.BoxGeometry(0.018, 0.68, 0.018), blackGripMat)
  wArm1.position.set(0, 0.34, 0)
  wPivot.add(wArm1)
  const wArm2 = new T.Mesh(new T.BoxGeometry(0.012, 0.62, 0.012), blackGripMat)
  wArm2.position.set(0.042, 0.31, 0)
  wPivot.add(wArm2)
  const wBlade = new T.Mesh(new T.BoxGeometry(0.014, 0.52, 0.022), blackGripMat)
  wBlade.position.set(0.02, 0.52, -0.01)
  wPivot.add(wBlade)
  wPivot.rotation.z = -0.52
  g.add(wPivot)
  wipers.push(wPivot)

  return { group: g, powerHandle, brakeHandle, wipers }
}
