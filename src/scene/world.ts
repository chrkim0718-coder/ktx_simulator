import * as T from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import type { Course } from '../course.ts'
import type { Simulation } from '../simulation.ts'
import { clamp, mix } from '../lines.ts'
import { createKtxTrain, type KtxTrainModel } from '../train/ktx-model.ts'
import { buildCorridorChunk, CHUNK_LEN, createCorridorMaterials, type CorridorMaterials } from './corridor-ktx.ts'
import { buildKtxStation } from './station-ktx.ts'
import { buildSeoulLandmarks } from './landmarks-seoul.ts'
import { HdriSkyManager, SKY_PALETTES } from './sky.ts'

export type CameraMode = 'cab' | 'passenger' | 'window' | 'exterior' | 'front'
export type TimePreset = 'day' | 'sunset' | 'night'
export type WeatherPreset = 'clear' | 'rain'

export class KtxWorld {
  readonly renderer: T.WebGLRenderer
  readonly composer: EffectComposer
  readonly bloomPass: UnrealBloomPass
  readonly scene = new T.Scene()
  readonly camera = new T.PerspectiveCamera(65, 16 / 9, 0.08, 3400)
  readonly train: KtxTrainModel
  readonly course: Course
  readonly sim: Simulation

  cameraMode: CameraMode = 'cab'
  timePreset: TimePreset = 'day'
  weather: WeatherPreset = 'clear'
  lookYaw = 0
  lookPitch = 0

  private readonly sky = new HdriSkyManager()
  private readonly mats: CorridorMaterials
  private readonly chunks = new Map<number, T.Group>()
  private readonly stations = new Map<number, T.Group>()
  private readonly hemiLight: T.HemisphereLight
  private readonly sunLight: T.DirectionalLight
  private readonly sunTarget = new T.Object3D()
  private readonly fog: T.FogExp2
  private readonly skyFogColor = new T.Color()
  private readonly tunnelColor = new T.Color(0x070d16)
  private readonly opposingTrain: T.Group
  private readonly highwayCars: { mesh: T.Group; d: number; laneX: number; speedMs: number }[] = []
  private readonly rainPoints: T.Points
  private opposingD = 1200
  private eyeOutside = 1
  private lastChunkCenter = -9999
  private startMs = performance.now()
  private closed = false

  constructor(canvas: HTMLCanvasElement, sim: Simulation) {
    this.sim = sim
    this.course = sim.course

    this.renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    this.renderer.toneMapping = T.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = SKY_PALETTES.day.exposure
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = T.PCFSoftShadowMap

    const p = SKY_PALETTES.day
    this.fog = new T.FogExp2(p.fog, 0.00044)
    this.scene.fog = this.fog

    this.hemiLight = new T.HemisphereLight(p.ambientSky, p.ambientGround, p.ambientInt)
    this.sunLight = new T.DirectionalLight(p.sunColor, p.sunInt)
    this.sunLight.castShadow = true
    this.sunLight.shadow.mapSize.set(1024, 1024)
    this.sunLight.shadow.camera.near = 10
    this.sunLight.shadow.camera.far = 360
    const sc = 95
    this.sunLight.shadow.camera.left = -sc
    this.sunLight.shadow.camera.right = sc
    this.sunLight.shadow.camera.top = sc
    this.sunLight.shadow.camera.bottom = -sc
    this.sunLight.shadow.bias = -0.0006
    this.sunLight.target = this.sunTarget
    this.scene.add(this.hemiLight, this.sunLight, this.sunTarget)

    // Post-processing pipeline (subtle Running Train UE5-style sunlit bloom)
    this.composer = new EffectComposer(this.renderer)
    this.composer.addPass(new RenderPass(this.scene, this.camera))
    this.bloomPass = new UnrealBloomPass(
      new T.Vector2(window.innerWidth, window.innerHeight),
      0.14, // refined filmic bloom strength
      0.42, // tight radius
      1.35  // high HDR threshold so sunlit white surfaces never wash out
    )
    this.composer.addPass(this.bloomPass)
    this.composer.addPass(new OutputPass())

    this.mats = createCorridorMaterials()
    this.train = createKtxTrain(this.course.train)
    this.scene.add(this.train.root)

    this.opposingTrain = this.buildOpposingTrain()
    this.scene.add(this.opposingTrain)

    // Parallel Gyeongbu Expressway moving car traffic (inspired by kuris/fableflight/src/cars.rs)
    this.initHighwayTraffic()

    // Dynamic 3D rain streaks around camera
    this.rainPoints = this.buildRainSystem()
    this.rainPoints.visible = false
    this.scene.add(this.rainPoints)

    for (const st of this.course.stations) {
      const mesh = buildKtxStation(this.course, st)
      this.stations.set(st.index, mesh)
      this.scene.add(mesh)
    }

    // Iconic Seoul skyline landmarks (N Seoul Tower, 63 Building, Parc1, IFC, Lotte World Tower)
    this.scene.add(buildSeoulLandmarks())

    this.applyLighting('day')
    this.setCameraMode('cab')
    this.resize()
    this.updateChunks(sim.position)
  }

  private buildRainSystem(): T.Points {
    const count = 1400
    const positions = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 44
      positions[i * 3 + 1] = Math.random() * 24 - 4
      positions[i * 3 + 2] = (Math.random() - 0.5) * 60
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.BufferAttribute(positions, 3))
    const mat = new T.PointsMaterial({
      color: 0xdbeafe,
      size: 0.14,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    })
    return new T.Points(geo, mat)
  }

  private buildOpposingTrain(): T.Group {
    const g = new T.Group()
    const body = new T.MeshStandardMaterial({ color: 0xeef3f8, roughness: 0.2, metalness: 0.2 })
    const blue = new T.MeshStandardMaterial({ color: 0x0052a4, roughness: 0.25 })
    const win = new T.MeshStandardMaterial({ color: 0x162942, roughness: 0.12, metalness: 0.4 })
    const lamp = new T.MeshBasicMaterial({ color: 0xffffff })

    const hull = new T.Mesh(new T.BoxGeometry(2.95, 2.35, 196), body)
    hull.position.set(-4.8, 2.42, 0)
    hull.castShadow = true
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

  private initHighwayTraffic() {
    const colors = [0xe2e8f0, 0x1e293b, 0x3b82f6, 0x94a3b8, 0xdc2626, 0xf8fafc]
    const headMat = new T.MeshBasicMaterial({ color: 0xfef9c3 })
    const tailMat = new T.MeshBasicMaterial({ color: 0xef4444 })
    const cabinMat = new T.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.2, metalness: 0.5 })

    for (let i = 0; i < 12; i++) {
      const car = new T.Group()
      const bodyMat = new T.MeshStandardMaterial({ color: colors[i % colors.length], roughness: 0.3, metalness: 0.4 })
      const body = new T.Mesh(new T.BoxGeometry(1.85, 0.72, 4.4), bodyMat)
      body.position.y = 0.56
      car.add(body)
      const top = new T.Mesh(new T.BoxGeometry(1.55, 0.58, 2.2), cabinMat)
      top.position.set(0, 1.16, 0.1)
      car.add(top)
      const hl = new T.Mesh(new T.BoxGeometry(1.5, 0.16, 0.08), headMat)
      hl.position.set(0, 0.62, -2.22)
      car.add(hl)
      const tl = new T.Mesh(new T.BoxGeometry(1.5, 0.16, 0.08), tailMat)
      tl.position.set(0, 0.62, 2.22)
      car.add(tl)

      const forward = i % 2 === 0
      const laneX = forward ? 18 + (i % 3) * 3.8 : 29 + (i % 2) * 3.8
      const speedMs = forward ? 26 + (i % 4) * 2.5 : -(27 + (i % 3) * 2.5)
      this.scene.add(car)
      this.highwayCars.push({ mesh: car, d: this.sim.position + (i - 2) * 140, laneX, speedMs })
    }
  }

  applyLighting(preset: TimePreset) {
    this.timePreset = preset
    const p = SKY_PALETTES[preset]
    this.skyFogColor.setHex(p.fog)
    this.hemiLight.color.setHex(p.ambientSky)
    this.hemiLight.groundColor.setHex(p.ambientGround)
    this.sunLight.color.setHex(p.sunColor)
    this.renderer.toneMappingExposure = p.exposure
    this.sky.applyPreset(preset, this.renderer, this.scene)
  }

  setWeather(w: WeatherPreset) {
    this.weather = w
    this.rainPoints.visible = w === 'rain'
    // Wet rails gleam brighter in rain!
    this.mats.rail.roughness = w === 'rain' ? 0.08 : 0.16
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
    this.composer.setSize(w, h)
    this.bloomPass.setSize(w, h)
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
    const nowSec = (performance.now() - this.startMs) * 0.001
    const pos = this.sim.position
    const speedKmh = this.sim.velocityKmh
    const inTunnel = this.course.isTunnel(pos + this.course.halfTrain)

    this.updateChunks(pos)
    this.train.update(
      this.course,
      pos,
      {
        speedKmh,
        permittedKmh: this.sim.atc.permittedKmh,
        nextTargetKmh: this.sim.atc.nextTargetKmh,
        notch: this.sim.notch,
        elapsedSec: this.sim.elapsed,
        raining: this.weather === 'rain' && !inTunnel,
        timeSec: nowSec,
      },
      inTunnel
    )

    // Keep real-time sun shadow frustum centered on the front of the train
    const leadPos = this.train.cars[0].position
    const p = SKY_PALETTES[this.timePreset]
    this.sunTarget.position.copy(leadPos)
    this.sunLight.position.set(
      leadPos.x + p.sunDir[0] * 140,
      leadPos.y + p.sunDir[1] * 140,
      leadPos.z + p.sunDir[2] * 140
    )

    // Opposing KTX streaking past
    this.opposingD -= 1.35
    if (this.opposingD < pos - 1400 || this.opposingD > pos + 4500) {
      this.opposingD = pos + 3200
    }
    const opF = this.course.frame(this.opposingD)
    this.opposingTrain.position.set(opF.x, opF.y, opF.z)
    this.opposingTrain.rotation.order = 'YXZ'
    this.opposingTrain.rotation.set(opF.pitch, opF.yaw, 0)

    // Update parallel highway cars (visible outside tunnels so KTX overtakes highway traffic at 300 km/h!)
    for (const c of this.highwayCars) {
      c.d += c.speedMs * 0.016
      if (c.d < pos - 400) c.d = pos + 1400 + Math.random() * 400
      if (c.d > pos + 1900) c.d = pos - 200
      const env = this.course.envAt(c.d)
      if (env === 'tunnel' || env === 'bridge') {
        c.mesh.visible = false
        continue
      }
      c.mesh.visible = true
      const cf = this.course.frame(c.d)
      const rightX = -cf.dz
      const rightZ = cf.dx
      const groundOff = env === 'viaduct' ? -13 : -0.55
      c.mesh.position.set(cf.x + rightX * c.laneX, cf.y + groundOff, cf.z + rightZ * c.laneX)
      c.mesh.rotation.order = 'YXZ'
      c.mesh.rotation.set(0, cf.yaw + (c.speedMs < 0 ? Math.PI : 0), 0)
    }

    // Smooth tunnel eye adaptation + rain mist density
    const targetOut = inTunnel ? 0 : 1
    this.eyeOutside += (targetOut - this.eyeOutside) * 0.14
    this.sky.setTunnelMode(inTunnel, this.scene)
    this.fog.color.copy(this.tunnelColor).lerp(this.skyFogColor, this.eyeOutside)
    const baseFog = this.weather === 'rain' ? 0.0011 : this.timePreset === 'night' ? 0.00085 : 0.00038
    this.fog.density = mix(0.0022, baseFog, this.eyeOutside)
    this.hemiLight.intensity = mix(0.32, p.ambientInt * (this.weather === 'rain' ? 0.78 : 1), this.eyeOutside)
    this.sunLight.intensity = mix(0.06, p.sunInt * (this.weather === 'rain' ? 0.55 : 1), this.eyeOutside)

    this.updateCamera(nowSec, speedKmh)

    // Update falling rain streaks around camera
    if (this.weather === 'rain' && !inTunnel) {
      this.rainPoints.visible = true
      this.rainPoints.position.copy(this.camera.position)
      const attr = this.rainPoints.geometry.attributes.position as T.BufferAttribute
      for (let i = 0; i < attr.count; i++) {
        let y = attr.getY(i) - 0.55
        if (y < -6) y = 18
        attr.setY(i, y)
      }
      attr.needsUpdate = true
    } else {
      this.rainPoints.visible = false
    }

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

    this.composer.render()
  }

  private updateCamera(nowSec: number, speedKmh: number) {
    const spec = this.course.train
    const leadCar = this.train.cars[0]
    const coach1 = this.train.cars[1]
    const localPos = new T.Vector3()
    const localTarget = new T.Vector3()

    // Subtle Running Train style rail-joint & suspension head-bob proportional to speed
    const vAmp = clamp(speedKmh / 300, 0, 1)
    const bobY = Math.sin(nowSec * (8 + vAmp * 16)) * 0.008 * vAmp
    const swayX = Math.sin(nowSec * (3.1 + vAmp * 5)) * 0.011 * vAmp

    if (this.cameraMode === 'cab') {
      localPos.set(swayX, spec.floorHeight + 1.60 + bobY, -spec.powerCarLength / 2 + 4.62)
      localTarget.set(
        Math.sin(this.lookYaw) * 20,
        spec.floorHeight + 1.18 + Math.sin(this.lookPitch) * 10,
        -spec.powerCarLength / 2 - 42
      )
      leadCar.localToWorld(localPos)
      leadCar.localToWorld(localTarget)
    } else if (this.cameraMode === 'front') {
      localPos.set(swayX * 0.6, spec.floorHeight + 1.48 + bobY * 0.6, -spec.powerCarLength / 2 - 0.35)
      localTarget.set(
        Math.sin(this.lookYaw) * 20,
        spec.floorHeight + 1.22 + Math.sin(this.lookPitch) * 10,
        -spec.powerCarLength / 2 - 50
      )
      leadCar.localToWorld(localPos)
      leadCar.localToWorld(localTarget)
    } else if (this.cameraMode === 'passenger') {
      localPos.set(swayX * 0.8, spec.floorHeight + 1.48 + bobY, 4.2)
      localTarget.set(
        Math.sin(this.lookYaw) * 10,
        spec.floorHeight + 1.32 + Math.sin(this.lookPitch) * 6,
        -12
      )
      coach1.localToWorld(localPos)
      coach1.localToWorld(localTarget)
    } else if (this.cameraMode === 'window') {
      localPos.set(0.95, spec.floorHeight + 1.36 + bobY, 0.0)
      localTarget.set(
        22,
        spec.floorHeight + 1.25 + Math.sin(this.lookPitch) * 8,
        -8 + Math.sin(this.lookYaw) * 16
      )
      coach1.localToWorld(localPos)
      coach1.localToWorld(localTarget)
    } else {
      // Dramatic railfan 3/4 exterior angle showcasing sculpted lofted KTX-Sancheon nose & livery
      const orbit = 0.56 + this.lookYaw
      const dist = 21
      localPos.set(
        Math.sin(orbit) * dist,
        4.6 + this.lookPitch * 8,
        -spec.powerCarLength / 2 - Math.cos(orbit) * dist
      )
      localTarget.set(0, 2.2, -2)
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
    this.rainPoints.geometry.dispose()
    ;(this.rainPoints.material as T.Material).dispose()
    this.composer.dispose()
    this.renderer.dispose()
  }
}
