import * as T from 'three'
import type { Course } from '../course.ts'
import type { Simulation } from '../simulation.ts'
import { clamp, mix } from '../lines.ts'
import { createKtxTrain, type KtxTrainModel } from '../train/ktx-model.ts'
import { buildCorridorChunk, CHUNK_LEN, createCorridorMaterials, type CorridorMaterials } from './corridor-ktx.ts'
import { buildKtxStation } from './station-ktx.ts'

export type CameraMode = 'cab' | 'passenger' | 'window' | 'exterior' | 'front'
export type TimePreset = 'day' | 'sunset' | 'night'

interface LightingConfig {
  sky: number
  fog: number
  ambientSky: number
  ambientGround: number
  ambientInt: number
  sunColor: number
  sunInt: number
  sunPos: [number, number, number]
}

const LIGHTING: Record<TimePreset, LightingConfig> = {
  day: {
    sky: 0x7db7e8,
    fog: 0x9ec5e6,
    ambientSky: 0xdbeafe,
    ambientGround: 0x4b5d4e,
    ambientInt: 1.05,
    sunColor: 0xfff6e3,
    sunInt: 1.55,
    sunPos: [140, 220, 90],
  },
  sunset: {
    sky: 0xd97a54,
    fog: 0xc26d58,
    ambientSky: 0xfdba74,
    ambientGround: 0x3b2c35,
    ambientInt: 0.85,
    sunColor: 0xff9e57,
    sunInt: 1.45,
    sunPos: [-180, 65, -90],
  },
  night: {
    sky: 0x07101d,
    fog: 0x091322,
    ambientSky: 0x1e3a5f,
    ambientGround: 0x0d141d,
    ambientInt: 0.45,
    sunColor: 0x7ca3d6,
    sunInt: 0.35,
    sunPos: [90, 140, -120],
  },
}

export class KtxWorld {
  readonly renderer: T.WebGLRenderer
  readonly scene = new T.Scene()
  readonly camera = new T.PerspectiveCamera(65, 16 / 9, 0.1, 3200)
  readonly train: KtxTrainModel
  readonly course: Course
  readonly sim: Simulation

  cameraMode: CameraMode = 'cab'
  timePreset: TimePreset = 'day'
  lookYaw = 0
  lookPitch = 0

  private readonly mats: CorridorMaterials
  private readonly chunks = new Map<number, T.Group>()
  private readonly stations = new Map<number, T.Group>()
  private readonly hemiLight: T.HemisphereLight
  private readonly sunLight: T.DirectionalLight
  private readonly fog: T.FogExp2
  private readonly skyColor = new T.Color()
  private readonly tunnelColor = new T.Color(0x060b12)
  private eyeOutside = 1
  private lastChunkCenter = -9999
  private closed = false

  constructor(canvas: HTMLCanvasElement, sim: Simulation) {
    this.sim = sim
    this.course = sim.course

    this.renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    this.renderer.toneMapping = T.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.05

    this.fog = new T.FogExp2(LIGHTING.day.fog, 0.00055)
    this.scene.fog = this.fog
    this.scene.background = new T.Color(LIGHTING.day.sky)

    this.hemiLight = new T.HemisphereLight(LIGHTING.day.ambientSky, LIGHTING.day.ambientGround, LIGHTING.day.ambientInt)
    this.sunLight = new T.DirectionalLight(LIGHTING.day.sunColor, LIGHTING.day.sunInt)
    this.sunLight.position.set(...LIGHTING.day.sunPos)
    this.scene.add(this.hemiLight, this.sunLight)

    this.mats = createCorridorMaterials()
    this.train = createKtxTrain(this.course.train)
    this.scene.add(this.train.root)

    // Build all 4 KTX stations upfront (lightweight static groups)
    for (const st of this.course.stations) {
      const mesh = buildKtxStation(this.course, st)
      this.stations.set(st.index, mesh)
      this.scene.add(mesh)
    }

    this.applyLighting('day')
    this.resize()
    this.updateChunks(sim.position)
  }

  applyLighting(preset: TimePreset) {
    this.timePreset = preset
    const cfg = LIGHTING[preset]
    this.skyColor.setHex(cfg.sky)
    this.hemiLight.color.setHex(cfg.ambientSky)
    this.hemiLight.groundColor.setHex(cfg.ambientGround)
    this.sunLight.color.setHex(cfg.sunColor)
    this.sunLight.position.set(...cfg.sunPos)
  }

  setCameraMode(mode: CameraMode) {
    this.cameraMode = mode
    this.lookYaw = 0
    this.lookPitch = 0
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

    const minChunk = center - 4 // ~480 m behind
    const maxChunk = center + 18 // ~2,160 m ahead (plenty for 300 km/h)

    // Remove out-of-window chunks
    for (const [idx, grp] of this.chunks.entries()) {
      if (idx < minChunk || idx > maxChunk) {
        this.scene.remove(grp)
        grp.traverse((o) => {
          if (o instanceof T.Mesh) o.geometry.dispose()
        })
        this.chunks.delete(idx)
      }
    }

    // Build newly entering chunks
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

    // Smooth eye adaptation when entering/leaving tunnels
    const targetOut = inTunnel ? 0 : 1
    this.eyeOutside += (targetOut - this.eyeOutside) * 0.12
    const cfg = LIGHTING[this.timePreset]
    const bg = this.scene.background as T.Color
    bg.copy(this.tunnelColor).lerp(this.skyColor, this.eyeOutside)
    this.fog.color.copy(bg)
    this.fog.density = mix(0.0024, this.timePreset === 'night' ? 0.00095 : 0.00048, this.eyeOutside)
    this.hemiLight.intensity = mix(0.28, cfg.ambientInt, this.eyeOutside)
    this.sunLight.intensity = mix(0.05, cfg.sunInt, this.eyeOutside)

    // Dynamic speed-linked FOV for visceral 300 km/h high-speed sensation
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

    this.updateCamera()
    this.renderer.render(this.scene, this.camera)
  }

  private updateCamera() {
    const spec = this.course.train
    const leadCar = this.train.cars[0]
    const coach1 = this.train.cars[1]
    const localPos = new T.Vector3()
    const localTarget = new T.Vector3()

    if (this.cameraMode === 'cab') {
      // Inside KTX-Sancheon driver cab looking over console & nose
      localPos.set(0, spec.floorHeight + 1.48, -spec.powerCarLength / 2 + 4.15)
      localTarget.set(Math.sin(this.lookYaw) * 18, spec.floorHeight + 1.2 + Math.sin(this.lookPitch) * 10, -spec.powerCarLength / 2 - 40)
      leadCar.localToWorld(localPos)
      leadCar.localToWorld(localTarget)
    } else if (this.cameraMode === 'front') {
      // Clear nose-tip forward view (no cockpit frame)
      localPos.set(0, spec.floorHeight + 1.35, -spec.powerCarLength / 2 - 0.3)
      localTarget.set(Math.sin(this.lookYaw) * 20, spec.floorHeight + 1.15 + Math.sin(this.lookPitch) * 10, -spec.powerCarLength / 2 - 50)
      leadCar.localToWorld(localPos)
      leadCar.localToWorld(localTarget)
    } else if (this.cameraMode === 'passenger') {
      // Inside Car 1 (2+2 economy cabin aisle)
      localPos.set(0, spec.floorHeight + 1.42, 3.2)
      localTarget.set(Math.sin(this.lookYaw) * 12, spec.floorHeight + 1.28 + Math.sin(this.lookPitch) * 8, -14)
      coach1.localToWorld(localPos)
      coach1.localToWorld(localTarget)
    } else if (this.cameraMode === 'window') {
      // Seated at right-hand window in Car 1 watching high-speed scenery rush by
      localPos.set(0.88, spec.floorHeight + 1.28, 0.5)
      localTarget.set(16, spec.floorHeight + 1.1 + Math.sin(this.lookPitch) * 8, -18 + Math.sin(this.lookYaw) * 16)
      coach1.localToWorld(localPos)
      coach1.localToWorld(localTarget)
    } else {
      // Exterior aerial chase camera showing sleek KTX-Sancheon nose & 10-car consist
      const orbit = 0.48 + this.lookYaw
      const dist = 34
      localPos.set(Math.sin(orbit) * dist, 9.5 + this.lookPitch * 12, -spec.powerCarLength / 2 - Math.cos(orbit) * dist)
      localTarget.set(0, 2.2, 8)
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
    this.mats.dispose()
    this.train.dispose()
    this.renderer.dispose()
  }
}
