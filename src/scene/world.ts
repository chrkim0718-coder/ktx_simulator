import * as T from 'three'
import type { Course } from '../course.ts'
import type { Simulation } from '../simulation.ts'
import { clamp, mix } from '../lines.ts'
import { createKtxTrain, type KtxTrainModel } from '../train/ktx-model.ts'
import { buildCorridorChunk, CHUNK_LEN, createCorridorMaterials, type CorridorMaterials } from './corridor-ktx.ts'
import { buildKtxStation } from './station-ktx.ts'
import { SKY_PALETTES, SkyDome } from './sky.ts'

export type CameraMode = 'cab' | 'passenger' | 'window' | 'exterior' | 'front'
export type TimePreset = 'day' | 'sunset' | 'night'

export class KtxWorld {
  readonly renderer: T.WebGLRenderer
  readonly scene = new T.Scene()
  readonly camera = new T.PerspectiveCamera(65, 16 / 9, 0.08, 3400)
  readonly train: KtxTrainModel
  readonly course: Course
  readonly sim: Simulation

  cameraMode: CameraMode = 'cab'
  timePreset: TimePreset = 'day'
  lookYaw = 0
  lookPitch = 0

  private readonly sky: SkyDome
  private readonly mats: CorridorMaterials
  private readonly chunks = new Map<number, T.Group>()
  private readonly stations = new Map<number, T.Group>()
  private readonly hemiLight: T.HemisphereLight
  private readonly sunLight: T.DirectionalLight
  private readonly fog: T.FogExp2
  private readonly skyFogColor = new T.Color()
  private readonly tunnelColor = new T.Color(0x070d16)
  private readonly opposingTrain: T.Group
  private opposingD = 1200
  private eyeOutside = 1
  private lastChunkCenter = -9999
  private closed = false

  constructor(canvas: HTMLCanvasElement, sim: Simulation) {
    this.sim = sim
    this.course = sim.course

    this.renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    this.renderer.toneMapping = T.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.35

    const p = SKY_PALETTES.day
    this.fog = new T.FogExp2(p.fog, 0.00042)
    this.scene.fog = this.fog

    this.sky = new SkyDome()
    this.scene.add(this.sky.mesh)

    this.hemiLight = new T.HemisphereLight(p.ambientSky, p.ambientGround, p.ambientInt)
    this.sunLight = new T.DirectionalLight(p.sunColor, p.sunInt)
    this.sunLight.position.set(p.sunDir[0] * 300, p.sunDir[1] * 300, p.sunDir[2] * 300)
    this.scene.add(this.hemiLight, this.sunLight)

    this.mats = createCorridorMaterials()
    this.train = createKtxTrain(this.course.train)
    this.scene.add(this.train.root)

    // Lightweight opposing KTX-Sancheon streaking past on the adjacent track (-4.8m)
    this.opposingTrain = this.buildOpposingTrain()
    this.scene.add(this.opposingTrain)

    for (const st of this.course.stations) {
      const mesh = buildKtxStation(this.course, st)
      this.stations.set(st.index, mesh)
      this.scene.add(mesh)
    }

    this.applyLighting('day')
    this.setCameraMode('cab')
    this.resize()
    this.updateChunks(sim.position)
  }

  private buildOpposingTrain(): T.Group {
    const g = new T.Group()
    const body = new T.MeshStandardMaterial({ color: 0xeef3f8, roughness: 0.25, metalness: 0.2 })
    const blue = new T.MeshStandardMaterial({ color: 0x0052a4, roughness: 0.3 })
    const win = new T.MeshStandardMaterial({ color: 0x162942, roughness: 0.15, metalness: 0.4 })
    const lamp = new T.MeshBasicMaterial({ color: 0xffffff })

    const hull = new T.Mesh(new T.BoxGeometry(2.95, 2.35, 196), body)
    hull.position.set(-4.8, 2.42, 0)
    g.add(hull)
    const stripe = new T.Mesh(new T.BoxGeometry(3.0, 0.5, 196), blue)
    stripe.position.set(-4.8, 1.62, 0)
    g.add(stripe)
    const band = new T.Mesh(new T.BoxGeometry(2.98, 0.8, 180), win)
    band.position.set(-4.8, 2.68, 0)
    g.add(band)
    const head = new T.Mesh(new T.BoxGeometry(2.2, 0.26, 0.4), lamp)
    head.position.set(-4.8, 1.65, 98.1)
    g.add(head)
    return g
  }

  applyLighting(preset: TimePreset) {
    this.timePreset = preset
    const p = SKY_PALETTES[preset]
    this.skyFogColor.setHex(p.fog)
    this.hemiLight.color.setHex(p.ambientSky)
    this.hemiLight.groundColor.setHex(p.ambientGround)
    this.sunLight.color.setHex(p.sunColor)
    this.sunLight.position.set(p.sunDir[0] * 300, p.sunDir[1] * 300, p.sunDir[2] * 300)
    this.sky.applyPreset(preset, this.renderer, this.scene)
  }

  setCameraMode(mode: CameraMode) {
    this.cameraMode = mode
    this.lookYaw = 0
    this.lookPitch = 0
    this.train.setCabMode(mode === 'cab')
  }

  nudgeLook(dx: number, dy: number) {
    this.lookYaw = clamp(this.lookYaw - dx * 0.004, -1.4, 1.4)
    this.lookPitch = clamp(this.lookPitch - dy * 0.003, -0.5, 0.5)
  }

  resize() {
    const w = Math.max(1, window.innerWidth)
    const h = Math.max(1, window.innerHeight)
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
  }

  private updateChunks(pos: number) {
    const center = Math.floor(pos / CHUNK_LEN)
    if (center === this.lastChunkCenter) return
    this.lastChunkCenter = center

    const minChunk = center - 4
    const maxChunk = center + 18

    for (const [idx, grp] of this.chunks.entries()) {
      if (idx < minChunk || idx > maxChunk) {
        this.scene.remove(grp)
        grp.traverse((o) => {
          if (o instanceof T.Mesh) o.geometry.dispose()
        })
        this.chunks.delete(idx)
      }
    }

    for (let idx = minChunk; idx <= maxChunk; idx++) {
      if (!this.chunks.has(idx)) {
        const grp = buildCorridorChunk(this.course, idx, this.mats)
        this.chunks.set(idx, grp)
        this.scene.add(grp)
      }
    }
  }

  render() {
    if (this.closed) return
    const pos = this.sim.position
    const speedKmh = this.sim.velocityKmh
    const inTunnel = this.course.isTunnel(pos + this.course.halfTrain)

    this.updateChunks(pos)
    this.train.update(this.course, pos, this.sim.notch, this.sim.speed, inTunnel)

    // Move opposing KTX periodically toward our train on the adjacent track
    this.opposingD -= 1.25
    if (this.opposingD < pos - 1400 || this.opposingD > pos + 4500) {
      this.opposingD = pos + 3200
    }
    const opF = this.course.frame(this.opposingD)
    this.opposingTrain.position.set(opF.x, opF.y, opF.z)
    this.opposingTrain.rotation.order = 'YXZ'
    this.opposingTrain.rotation.set(opF.pitch, opF.yaw, 0)

    // Smooth eye adaptation inside tunnels
    const targetOut = inTunnel ? 0 : 1
    this.eyeOutside += (targetOut - this.eyeOutside) * 0.14
    const p = SKY_PALETTES[this.timePreset]
    this.sky.setTunnelFactor(1 - this.eyeOutside)
    this.fog.color.copy(this.tunnelColor).lerp(this.skyFogColor, this.eyeOutside)
    this.fog.density = mix(0.0022, this.timePreset === 'night' ? 0.00085 : 0.00038, this.eyeOutside)
    this.hemiLight.intensity = mix(0.35, p.ambientInt, this.eyeOutside)
    this.sunLight.intensity = mix(0.08, p.sunInt, this.eyeOutside)

    // Keep sky dome centered around camera
    this.updateCamera()
    this.sky.mesh.position.copy(this.camera.position)

    // Dynamic speed-linked FOV
    const speedFrac = clamp(speedKmh / 300, 0, 1)
    const baseFov =
      this.cameraMode === 'cab'
        ? 64
        : this.cameraMode === 'front'
          ? 68
          : this.cameraMode === 'exterior'
            ? 54
            : 62
    const targetFov = baseFov + (this.cameraMode === 'exterior' ? 6 : 11) * speedFrac
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * 0.1
      this.camera.updateProjectionMatrix()
    }

    this.renderer.render(this.scene, this.camera)
  }

  private updateCamera() {
    const spec = this.course.train
    const leadCar = this.train.cars[0]
    const coach1 = this.train.cars[1]
    const localPos = new T.Vector3()
    const localTarget = new T.Vector3()

    if (this.cameraMode === 'cab') {
      // Positioned cleanly at driver eye height looking over the illuminated TCMS/TVM desk & wipers!
      localPos.set(0, spec.floorHeight + 1.68, -spec.powerCarLength / 2 + 4.42)
      localTarget.set(
        Math.sin(this.lookYaw) * 20,
        spec.floorHeight + 1.25 + Math.sin(this.lookPitch) * 10,
        -spec.powerCarLength / 2 - 42
      )
      leadCar.localToWorld(localPos)
      leadCar.localToWorld(localTarget)
    } else if (this.cameraMode === 'front') {
      // Clear nose-tip forward view down the rails
      localPos.set(0, spec.floorHeight + 1.48, -spec.powerCarLength / 2 - 0.35)
      localTarget.set(
        Math.sin(this.lookYaw) * 20,
        spec.floorHeight + 1.22 + Math.sin(this.lookPitch) * 10,
        -spec.powerCarLength / 2 - 50
      )
      leadCar.localToWorld(localPos)
      leadCar.localToWorld(localTarget)
    } else if (this.cameraMode === 'passenger') {
      // Inside Car 1 looking forward down the 2+2 KTX economy cabin aisle
      localPos.set(0, spec.floorHeight + 1.48, 4.2)
      localTarget.set(
        Math.sin(this.lookYaw) * 10,
        spec.floorHeight + 1.32 + Math.sin(this.lookPitch) * 6,
        -12
      )
      coach1.localToWorld(localPos)
      coach1.localToWorld(localTarget)
    } else if (this.cameraMode === 'window') {
      // Seated dead-center between two window pillars (z=0.0) for 100% clear panoramic window view
      localPos.set(0.95, spec.floorHeight + 1.36, 0.0)
      localTarget.set(
        22,
        spec.floorHeight + 1.25 + Math.sin(this.lookPitch) * 8,
        -8 + Math.sin(this.lookYaw) * 16
      )
      coach1.localToWorld(localPos)
      coach1.localToWorld(localTarget)
    } else {
      // Exterior aerial 3/4 view showcasing streamlined KTX-Sancheon nose & 10-car consist
      const orbit = 0.52 + this.lookYaw
      const dist = 32
      localPos.set(
        Math.sin(orbit) * dist,
        8.5 + this.lookPitch * 10,
        -spec.powerCarLength / 2 - Math.cos(orbit) * dist
      )
      localTarget.set(0, 2.2, 4)
      leadCar.localToWorld(localPos)
      leadCar.localToWorld(localTarget)
    }

    this.camera.position.copy(localPos)
    this.camera.lookAt(localTarget)
  }

  dispose() {
    this.closed = true
    for (const grp of this.chunks.values()) {
      this.scene.remove(grp)
      grp.traverse((o) => {
        if (o instanceof T.Mesh) o.geometry.dispose()
      })
    }
    this.chunks.clear()
    this.sky.dispose()
    this.mats.dispose()
    this.train.dispose()
    this.renderer.dispose()
  }
}
