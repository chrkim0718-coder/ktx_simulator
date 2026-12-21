import * as T from 'three'
import type { Course } from '../course.ts'
import { carCenterOffsets, KTX_SANCHEON, type KtxTrainSpec } from './fleet.ts'

export interface KtxTrainModel {
  root: T.Group
  cars: T.Group[]
  specs: ReturnType<typeof carCenterOffsets>
  masterHandle: T.Object3D
  headlightL: T.SpotLight
  headlightR: T.SpotLight
  update: (course: Course, position: number, notch: number, speedMs: number, inTunnel: boolean) => void
  dispose: () => void
}

function makePowerCar(spec: KtxTrainSpec, isFront: boolean): { group: T.Group; handle: T.Object3D } {
  const g = new T.Group()
  const c = spec.colors
  const L = spec.powerCarLength
  const W = spec.width
  const H = spec.height
  const F = spec.floorHeight

  const bodyMat = new T.MeshStandardMaterial({ color: c.body, roughness: 0.28, metalness: 0.25 })
  const blueMat = new T.MeshStandardMaterial({ color: c.blueStripe, roughness: 0.32, metalness: 0.2 })
  const darkMat = new T.MeshStandardMaterial({ color: c.underframe, roughness: 0.7, metalness: 0.4 })
  const glassMat = new T.MeshStandardMaterial({ color: 0x0b1726, roughness: 0.12, metalness: 0.6, transparent: true, opacity: 0.78 })
  const roofMat = new T.MeshStandardMaterial({ color: c.roof, roughness: 0.45, metalness: 0.3 })

  // Main rear body section (behind nose)
  const noseLen = 5.4
  const bodyLen = L - noseLen
  const bodyGeo = new T.BoxGeometry(W, H - F, bodyLen)
  const bodyMesh = new T.Mesh(bodyGeo, bodyMat)
  bodyMesh.position.set(0, F + (H - F) / 2, noseLen / 2)
  g.add(bodyMesh)

  // Korail royal blue lower stripe along power car
  const stripe = new T.Mesh(new T.BoxGeometry(W + 0.03, 0.52, bodyLen + 0.2), blueMat)
  stripe.position.set(0, F + 0.42, noseLen / 2)
  g.add(stripe)

  // Roof fairing
  const roof = new T.Mesh(new T.BoxGeometry(W * 0.86, 0.24, bodyLen * 0.96), roofMat)
  roof.position.set(0, H + 0.1, noseLen / 2)
  g.add(roof)

  // Underframe & bogies
  const under = new T.Mesh(new T.BoxGeometry(W * 0.84, 0.55, L * 0.82), darkMat)
  under.position.set(0, F - 0.3, 0.8)
  g.add(under)

  for (const bz of [-L * 0.28, L * 0.32]) {
    const bogie = new T.Mesh(new T.BoxGeometry(2.1, 0.5, 3.2), darkMat)
    bogie.position.set(0, 0.48, bz)
    g.add(bogie)
  }

  // Streamlined KTX-Sancheon aerodynamic nose (built from tapered segments pointing toward -Z)
  const noseSegments = 5
  const segLen = noseLen / noseSegments
  for (let i = 0; i < noseSegments; i++) {
    const t0 = i / noseSegments
    const t1 = (i + 1) / noseSegments
    const tm = (t0 + t1) * 0.5
    const segW = W * (1 - 0.42 * tm * tm)
    const segH = (H - F) * (1 - 0.68 * Math.pow(tm, 1.35))
    const segY = F + segH * 0.46 - tm * 0.12
    const segZ = -L / 2 + noseLen - (i + 0.5) * segLen
    const seg = new T.Mesh(new T.BoxGeometry(segW, Math.max(0.35, segH), segLen + 0.06), bodyMat)
    seg.position.set(0, segY, segZ)
    g.add(seg)

    // Tapered Korail blue side accent on nose
    const ns = new T.Mesh(new T.BoxGeometry(segW + 0.025, 0.32 * (1 - tm * 0.4), segLen + 0.05), blueMat)
    ns.position.set(0, F + 0.32 - tm * 0.18, segZ)
    g.add(ns)
  }

  // Raked wrap-around cockpit windshield
  const windshield = new T.Mesh(new T.BoxGeometry(W * 0.78, 0.92, 1.9), glassMat)
  windshield.position.set(0, F + 1.55, -L / 2 + 3.4)
  windshield.rotation.x = 0.58
  g.add(windshield)

  // LED Headlights (front) or Taillights (rear)
  const lampColor = isFront ? 0xf8fbff : 0xff2b3d
  const lampMat = new T.MeshBasicMaterial({ color: lampColor })
  for (const side of [-1, 1]) {
    const lamp = new T.Mesh(new T.BoxGeometry(0.42, 0.16, 0.12), lampMat)
    lamp.position.set(side * 0.72, F + 0.42, -L / 2 + 0.45)
    g.add(lamp)
  }

  // Pantograph on roof
  const pantoMat = new T.MeshStandardMaterial({ color: 0x3b4452, metalness: 0.7, roughness: 0.35 })
  const pantoBase = new T.Mesh(new T.BoxGeometry(1.1, 0.14, 1.5), pantoMat)
  pantoBase.position.set(0, H + 0.28, L * 0.24)
  g.add(pantoBase)
  const pantoArm = new T.Mesh(new T.BoxGeometry(0.1, 0.95, 0.1), pantoMat)
  pantoArm.position.set(0, H + 0.75, L * 0.24)
  pantoArm.rotation.x = 0.45
  g.add(pantoArm)
  const pantoPan = new T.Mesh(new T.BoxGeometry(1.45, 0.06, 0.22), pantoMat)
  pantoPan.position.set(0, H + 1.18, L * 0.22)
  g.add(pantoPan)

  // Driver Cab interior console (visible when camera is inside front cab)
  const handlePivot = new T.Group()
  if (isFront) {
    const deskMat = new T.MeshStandardMaterial({ color: 0x1a2332, roughness: 0.55, metalness: 0.2 })
    const desk = new T.Mesh(new T.BoxGeometry(W * 0.74, 0.56, 0.95), deskMat)
    desk.position.set(0, F + 0.68, -L / 2 + 3.55)
    g.add(desk)

    // TVM-430 glowing instrument cluster on cab console
    const tvmScreen = new T.Mesh(
      new T.PlaneGeometry(0.72, 0.24),
      new T.MeshBasicMaterial({ color: 0x0ea5e9 })
    )
    tvmScreen.position.set(0, F + 1.0, -L / 2 + 3.12)
    tvmScreen.rotation.x = -0.35
    g.add(tvmScreen)

    // Master controller handle (rotates dynamically with notch)
    handlePivot.position.set(-0.34, F + 0.98, -L / 2 + 3.65)
    const leverMat = new T.MeshStandardMaterial({ color: 0xdbe4f0, metalness: 0.65, roughness: 0.25 })
    const stem = new T.Mesh(new T.CylinderGeometry(0.018, 0.018, 0.18, 10), leverMat)
    stem.position.y = 0.09
    handlePivot.add(stem)
    const grip = new T.Mesh(new T.CylinderGeometry(0.028, 0.028, 0.22, 12), new T.MeshStandardMaterial({ color: 0x111827, roughness: 0.8 }))
    grip.rotation.z = Math.PI / 2
    grip.position.y = 0.18
    handlePivot.add(grip)
    g.add(handlePivot)
  } else {
    // Rear power car faces +Z
    g.rotation.y = Math.PI
  }

  return { group: g, handle: handlePivot }
}

function makePassengerCoach(spec: KtxTrainSpec, withInterior: boolean): T.Group {
  const g = new T.Group()
  const c = spec.colors
  const L = spec.coachLength
  const W = spec.width
  const H = spec.height
  const F = spec.floorHeight

  const bodyMat = new T.MeshStandardMaterial({ color: c.body, roughness: 0.3, metalness: 0.22 })
  const blueMat = new T.MeshStandardMaterial({ color: c.blueStripe, roughness: 0.32, metalness: 0.2 })
  const bandMat = new T.MeshStandardMaterial({ color: c.windowBand, roughness: 0.18, metalness: 0.45 })
  const darkMat = new T.MeshStandardMaterial({ color: c.underframe, roughness: 0.72, metalness: 0.35 })

  if (withInterior) {
    // Hollow shell so passenger/window cameras can sit inside and look out
    const floorMesh = new T.Mesh(
      new T.BoxGeometry(W - 0.16, 0.16, L),
      new T.MeshStandardMaterial({ color: c.floor, roughness: 0.75 })
    )
    floorMesh.position.set(0, F, 0)
    g.add(floorMesh)

    const ceiling = new T.Mesh(
      new T.BoxGeometry(W - 0.16, 0.18, L),
      new T.MeshStandardMaterial({ color: c.interiorWall, roughness: 0.5 })
    )
    ceiling.position.set(0, H - 0.1, 0)
    g.add(ceiling)

    // Ceiling LED strip
    const led = new T.Mesh(
      new T.BoxGeometry(0.32, 0.04, L - 1.2),
      new T.MeshBasicMaterial({ color: 0xf0f6ff })
    )
    led.position.set(0, H - 0.21, 0)
    g.add(led)

    // Lower side walls + upper roof rails (leaving window opening clear)
    for (const side of [-1, 1]) {
      const lowerWall = new T.Mesh(new T.BoxGeometry(0.12, 0.92, L), bodyMat)
      lowerWall.position.set(side * (W / 2 - 0.06), F + 0.46, 0)
      g.add(lowerWall)

      const upperWall = new T.Mesh(new T.BoxGeometry(0.12, 0.45, L), bodyMat)
      upperWall.position.set(side * (W / 2 - 0.06), H - 0.28, 0)
      g.add(upperWall)

      const stripe = new T.Mesh(new T.BoxGeometry(0.03, 0.46, L), blueMat)
      stripe.position.set(side * (W / 2 + 0.01), F + 0.32, 0)
      g.add(stripe)

      // Window mullions every 2.0m
      for (let z = -L / 2 + 1; z <= L / 2 - 1; z += 2.1) {
        const pillar = new T.Mesh(new T.BoxGeometry(0.14, 1.05, 0.26), bandMat)
        pillar.position.set(side * (W / 2 - 0.06), F + 1.42, z)
        g.add(pillar)
      }
    }

    // 2+2 KTX reclining seats inside coach
    const seatMat = new T.MeshStandardMaterial({ color: c.seatEconomy, roughness: 0.75 })
    const headMat = new T.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.8 })
    for (let z = -L / 2 + 2.2; z <= L / 2 - 2.2; z += 1.08) {
      for (const sx of [-0.95, -0.48, 0.48, 0.95]) {
        const cushion = new T.Mesh(new T.BoxGeometry(0.42, 0.14, 0.44), seatMat)
        cushion.position.set(sx, F + 0.44, z)
        g.add(cushion)
        const back = new T.Mesh(new T.BoxGeometry(0.42, 0.72, 0.12), seatMat)
        back.position.set(sx, F + 0.82, z + 0.18)
        back.rotation.x = 0.12
        g.add(back)
        const cover = new T.Mesh(new T.BoxGeometry(0.36, 0.18, 0.13), headMat)
        cover.position.set(sx, F + 1.12, z + 0.21)
        g.add(cover)
      }
    }
  } else {
    // Lightweight solid coach for external cars (fast rendering)
    const box = new T.Mesh(new T.BoxGeometry(W, H - F, L - 0.28), bodyMat)
    box.position.set(0, F + (H - F) / 2, 0)
    g.add(box)

    const band = new T.Mesh(new T.BoxGeometry(W + 0.03, 0.82, L - 0.5), bandMat)
    band.position.set(0, F + 1.42, 0)
    g.add(band)

    const stripe = new T.Mesh(new T.BoxGeometry(W + 0.04, 0.48, L - 0.26), blueMat)
    stripe.position.set(0, F + 0.36, 0)
    g.add(stripe)
  }

  // Underframe & articulated gangway bellows
  const under = new T.Mesh(new T.BoxGeometry(W * 0.82, 0.48, L - 0.6), darkMat)
  under.position.set(0, F - 0.28, 0)
  g.add(under)

  const gangway = new T.Mesh(new T.BoxGeometry(2.15, 2.0, 0.42), darkMat)
  gangway.position.set(0, F + 1.1, L / 2)
  g.add(gangway)

  return g
}

export function createKtxTrain(spec: KtxTrainSpec = KTX_SANCHEON): KtxTrainModel {
  const root = new T.Group()
  const specs = carCenterOffsets(spec)
  const cars: T.Group[] = []
  let masterHandle: T.Object3D = new T.Group()

  for (const c of specs) {
    if (c.isPower) {
      const isFront = c.index === 0
      const { group, handle } = makePowerCar(spec, isFront)
      if (isFront) masterHandle = handle
      cars.push(group)
      root.add(group)
    } else {
      const coach = makePassengerCoach(spec, c.index === 1)
      cars.push(coach)
      root.add(coach)
    }
  }

  // Dual high-speed LED headlights on front power car
  const headlightL = new T.SpotLight(0xf0f7ff, 220, 260, 0.42, 0.55, 1.15)
  const headlightR = new T.SpotLight(0xf0f7ff, 220, 260, 0.42, 0.55, 1.15)
  headlightL.position.set(-0.7, spec.floorHeight + 0.5, -spec.powerCarLength / 2 + 0.4)
  headlightR.position.set(0.7, spec.floorHeight + 0.5, -spec.powerCarLength / 2 + 0.4)
  const targetL = new T.Object3D()
  const targetR = new T.Object3D()
  targetL.position.set(-0.7, 0.8, -spec.powerCarLength / 2 - 90)
  targetR.position.set(0.7, 0.8, -spec.powerCarLength / 2 - 90)
  cars[0].add(headlightL, targetL, headlightR, targetR)
  headlightL.target = targetL
  headlightR.target = targetR

  const euler = new T.Euler(0, 0, 0, 'YXZ')

  const update = (course: Course, position: number, notch: number, _speedMs: number, inTunnel: boolean) => {
    for (let i = 0; i < specs.length; i++) {
      const c = specs[i]
      const f = course.frame(position + c.offset)
      const car = cars[i]
      car.position.set(f.x, f.y, f.z)
      euler.set(f.pitch, f.yaw, f.cant)
      car.quaternion.setFromEuler(euler)
    }
    // Rotate master controller lever smoothly with notch (-8..5)
    masterHandle.rotation.x = -notch * 0.085
    const lampPower = inTunnel ? 380 : 120
    headlightL.intensity = lampPower
    headlightR.intensity = lampPower
  }

  const dispose = () => {
    root.traverse((obj) => {
      if (obj instanceof T.Mesh) {
        obj.geometry.dispose()
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose())
        else obj.material.dispose()
      }
    })
  }

  return { root, cars, specs, masterHandle, headlightL, headlightR, update, dispose }
}
