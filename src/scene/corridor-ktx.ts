import * as T from 'three'
import type { Course } from '../course.ts'
import type { EnvType } from '../lines.ts'

export const CHUNK_LEN = 120 // meters per streamed track chunk
const TRACK_SEP = 4.8 // double-track center-to-center spacing (m)
const SUB_LEN = 24 // 5 segments per 120 m chunk

// Shared materials across all streamed chunks (zero per-chunk shader compilation)
export interface CorridorMaterials {
  slab: T.MeshStandardMaterial
  rail: T.MeshStandardMaterial
  sleeper: T.MeshStandardMaterial
  mast: T.MeshStandardMaterial
  wire: T.MeshBasicMaterial
  barrier: T.MeshStandardMaterial
  tunnelWall: T.MeshStandardMaterial
  tunnelLight: T.MeshBasicMaterial
  viaduct: T.MeshStandardMaterial
  truss: T.MeshStandardMaterial
  terrain: T.MeshStandardMaterial
  hill: T.MeshStandardMaterial
  water: T.MeshStandardMaterial
  dispose: () => void
}

export function createCorridorMaterials(): CorridorMaterials {
  const slab = new T.MeshStandardMaterial({ color: 0x7c8591, roughness: 0.9 })
  const rail = new T.MeshStandardMaterial({ color: 0xb8c4d0, metalness: 0.78, roughness: 0.28 })
  const sleeper = new T.MeshStandardMaterial({ color: 0x4f5660, roughness: 0.92 })
  const mast = new T.MeshStandardMaterial({ color: 0x475569, metalness: 0.6, roughness: 0.4 })
  const wire = new T.MeshBasicMaterial({ color: 0x1e293b })
  const barrier = new T.MeshStandardMaterial({ color: 0x64748b, roughness: 0.65, metalness: 0.2 })
  const tunnelWall = new T.MeshStandardMaterial({ color: 0x222933, roughness: 0.95 })
  const tunnelLight = new T.MeshBasicMaterial({ color: 0xfde68a })
  const viaduct = new T.MeshStandardMaterial({ color: 0x8b95a3, roughness: 0.85 })
  const truss = new T.MeshStandardMaterial({ color: 0x334155, metalness: 0.68, roughness: 0.35 })
  const terrain = new T.MeshStandardMaterial({ color: 0x36593a, roughness: 0.96 })
  const hill = new T.MeshStandardMaterial({ color: 0x2c4b36, roughness: 0.95 })
  const water = new T.MeshStandardMaterial({ color: 0x1d4e78, roughness: 0.2, metalness: 0.35 })

  const all = [slab, rail, sleeper, mast, wire, barrier, tunnelWall, tunnelLight, viaduct, truss, terrain, hill, water]
  return {
    slab, rail, sleeper, mast, wire, barrier, tunnelWall, tunnelLight, viaduct, truss, terrain, hill, water,
    dispose: () => all.forEach((m) => m.dispose()),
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

  const slabGeo = new T.BoxGeometry(10.6, 0.42, SUB_LEN + 0.35)
  const railGeo = new T.BoxGeometry(0.11, 0.16, SUB_LEN + 0.35)
  const wireGeo = new T.BoxGeometry(0.05, 0.05, SUB_LEN + 0.35)
  const barrierGeo = new T.BoxGeometry(0.24, 2.1, SUB_LEN + 0.35)
  const tunnelSideGeo = new T.BoxGeometry(0.55, 7.6, SUB_LEN + 0.4)
  const tunnelRoofGeo = new T.BoxGeometry(12.2, 0.65, SUB_LEN + 0.4)
  const pierGeo = new T.BoxGeometry(4.2, 18, 2.4)
  const trussColGeo = new T.BoxGeometry(0.45, 7.2, 0.45)
  const trussTopGeo = new T.BoxGeometry(11.6, 0.55, 0.55)
  const mastPoleGeo = new T.BoxGeometry(0.22, 6.8, 0.22)
  const mastArmGeo = new T.BoxGeometry(10.8, 0.18, 0.18)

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

    // 1) Concrete slab trackbed (covers both main track at X=0 and opposing track at X=-4.8)
    const slab = new T.Mesh(slabGeo, mats.slab)
    slab.position.set(-TRACK_SEP / 2, -0.22, 0)
    seg.add(slab)

    // 2) Twin steel rails for both tracks (1.435m standard gauge)
    for (const trackX of [0, -TRACK_SEP]) {
      for (const rx of [-0.7175, 0.7175]) {
        const rail = new T.Mesh(railGeo, mats.rail)
        rail.position.set(trackX + rx, 0.06, 0)
        seg.add(rail)
      }
      // Overhead 25 kV AC contact wire
      const wire = new T.Mesh(wireGeo, mats.wire)
      wire.position.set(trackX, course.train.wireHeight, 0)
      seg.add(wire)
    }

    // 3) Catenary portal mast every 48 m (every 2nd subsegment)
    if (s % 2 === 0 && env !== 'tunnel') {
      for (const mx of [2.6, -TRACK_SEP - 2.6]) {
        const pole = new T.Mesh(mastPoleGeo, mats.mast)
        pole.position.set(mx, 3.2, 0)
        seg.add(pole)
      }
      const arm = new T.Mesh(mastArmGeo, mats.mast)
      arm.position.set(-TRACK_SEP / 2, 5.7, 0)
      seg.add(arm)
    }

    // 4) Environment-specific HSR infrastructure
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

      // Periodic tunnel safety LED strip (every 24m)
      const lamp = new T.Mesh(new T.BoxGeometry(0.18, 0.14, 1.4), mats.tunnelLight)
      lamp.position.set(2.85, 3.4, 0)
      seg.add(lamp)
    } else if (env === 'viaduct' || env === 'bridge') {
      // Acoustic noise barrier / parapet along viaduct
      for (const bx of [2.9, -TRACK_SEP - 2.9]) {
        const wall = new T.Mesh(barrierGeo, mats.barrier)
        wall.position.set(bx, 0.9, 0)
        seg.add(wall)
      }
      // Concrete support piers every 48 m
      if (s % 2 === 0) {
        const pier = new T.Mesh(pierGeo, mats.viaduct)
        pier.position.set(-TRACK_SEP / 2, -9.4, 0)
        seg.add(pier)
      }
      // Steel truss portal frames on major bridges (Han River Iron Bridge, Anseongcheon)
      if (env === 'bridge') {
        for (const bx of [2.9, -TRACK_SEP - 2.9]) {
          const col = new T.Mesh(trussColGeo, mats.truss)
          col.position.set(bx, 3.6, 0)
          seg.add(col)
        }
        const top = new T.Mesh(trussTopGeo, mats.truss)
        top.position.set(-TRACK_SEP / 2, 7.2, 0)
        seg.add(top)
        // River surface underneath bridge
        const river = new T.Mesh(new T.PlaneGeometry(240, SUB_LEN + 1), mats.water)
        river.rotation.x = -Math.PI / 2
        river.position.set(-TRACK_SEP / 2, -11.5, 0)
        seg.add(river)
      }
    } else {
      // Open HSR corridor: noise barriers + rolling Korean terrain
      for (const bx of [3.0, -TRACK_SEP - 3.0]) {
        const wall = new T.Mesh(barrierGeo, mats.barrier)
        wall.position.set(bx, 0.8, 0)
        seg.add(wall)
      }
    }

    // 5) Distant ground & hills for non-tunnel sections (once per chunk at s === 2)
    if (env !== 'tunnel' && s === 2) {
      const groundY = env === 'viaduct' || env === 'bridge' ? -13 : -0.6
      const ground = new T.Mesh(new T.PlaneGeometry(520, CHUNK_LEN + 8), mats.terrain)
      ground.rotation.x = -Math.PI / 2
      ground.position.set(-TRACK_SEP / 2, groundY, 0)
      seg.add(ground)

      // Deterministic procedural hills on left and right horizons
      const seed = Math.abs(Math.sin(chunkIndex * 12.9898) * 43758.5453) % 1
      for (const side of [-1, 1]) {
        const hillH = 18 + ((seed * 47 + (side > 0 ? 11 : 0)) % 38)
        const hillW = 70 + ((seed * 91) % 60)
        const hill = new T.Mesh(new T.ConeGeometry(hillW, hillH, 6), mats.hill)
        hill.position.set(side * (120 + seed * 85), groundY + hillH * 0.42, 0)
        seg.add(hill)
      }
    }

    group.add(seg)
  }

  return group
}
