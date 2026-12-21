import * as T from 'three'
import type { KtxTrainSpec } from './fleet.ts'

export interface KtxCabRig {
  group: T.Group
  masterHandle: T.Object3D
  wipers: T.Object3D[]
}

/**
 * High-detail KTX-Sancheon (110000 series) Driver's Cab Interior
 * Modeled with multi-tier sloped fascia, 3 recessed metallic bezel displays,
 * tactile physical switches, red emergency stop mushroom button, notched master controller,
 * sculpted A-pillars with grab rails, sun visors, and articulated wiper arms.
 */
export function buildKtxCabInterior(
  spec: KtxTrainSpec,
  cabDisplayTex: T.CanvasTexture
): KtxCabRig {
  const g = new T.Group()
  const L = spec.powerCarLength
  const W = spec.width
  const F = spec.floorHeight
  const H = spec.height
  const frontZ = -L / 2

  const consoleMat = new T.MeshStandardMaterial({ color: 0x1e2631, roughness: 0.48, metalness: 0.25 })
  const padMat = new T.MeshStandardMaterial({ color: 0x111827, roughness: 0.72, metalness: 0.1 })
  const bezelMat = new T.MeshStandardMaterial({ color: 0x334155, roughness: 0.32, metalness: 0.65 })
  const alumMat = new T.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.22, metalness: 0.85 })
  const trimMat = new T.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.45, metalness: 0.35 })
  const wallMat = new T.MeshStandardMaterial({ color: 0x263140, roughness: 0.6, metalness: 0.15 })
  const wiperMat = new T.MeshStandardMaterial({ color: 0x0b0f17, roughness: 0.4, metalness: 0.5 })

  // 1) Sculpted multi-tier wrap-around driver console desk (oriented facing the driver at +Z)
  // Shape X = distance from windshield (+Z toward driver), Shape Y = height above floor
  const deskShape = new T.Shape()
  deskShape.moveTo(0, 0)
  deskShape.lineTo(1.12, 0)
  deskShape.lineTo(1.12, 0.76) // driver edge
  deskShape.lineTo(0.84, 0.78) // horizontal switch & master controller deck
  deskShape.lineTo(0.50, 1.14) // slanted display fascia facing driver
  deskShape.lineTo(0.18, 1.16) // glare-shield brow near windshield
  deskShape.lineTo(0, 0.88)
  deskShape.closePath()

  const deskW = W * 0.86
  const deskGeo = new T.ExtrudeGeometry(deskShape, {
    depth: deskW,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.025,
    bevelSegments: 3,
  })
  deskGeo.rotateY(-Math.PI / 2)
  deskGeo.translate(deskW / 2, F + 0.02, frontZ + 3.16)
  const deskMesh = new T.Mesh(deskGeo, consoleMat)
  deskMesh.receiveShadow = true
  g.add(deskMesh)

  // Padded leather edge bolster along driver's wrist rest
  const bolster = new T.Mesh(new T.CylinderGeometry(0.045, 0.045, deskW, 12), padMat)
  bolster.rotation.z = Math.PI / 2
  bolster.position.set(0, F + 0.78, frontZ + 4.28)
  g.add(bolster)

  // 2) Recessed 3-screen metallic bezel housing + live glowing cockpit display (cleanly proud of fascia!)
  const bezelFrame = new T.Mesh(new T.BoxGeometry(1.66, 0.44, 0.045), bezelMat)
  bezelFrame.position.set(0, F + 1.02, frontZ + 3.88)
  bezelFrame.rotation.x = -0.68
  g.add(bezelFrame)

  const screenPlane = new T.Mesh(
    new T.PlaneGeometry(1.56, 0.37),
    new T.MeshBasicMaterial({ map: cabDisplayTex })
  )
  screenPlane.position.set(0, F + 1.038, frontZ + 3.905)
  screenPlane.rotation.x = -0.68
  g.add(screenPlane)

  // Divider mullions separating TVM-430 | Speedometer | TCMS
  for (const bx of [-0.52, 0.52]) {
    const mullion = new T.Mesh(new T.BoxGeometry(0.024, 0.40, 0.05), trimMat)
    mullion.position.set(bx, F + 1.03, frontZ + 3.895)
    mullion.rotation.x = -0.68
    g.add(mullion)
  }

  // 3) Brushed aluminum switch panels + tactile glowing pushbuttons (green/amber/blue/red)
  const btnColors = [0x22c55e, 0x38bdf8, 0xf59e0b, 0x38bdf8, 0x22c55e, 0x94a3b8, 0xef4444, 0x22c55e]
  for (let i = 0; i < 8; i++) {
    const bx = -0.34 + i * 0.098
    const btn = new T.Mesh(
      new T.BoxGeometry(0.042, 0.018, 0.036),
      new T.MeshStandardMaterial({
        color: btnColors[i],
        emissive: btnColors[i],
        emissiveIntensity: 0.45,
        roughness: 0.3,
      })
    )
    btn.position.set(bx, F + 0.79, frontZ + 4.08)
    g.add(btn)
  }

  // Iconic Red Emergency Stop Mushroom Button on right console wing
  const ebBase = new T.Mesh(new T.BoxGeometry(0.14, 0.03, 0.14), new T.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 }))
  ebBase.position.set(0.76, F + 0.78, frontZ + 4.08)
  g.add(ebBase)
  const ebCap = new T.Mesh(
    new T.CylinderGeometry(0.048, 0.038, 0.045, 16),
    new T.MeshStandardMaterial({ color: 0xdc2626, emissive: 0x7f1d1d, emissiveIntensity: 0.4, roughness: 0.25 })
  )
  ebCap.position.set(0.76, F + 0.82, frontZ + 4.08)
  g.add(ebCap)

  // 4) Precision Master Controller (notched aluminum quadrant gate + ergonomic T-handle)
  const gate = new T.Mesh(new T.BoxGeometry(0.18, 0.04, 0.34), alumMat)
  gate.position.set(-0.68, F + 0.78, frontZ + 4.06)
  g.add(gate)
  const slot = new T.Mesh(new T.BoxGeometry(0.032, 0.046, 0.28), trimMat)
  slot.position.set(-0.68, F + 0.782, frontZ + 4.06)
  g.add(slot)

  const handlePivot = new T.Group()
  handlePivot.position.set(-0.68, F + 0.78, frontZ + 4.06)
  const shaft = new T.Mesh(new T.CylinderGeometry(0.016, 0.02, 0.22, 12), alumMat)
  shaft.position.y = 0.11
  handlePivot.add(shaft)
  const grip = new T.Mesh(new T.CylinderGeometry(0.026, 0.026, 0.24, 16), padMat)
  grip.rotation.z = Math.PI / 2
  grip.position.y = 0.22
  handlePivot.add(grip)
  for (const s of [-1, 1]) {
    const cap = new T.Mesh(new T.CylinderGeometry(0.027, 0.027, 0.022, 16), alumMat)
    cap.rotation.z = Math.PI / 2
    cap.position.set(s * 0.12, 0.22, 0)
    handlePivot.add(cap)
  }
  g.add(handlePivot)

  // Secondary right-side brake/reverser control lever
  const auxGate = new T.Mesh(new T.BoxGeometry(0.14, 0.036, 0.26), alumMat)
  auxGate.position.set(0.54, F + 0.78, frontZ + 4.06)
  g.add(auxGate)
  const auxShaft = new T.Mesh(new T.CylinderGeometry(0.013, 0.015, 0.16, 10), alumMat)
  auxShaft.position.set(0.54, F + 0.86, frontZ + 4.06)
  g.add(auxShaft)
  const auxKnob = new T.Mesh(new T.SphereGeometry(0.032, 12, 10), padMat)
  auxKnob.position.set(0.54, F + 0.94, frontZ + 4.06)
  g.add(auxKnob)

  // 5) Sculpted curved A-pillars, side interior wall bolsters, grab handles & sun visors
  for (const side of [-1, 1]) {
    const pillar = new T.Mesh(new T.CylinderGeometry(0.065, 0.085, 1.56, 10), trimMat)
    pillar.position.set(side * 1.18, F + 1.58, frontZ + 3.64)
    pillar.rotation.x = 0.56
    g.add(pillar)

    // Brushed chrome vertical grab handle along A-pillar
    const grab = new T.Mesh(new T.CylinderGeometry(0.014, 0.014, 0.45, 8), alumMat)
    grab.position.set(side * 1.08, F + 1.48, frontZ + 3.74)
    grab.rotation.x = 0.56
    g.add(grab)

    // Cab side walls behind console
    const sideWall = new T.Mesh(new T.BoxGeometry(0.1, H - F, 1.8), wallMat)
    sideWall.position.set(side * (W / 2 - 0.1), F + (H - F) / 2, frontZ + 4.8)
    g.add(sideWall)

    // Tinted translucent overhead sun visor
    const visor = new T.Mesh(
      new T.BoxGeometry(0.76, 0.18, 0.018),
      new T.MeshPhysicalMaterial({ color: 0x0b1726, transparent: true, opacity: 0.62, roughness: 0.1 })
    )
    visor.position.set(side * 0.44, F + 2.15, frontZ + 3.96)
    visor.rotation.x = 0.18
    g.add(visor)
  }

  // Sculpted upper windshield header & cab dome light
  const header = new T.Mesh(new T.BoxGeometry(2.42, 0.14, 0.42), trimMat)
  header.position.set(0, F + 2.28, frontZ + 4.04)
  g.add(header)

  // 6) Detailed articulated windshield wipers
  const wipers: T.Object3D[] = []
  for (const wx of [-0.46, 0.46]) {
    const pivot = new T.Group()
    pivot.position.set(wx, F + 1.18, frontZ + 3.22)
    const arm = new T.Mesh(new T.BoxGeometry(0.022, 0.66, 0.02), wiperMat)
    arm.position.y = 0.33
    pivot.add(arm)
    const blade = new T.Mesh(new T.BoxGeometry(0.014, 0.52, 0.03), wiperMat)
    blade.position.set(0.015, 0.42, -0.01)
    pivot.add(blade)
    pivot.rotation.z = -1.38
    g.add(pivot)
    wipers.push(pivot)
  }

  return { group: g, masterHandle: handlePivot, wipers }
}
