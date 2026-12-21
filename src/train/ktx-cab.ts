import * as T from 'three'
import type { KtxTrainSpec } from './fleet.ts'

export interface KtxCabRig {
  group: T.Group
  powerHandle: T.Object3D
  brakeHandle: T.Object3D
  wipers: T.Object3D[]
}

/**
 * High-speed Arch-Cowl Cockpit (KTX-Sancheon / N700S simulator style)
 * - Smooth brushed-silver curved arch cowling framing a deep matte-black recessed instrument bay
 * - Satin-silver split sloped foreground control desk with brushed-steel lever gates
 * - 3 physical levers: Left chrome brake handle, Center curved power master controller, Right reverser
 * - 3 independently angled recessed monitors (Left ATC + LEDs + analog gauge, Center live diagram, Right inward-angled TCMS)
 * - Translucent cobalt-blue overhead sun visor + 3-pane wrap-around windshield + warm recessed cowl spot light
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

  const cowlMat = new T.MeshStandardMaterial({
    color: 0x222730,
    roughness: 0.72,
    metalness: 0.22,
  })
  const deskSilverMat = new T.MeshStandardMaterial({
    color: 0x2d333d,
    roughness: 0.68,
    metalness: 0.22,
  })
  const cabCeilingMat = new T.MeshStandardMaterial({ color: 0xcbd2da, roughness: 0.55, metalness: 0.12 })
  const bayMat = new T.MeshStandardMaterial({ color: 0x0b0f16, roughness: 0.65, metalness: 0.25 })
  const chromeMat = new T.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.14, metalness: 0.92 })
  const steelPlateMat = new T.MeshStandardMaterial({ color: 0xbfc8d2, roughness: 0.28, metalness: 0.82 })
  const blackGripMat = new T.MeshStandardMaterial({ color: 0x11151c, roughness: 0.45, metalness: 0.35 })
  const pillarMat = new T.MeshStandardMaterial({ color: 0x454d59, roughness: 0.42, metalness: 0.45 })
  const darkTrimMat = new T.MeshStandardMaterial({ color: 0x151b24, roughness: 0.55, metalness: 0.3 })

  // Anchor Z for the cockpit bay
  const bayZ = frontZ + 3.62

  // 1) Satin-Silver Sloped Split Control Desk (foreground table where hands & levers rest)
  const deskW = W * 0.84
  for (const side of [-1, 1]) {
    const halfDesk = new T.Mesh(new T.BoxGeometry(deskW * 0.495, 0.08, 0.72), deskSilverMat)
    halfDesk.position.set(side * (deskW * 0.252), F + 0.86, bayZ + 0.48)
    halfDesk.rotation.x = 0.08
    halfDesk.receiveShadow = true
    g.add(halfDesk)
  }
  // Dark center split seam between left & right desk slabs
  const seam = new T.Mesh(new T.BoxGeometry(0.025, 0.082, 0.73), bayMat)
  seam.position.set(0, F + 0.86, bayZ + 0.48)
  seam.rotation.x = 0.08
  g.add(seam)

  // Under-desk pedestal enclosure
  const pedestal = new T.Mesh(new T.BoxGeometry(deskW, 0.78, 0.95), darkTrimMat)
  pedestal.position.set(0, F + 0.44, bayZ + 0.32)
  g.add(pedestal)

  // 2) Iconic Curved Brushed-Silver Arch Cowling (wraps smoothly over Left, Top, and Right of the bay!)
  const archShape = new T.Shape()
  const aw = 1.18
  const ah = 0.64
  // Outer arch contour
  archShape.moveTo(-aw, 0)
  archShape.lineTo(-aw * 0.94, ah * 0.72)
  archShape.quadraticCurveTo(-aw * 0.86, ah, -aw * 0.52, ah)
  archShape.lineTo(aw * 0.52, ah)
  archShape.quadraticCurveTo(aw * 0.86, ah, aw * 0.94, ah * 0.72)
  archShape.lineTo(aw, 0)
  // Inner arch cutout (deep instrument bay)
  const iw = aw - 0.10
  const ih = ah - 0.09
  archShape.lineTo(iw, 0)
  archShape.lineTo(iw * 0.93, ih * 0.72)
  archShape.quadraticCurveTo(iw * 0.84, ih, iw * 0.50, ih)
  archShape.lineTo(-iw * 0.50, ih)
  archShape.quadraticCurveTo(-iw * 0.84, ih, -iw * 0.93, ih * 0.72)
  archShape.lineTo(-iw, 0)
  archShape.closePath()

  const archGeo = new T.ExtrudeGeometry(archShape, {
    depth: 0.44,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.02,
    bevelSegments: 4,
    curveSegments: 16,
  })
  archGeo.translate(0, F + 0.87, bayZ - 0.14)
  const archCowl = new T.Mesh(archGeo, cowlMat)
  archCowl.castShadow = true
  archCowl.receiveShadow = true
  g.add(archCowl)

  // Deep matte-black recessed backing wall inside the arch cowl
  const backWall = new T.Mesh(new T.BoxGeometry(2.16, 0.58, 0.06), bayMat)
  backWall.position.set(0, F + 1.15, bayZ - 0.10)
  g.add(backWall)

  // Subtle warm recessed cockpit spot lamp (soft non-glaring accent)
  const spotHousing = new T.Mesh(new T.CylinderGeometry(0.026, 0.032, 0.02, 12), chromeMat)
  spotHousing.position.set(-0.68, F + 1.40, bayZ + 0.16)
  g.add(spotHousing)
  const spotBulb = new T.Mesh(new T.CircleGeometry(0.018, 12), new T.MeshBasicMaterial({ color: 0xcbb797 }))
  spotBulb.rotation.x = Math.PI / 2
  spotBulb.position.set(-0.68, F + 1.388, bayZ + 0.16)
  g.add(spotBulb)

  const cowlLight = new T.PointLight(0xffe6c2, 0.48, 2.2, 2.0)
  cowlLight.position.set(-0.52, F + 1.32, bayZ + 0.22)
  g.add(cowlLight)

  const redGlowLight = new T.PointLight(0xff5233, 0.25, 1.2, 2.2)
  redGlowLight.position.set(-0.78, F + 1.06, bayZ + 0.18)
  g.add(redGlowLight)

  // 3) 3 Independently Angled Recessed Cockpit Monitors + Tactile Indicators
  // --- LEFT BAY: Vertical glowing green/red LED bars + round analog pressure gauge + Left ATC monitor ---
  const leftScreen = new T.Mesh(new T.PlaneGeometry(0.46, 0.32), new T.MeshBasicMaterial({ map: leftTex }))
  leftScreen.position.set(-0.42, F + 1.17, bayZ - 0.05)
  leftScreen.rotation.x = -0.14
  g.add(leftScreen)

  // Glowing vertical status LED bars (green/amber/red) to the left of ATC monitor
  const ledColors = [0xff4422, 0xf59e0b, 0x22c55e, 0x22c55e, 0x22c55e]
  for (let i = 0; i < ledColors.length; i++) {
    const bar = new T.Mesh(
      new T.BoxGeometry(0.024, i < 2 ? 0.032 : 0.095, 0.014),
      new T.MeshBasicMaterial({ color: ledColors[i] })
    )
    bar.position.set(-0.88 + i * 0.042, F + 1.14, bayZ - 0.04)
    g.add(bar)
  }

  // Round chrome-bezel analog brake cylinder pressure gauge (dark crisp dial, no glare)
  const gaugeRing = new T.Mesh(new T.TorusGeometry(0.044, 0.007, 10, 20), chromeMat)
  gaugeRing.position.set(-0.86, F + 1.00, bayZ - 0.03)
  g.add(gaugeRing)
  const gaugeFace = new T.Mesh(
    new T.CircleGeometry(0.04, 20),
    new T.MeshBasicMaterial({ color: 0x1e293b })
  )
  gaugeFace.position.set(-0.86, F + 1.00, bayZ - 0.032)
  g.add(gaugeFace)
  const gaugeNeedle = new T.Mesh(new T.BoxGeometry(0.004, 0.032, 0.004), new T.MeshBasicMaterial({ color: 0xf87171 }))
  gaugeNeedle.position.set(-0.86, F + 1.006, bayZ - 0.028)
  gaugeNeedle.rotation.z = -0.55
  g.add(gaugeNeedle)

  // Rotary chrome knobs & illuminated "10량" badge under Left ATC monitor
  for (let k = 0; k < 3; k++) {
    const knob = new T.Mesh(new T.CylinderGeometry(0.018, 0.02, 0.024, 12), chromeMat)
    knob.rotation.x = Math.PI / 2
    knob.position.set(-0.56 + k * 0.11, F + 0.96, bayZ - 0.01)
    g.add(knob)
  }

  // --- CENTER MONITOR: Live Timetable / Speed-Grade Graph ---
  const centerScreen = new T.Mesh(new T.PlaneGeometry(0.48, 0.34), new T.MeshBasicMaterial({ map: centerTex }))
  centerScreen.position.set(0.14, F + 1.16, bayZ - 0.04)
  centerScreen.rotation.x = -0.14
  g.add(centerScreen)

  // --- RIGHT ANGLED MONITOR (tilted inward toward driver, just like reference photo!) ---
  const rightBezel = new T.Mesh(new T.BoxGeometry(0.56, 0.42, 0.04), bayMat)
  rightBezel.position.set(0.76, F + 1.15, bayZ + 0.08)
  rightBezel.rotation.set(-0.12, -0.44, 0)
  g.add(rightBezel)
  const rightScreen = new T.Mesh(new T.PlaneGeometry(0.50, 0.36), new T.MeshBasicMaterial({ map: rightTex }))
  rightScreen.position.set(0.748, F + 1.152, bayZ + 0.104)
  rightScreen.rotation.set(-0.12, -0.44, 0)
  g.add(rightScreen)

  // 4) 3 Physical Chrome/Black Levers mounted on brushed-steel deck plates
  // --- LEFT LEVER: Chrome Brake Handle ---
  const brakePlate = new T.Mesh(new T.BoxGeometry(0.14, 0.012, 0.24), steelPlateMat)
  brakePlate.position.set(-0.72, F + 0.905, bayZ + 0.44)
  brakePlate.rotation.x = 0.08
  g.add(brakePlate)

  const brakeHandle = new T.Group()
  brakeHandle.position.set(-0.72, F + 0.91, bayZ + 0.44)
  const bNeck = new T.Mesh(new T.CylinderGeometry(0.022, 0.026, 0.14, 14), chromeMat)
  bNeck.position.y = 0.07
  brakeHandle.add(bNeck)
  const bCap = new T.Mesh(new T.CylinderGeometry(0.034, 0.032, 0.075, 16), chromeMat)
  bCap.position.set(0, 0.15, 0)
  brakeHandle.add(bCap)
  g.add(brakeHandle)

  // --- CENTER LEVER: Curved Chrome Master Power Controller (in notched steel slot) ---
  const powerPlate = new T.Mesh(new T.BoxGeometry(0.11, 0.012, 0.30), steelPlateMat)
  powerPlate.position.set(-0.06, F + 0.905, bayZ + 0.46)
  powerPlate.rotation.x = 0.08
  g.add(powerPlate)
  const powerSlot = new T.Mesh(new T.BoxGeometry(0.024, 0.015, 0.24), bayMat)
  powerSlot.position.set(-0.06, F + 0.907, bayZ + 0.46)
  powerSlot.rotation.x = 0.08
  g.add(powerSlot)

  const powerHandle = new T.Group()
  powerHandle.position.set(-0.06, F + 0.91, bayZ + 0.46)
  const pShaft = new T.Mesh(new T.CylinderGeometry(0.015, 0.019, 0.20, 12), chromeMat)
  pShaft.position.y = 0.10
  powerHandle.add(pShaft)
  const pGrip = new T.Mesh(new T.CylinderGeometry(0.024, 0.022, 0.16, 16), blackGripMat)
  pGrip.rotation.z = Math.PI / 2
  pGrip.position.set(-0.04, 0.20, 0)
  powerHandle.add(pGrip)
  const pEnd = new T.Mesh(new T.SphereGeometry(0.025, 12, 10), chromeMat)
  pEnd.position.set(-0.12, 0.20, 0)
  powerHandle.add(pEnd)
  g.add(powerHandle)

  // --- CENTER-RIGHT LEVER: Reverser / Auxiliary Black T-Grip ---
  const revPlate = new T.Mesh(new T.BoxGeometry(0.11, 0.012, 0.24), steelPlateMat)
  revPlate.position.set(0.22, F + 0.905, bayZ + 0.46)
  revPlate.rotation.x = 0.08
  g.add(revPlate)
  const revSlot = new T.Mesh(new T.BoxGeometry(0.024, 0.015, 0.18), bayMat)
  revSlot.position.set(0.22, F + 0.907, bayZ + 0.46)
  revSlot.rotation.x = 0.08
  g.add(revSlot)
  const revShaft = new T.Mesh(new T.CylinderGeometry(0.012, 0.015, 0.14, 10), chromeMat)
  revShaft.position.set(0.22, F + 0.97, bayZ + 0.46)
  g.add(revShaft)
  const revGrip = new T.Mesh(new T.BoxGeometry(0.055, 0.075, 0.036), blackGripMat)
  revGrip.position.set(0.22, F + 1.05, bayZ + 0.46)
  g.add(revGrip)

  // 5) 3-Pane Wrap-Around Panoramic Windshield Frame + Translucent Cobalt-Blue Overhead Sun Visor!
  for (const side of [-1, 1]) {
    // Sleek raked silver-grey A-pillars (V-shaped aerodynamic cockpit framing)
    const aPillar = new T.Mesh(new T.CylinderGeometry(0.048, 0.062, 1.56, 12), pillarMat)
    aPillar.position.set(side * 0.88, F + 1.88, bayZ + 0.14)
    aPillar.rotation.set(0.58, 0, side * -0.26)
    g.add(aPillar)

    // Side corner window lower sill
    const sideSill = new T.Mesh(new T.BoxGeometry(0.22, 0.16, 1.25), darkTrimMat)
    sideSill.position.set(side * (W / 2 - 0.14), F + 1.18, bayZ + 0.42)
    g.add(sideSill)
  }

  // Authentic KTX-Sancheon Overhead Pull-Down Roller Sunshade + Light-Grey Ceiling + Twin Cylindrical Reading Spotlights!
  const rollerHousing = new T.Mesh(new T.BoxGeometry(1.62, 0.08, 0.10), cabCeilingMat)
  rollerHousing.position.set(0, F + 2.26, bayZ + 0.38)
  g.add(rollerHousing)
  const sunshadeMat = new T.MeshStandardMaterial({ color: 0xd8dde4, roughness: 0.85, side: T.DoubleSide })
  const rollerShade = new T.Mesh(new T.BoxGeometry(1.52, 0.14, 0.014), sunshadeMat)
  rollerShade.position.set(0, F + 2.18, bayZ + 0.36)
  rollerShade.rotation.x = 0.52
  g.add(rollerShade)

  // Light-grey curved upper cockpit ceiling header + twin cylindrical overhead reading spotlights (matching MBC KTX cab photo!)
  const header = new T.Mesh(new T.BoxGeometry(2.45, 0.18, 0.62), cabCeilingMat)
  header.position.set(0, F + 2.36, bayZ + 0.68)
  g.add(header)
  for (const sx of [-0.14, 0.14]) {
    const lampCan = new T.Mesh(new T.CylinderGeometry(0.048, 0.048, 0.11, 14), cabCeilingMat)
    lampCan.position.set(sx, F + 2.24, bayZ + 0.56)
    lampCan.rotation.set(0.35, 0, sx * -1.2)
    g.add(lampCan)
  }

  // Illuminated Driver Timetable Clipboard (운전시각표) resting on center desk
  const clipMat = new T.MeshBasicMaterial({ color: 0xe8eef5 })
  const clipboard = new T.Mesh(new T.BoxGeometry(0.32, 0.014, 0.24), clipMat)
  clipboard.position.set(0.08, F + 0.91, bayZ + 0.48)
  clipboard.rotation.x = 0.08
  g.add(clipboard)

  // 6) Sleek High-Speed Pantograph Windshield Wiper (angled across right-center windshield like photo!)
  const wipers: T.Object3D[] = []
  const wPivot = new T.Group()
  wPivot.position.set(0.18, F + 1.48, bayZ - 0.22)
  const wArm1 = new T.Mesh(new T.BoxGeometry(0.018, 0.68, 0.018), blackGripMat)
  wArm1.position.set(0, 0.34, 0)
  wPivot.add(wArm1)
  const wArm2 = new T.Mesh(new T.BoxGeometry(0.012, 0.62, 0.012), blackGripMat)
  wArm2.position.set(0.045, 0.31, 0)
  wPivot.add(wArm2)
  const wBlade = new T.Mesh(new T.BoxGeometry(0.014, 0.52, 0.022), blackGripMat)
  wBlade.position.set(0.02, 0.52, -0.01)
  wPivot.add(wBlade)
  wPivot.rotation.z = -0.58 // iconic resting diagonal angle
  g.add(wPivot)
  wipers.push(wPivot)

  return { group: g, powerHandle, brakeHandle, wipers }
}
