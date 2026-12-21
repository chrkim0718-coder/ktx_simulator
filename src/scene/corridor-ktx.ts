import * as T from 'three'
import type { Course } from '../course.ts'
import type { EnvType } from '../lines.ts'
import {
  createTerrainTexture,
  createTrackSlabTexture,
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
  viaduct: T.MeshStandardMaterial
  truss: T.MeshStandardMaterial
  terrain: T.MeshStandardMaterial
  hillNear: T.MeshStandardMaterial
  hillFar: T.MeshStandardMaterial
  building: T.MeshStandardMaterial
  treeTrunk: T.MeshStandardMaterial
  treeLeaf: T.MeshStandardMaterial
  water: T.MeshPhysicalMaterial
  dispose: () => void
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

  // Real PolyHaven PBR maps reused from seoul-line2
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

  const slab = new T.MeshStandardMaterial({ map: slabTex, normalMap: concreteNor, roughness: 0.85, metalness: 0.05 })
  const rail = new T.MeshStandardMaterial({ color: 0xdbe4ee, metalness: 0.88, roughness: 0.18 })
  const mast = new T.MeshStandardMaterial({ map: metalDiff, normalMap: metalNor, roughnessMap: metalRough, color: 0xb0bcc9, metalness: 0.68, roughness: 0.35 })
  const wire = new T.MeshBasicMaterial({ color: 0x334155 })
  const barrierLower = new T.MeshStandardMaterial({ map: concreteDiff, normalMap: concreteNor, roughnessMap: concreteRough, color: 0xc2cbd6, roughness: 0.72, metalness: 0.15 })
  const barrierGlass = new T.MeshPhysicalMaterial({
    color: 0xbae6fd,
    roughness: 0.12,
    metalness: 0.1,
    transparent: true,
    opacity: 0.42,
    clearcoat: 0.9,
  })
  const tunnelWall = new T.MeshStandardMaterial({ map: tunnelDiff, normalMap: tunnelNor, roughnessMap: tunnelRough, color: 0x8b95a3, roughness: 0.92 })
  const tunnelLight = new T.MeshBasicMaterial({ color: 0xfef08a })
  const viaduct = new T.MeshStandardMaterial({ map: concreteDiff, normalMap: concreteNor, roughnessMap: concreteRough, color: 0xc8d0da, roughness: 0.85 })
  const truss = new T.MeshStandardMaterial({ map: metalDiff, normalMap: metalNor, roughnessMap: metalRough, color: 0x8090a4, metalness: 0.62, roughness: 0.36 })
  const terrain = new T.MeshStandardMaterial({ map: terrainTex, roughness: 0.95 })
  const hillNear = new T.MeshStandardMaterial({ color: 0x3d6e43, roughness: 0.92 })
  const hillFar = new T.MeshStandardMaterial({ color: 0x5c7c8e, roughness: 0.95 })
  const building = new T.MeshStandardMaterial({ map: facadeTex, roughness: 0.48, metalness: 0.18 })
  const treeTrunk = new T.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.95 })
  const treeLeaf = new T.MeshStandardMaterial({ color: 0x2f6b36, roughness: 0.88 })
  const water = new T.MeshPhysicalMaterial({ color: 0x256396, roughness: 0.15, metalness: 0.2, clearcoat: 0.9 })

  const mats = [
    slab, rail, mast, wire, barrierLower, barrierGlass, tunnelWall, tunnelLight,
    viaduct, truss, terrain, hillNear, hillFar, building, treeTrunk, treeLeaf, water,
  ]
  const texs = [
    slabTex, terrainTex, concreteDiff, concreteNor, concreteRough,
    tunnelDiff, tunnelNor, tunnelRough, metalDiff, metalNor, metalRough, facadeTex,
  ]

  return {
    slab, rail, mast, wire, barrierLower, barrierGlass, tunnelWall, tunnelLight,
    viaduct, truss, terrain, hillNear, hillFar, building, treeTrunk, treeLeaf, water,
    dispose: () => {
      mats.forEach((m) => m.dispose())
      texs.forEach((t) => t.dispose())
    },
  }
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
  const wireGeo = new T.BoxGeometry(0.045, 0.045, SUB_LEN + 0.35)
  const barrierLowGeo = new T.BoxGeometry(0.24, 1.05, SUB_LEN + 0.35)
  const barrierTopGeo = new T.BoxGeometry(0.08, 1.25, SUB_LEN + 0.35)
  const tunnelSideGeo = new T.BoxGeometry(0.6, 7.6, SUB_LEN + 0.4)
  const tunnelRoofGeo = new T.BoxGeometry(12.4, 0.65, SUB_LEN + 0.4)
  const pierGeo = new T.BoxGeometry(4.4, 18, 2.5)
  const trussColGeo = new T.BoxGeometry(0.45, 7.2, 0.45)
  const trussTopGeo = new T.BoxGeometry(11.8, 0.55, 0.55)
  const mastPoleGeo = new T.BoxGeometry(0.22, 6.8, 0.22)
  const mastArmGeo = new T.BoxGeometry(10.8, 0.16, 0.16)

  const euler = new T.Euler(0, 0, 0, 'YXZ')

  for (let s = 0; s < subCount; s++) {
    const midD = startD + (s + 0.5) * SUB_LEN
    if (midD < -300 || midD > course.length + 300) continue
    const f = course.frame(midD)
    const env: EnvType = course.envAt(midD)

    const seg = new T.Group()
    seg.position.set(f.x, f.y, f.z)
    euler.set(f.pitch, f.yaw, 0)
    seg.quaternion.setFromEuler(euler)

    // 1) Textured concrete HSR slab trackbed
    const slab = new T.Mesh(slabGeo, mats.slab)
    slab.position.set(-TRACK_SEP / 2, -0.22, 0)
    seg.add(slab)

    // 2) Gleaming steel rails + 25 kV catenary contact wire
    for (const trackX of [0, -TRACK_SEP]) {
      for (const rx of [-0.7175, 0.7175]) {
        const rail = new T.Mesh(railGeo, mats.rail)
        rail.position.set(trackX + rx, 0.06, 0)
        seg.add(rail)
      }
      const wire = new T.Mesh(wireGeo, mats.wire)
      wire.position.set(trackX, course.train.wireHeight, 0)
      seg.add(wire)
    }

    // 3) Silver H-beam catenary portal masts every 48 m
    if (s % 2 === 0 && env !== 'tunnel') {
      for (const mx of [2.75, -TRACK_SEP - 2.75]) {
        const pole = new T.Mesh(mastPoleGeo, mats.mast)
        pole.position.set(mx, 3.25, 0)
        seg.add(pole)
      }
      const arm = new T.Mesh(mastArmGeo, mats.mast)
      arm.position.set(-TRACK_SEP / 2, 5.75, 0)
      seg.add(arm)
    }

    // 4) Environment-specific structures
    if (env === 'tunnel') {
      const leftW = new T.Mesh(tunnelSideGeo, mats.tunnelWall)
      leftW.position.set(-TRACK_SEP - 3.3, 3.6, 0)
      seg.add(leftW)
      const rightW = new T.Mesh(tunnelSideGeo, mats.tunnelWall)
      rightW.position.set(3.3, 3.6, 0)
      seg.add(rightW)
      const roof = new T.Mesh(tunnelRoofGeo, mats.tunnelWall)
      roof.position.set(-TRACK_SEP / 2, 7.2, 0)
      seg.add(roof)

      const lamp = new T.Mesh(new T.BoxGeometry(0.18, 0.14, 1.8), mats.tunnelLight)
      lamp.position.set(2.82, 3.5, 0)
      seg.add(lamp)
    } else if (env === 'viaduct' || env === 'bridge') {
      for (const bx of [2.95, -TRACK_SEP - 2.95]) {
        const low = new T.Mesh(barrierLowGeo, mats.barrierLower)
        low.position.set(bx, 0.5, 0)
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
          seg.add(col)
        }
        const top = new T.Mesh(trussTopGeo, mats.truss)
        top.position.set(-TRACK_SEP / 2, 7.2, 0)
        seg.add(top)
        const river = new T.Mesh(new T.PlaneGeometry(360, SUB_LEN + 2), mats.water)
        river.rotation.x = -Math.PI / 2
        river.position.set(-TRACK_SEP / 2, -11.5, 0)
        seg.add(river)
      }
    } else {
      // Open HSR corridor with semi-transparent acoustic sound barriers (scenery stays visible!)
      for (const bx of [3.1, -TRACK_SEP - 3.1]) {
        const low = new T.Mesh(barrierLowGeo, mats.barrierLower)
        low.position.set(bx, 0.48, 0)
        seg.add(low)
        const glass = new T.Mesh(barrierTopGeo, mats.barrierGlass)
        glass.position.set(bx, 1.6, 0)
        seg.add(glass)
      }
    }

    // 5) Rich Korean urban skyline (near stations/Seoul) & countryside mountains + trees
    if (env !== 'tunnel' && s === 2) {
      const groundY = env === 'viaduct' || env === 'bridge' ? -13 : -0.55
      const ground = new T.Mesh(new T.PlaneGeometry(760, CHUNK_LEN + 12), mats.terrain)
      ground.rotation.x = -Math.PI / 2
      ground.position.set(-TRACK_SEP / 2, groundY, 0)
      seg.add(ground)

      // Check if we are in urban corridor (Seoul~Geumcheon < 16km or near any station within 2.5km)
      const nearStation = course.stations.some((st) => Math.abs(midD - st.d) < 2600)
      const isUrban = midD < 16500 || nearStation
      const seed = Math.abs(Math.sin(chunkIndex * 12.9898) * 43758.5453) % 1

      if (isUrban) {
        // Clusters of Korean apartment blocks & modern office towers along both sides
        for (const side of [-1, 1]) {
          for (let b = 0; b < 3; b++) {
            const hSeed = Math.abs(Math.sin((chunkIndex * 7 + b * 19 + side * 3) * 12.34))
            const bh = 22 + hSeed * 52
            const bw = 14 + (hSeed * 18) % 16
            const bd = 16 + (hSeed * 22) % 20
            const bx = side * (32 + b * 28 + hSeed * 18) - (side < 0 ? TRACK_SEP : 0)
            const bz = (b - 1) * 34 + (hSeed - 0.5) * 14
            const tower = new T.Mesh(new T.BoxGeometry(bw, bh, bd), mats.building)
            tower.position.set(bx, groundY + bh / 2, bz)
            seg.add(tower)
          }
        }
      } else {
        // Countryside: roadside trees + layered Korean green/blue mountain ridges
        for (const side of [-1, 1]) {
          for (let t = 0; t < 3; t++) {
            const tz = (t - 1) * 36
            const tx = side * (16 + ((seed * 29 + t * 7) % 18)) - (side < 0 ? TRACK_SEP : 0)
            const trunk = new T.Mesh(new T.CylinderGeometry(0.22, 0.3, 2.8, 6), mats.treeTrunk)
            trunk.position.set(tx, groundY + 1.4, tz)
            seg.add(trunk)
            const crown = new T.Mesh(new T.ConeGeometry(2.4, 5.4, 7), mats.treeLeaf)
            crown.position.set(tx, groundY + 4.8, tz)
            seg.add(crown)
          }

          // Near green hill
          const nearH = 26 + ((seed * 53 + (side > 0 ? 13 : 0)) % 42)
          const nearW = 85 + ((seed * 71) % 65)
          const nearHill = new T.Mesh(new T.ConeGeometry(nearW, nearH, 7), mats.hillNear)
          nearHill.position.set(side * (130 + seed * 60), groundY + nearH * 0.42, 0)
          seg.add(nearHill)

          // Distant misty blue mountain ridge
          const farH = 65 + ((seed * 89 + (side > 0 ? 23 : 0)) % 75)
          const farW = 190 + ((seed * 97) % 90)
          const farHill = new T.Mesh(new T.ConeGeometry(farW, farH, 8), mats.hillFar)
          farHill.position.set(side * (310 + seed * 90), groundY + farH * 0.42, 20)
          seg.add(farHill)
        }
      }
    }

    group.add(seg)
  }

  return group
}
