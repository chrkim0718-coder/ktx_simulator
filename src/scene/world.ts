import * as T from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import type { Course } from '../course.ts'
import type { Simulation } from '../simulation.ts'
import { clamp, mix } from '../lines.ts'
import { createKtxTrain, createOpposingKtxTrain, type KtxTrainModel, type OpposingKtxModel } from '../train/ktx-model.ts'
import { buildCorridorChunk, CHUNK_LEN, createCorridorMaterials, type CorridorMaterials } from './corridor-ktx.ts'
import { buildKtxStation } from './station-ktx.ts'
import { buildSeoulLandmarks } from './landmarks-seoul.ts'
import { HdriSkyManager, SKY_PALETTES } from './sky.ts'
import { PrecipitationOverlay } from './precipitation.ts'

export type CameraMode = 'cab' | 'passenger' | 'window' | 'exterior' | 'front' | 'trackside' | 'drone'
export type TimePreset = 'day' | 'sunset' | 'night'
export type WeatherPreset = 'clear' | 'rain' | 'snow' | 'storm' | 'thunder' | 'wind'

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
  onPlatform = false
  lookYaw = 0
  lookPitch = 0

  private platformStationIdx = 0
  private platformX = 4.2
  private platformZ = 0

  private readonly sky = new HdriSkyManager()
  private readonly horizonGround: T.Mesh
  private readonly mats: CorridorMaterials
  private readonly chunks = new Map<number, T.Group>()
  private readonly stations = new Map<number, T.Group>()
  private readonly hemiLight: T.HemisphereLight
  private readonly sunLight: T.DirectionalLight
  private readonly sunTarget = new T.Object3D()
  private readonly fog: T.FogExp2
  private readonly skyFogColor = new T.Color()
  private readonly tunnelColor = new T.Color(0x070d16)
  private readonly opposingTrain: OpposingKtxModel
  private readonly highwayCars: { mesh: T.Group; d: number; laneX: number; speedMs: number }[] = []
  private readonly precipitation = new PrecipitationOverlay()
  private lastRenderMs = performance.now()
  private opposingD = 1200
  private tracksideD = 120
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
    this.scene.add(this.sky.mesh)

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
      0.06, // ultra-subtle natural bloom (zero harsh glare)
      0.3,
      1.85
    )
    this.composer.addPass(this.bloomPass)
    this.composer.addPass(new OutputPass())

    this.mats = createCorridorMaterials()
    this.train = createKtxTrain(this.course.train)
    this.scene.add(this.train.root)

    this.opposingTrain = createOpposingKtxTrain(this.course.train)
    this.scene.add(this.opposingTrain.root)

    // Parallel Gyeongbu Expressway moving car traffic (inspired by kuris/fableflight/src/cars.rs)
    this.initHighwayTraffic()

    // Full seoul-line2 GPU 3D precipitation (rain, snow, storm, thunder+lightning, wind + car-envelope culling!)
    this.precipitation.attachScene(this.scene)

    for (const st of this.course.stations) {
      const mesh = buildKtxStation(this.course, st)
      this.stations.set(st.index, mesh)
      this.scene.add(mesh)
    }

    // Iconic Seoul skyline landmarks (N Seoul Tower, 63 Building, Parc1, IFC, Lotte World Tower)
    this.scene.add(buildSeoulLandmarks())

    // Continuous far-horizon ground skirt following the train so chunks NEVER end abruptly against empty sky!
    this.horizonGround = new T.Mesh(
      new T.CircleGeometry(5500, 32),
      new T.MeshStandardMaterial({ color: 0x627364, roughness: 0.98 })
    )
    this.horizonGround.rotation.x = -Math.PI / 2
    this.horizonGround.position.y = -14.5
    this.scene.add(this.horizonGround)

    this.applyLighting('day')
    this.setCameraMode('cab')
    this.resize()
    this.updateChunks(sim.position)
  }

  private initHighwayTraffic() {
    const paintColors = [0xf1f5f9, 0x1e293b, 0x2563eb, 0x64748b, 0xb91c1c, 0xd4d4d8, 0x0f172a]
    const headMat = new T.MeshBasicMaterial({ color: 0xfffbeb })
    const tailMat = new T.MeshBasicMaterial({ color: 0xff2b3d })
    const glassMat = new T.MeshPhysicalMaterial({ color: 0x0f172a, roughness: 0.08, metalness: 0.3, clearcoat: 1.0 })
    const tireMat = new T.MeshStandardMaterial({ color: 0x17191e, roughness: 0.85 })
    const rimMat = new T.MeshStandardMaterial({ color: 0xdbe4ee, metalness: 0.88, roughness: 0.2 })
    const bumperMat = new T.MeshStandardMaterial({ color: 0x1e242c, roughness: 0.6 })

    // Sculpted extruded sedan side-profile (shared geometry)
    const sedanShape = new T.Shape()
    sedanShape.moveTo(-2.3, 0.24)
    sedanShape.lineTo(2.3, 0.24)
    sedanShape.lineTo(2.26, 0.72) // front bumper
    sedanShape.lineTo(1.18, 0.86) // hood
    sedanShape.lineTo(0.45, 1.38) // raked windshield
    sedanShape.lineTo(-0.85, 1.38) // roof
    sedanShape.lineTo(-1.58, 0.92) // rear glass
    sedanShape.lineTo(-2.26, 0.82) // trunk
    sedanShape.closePath()
    const sedanGeo = new T.ExtrudeGeometry(sedanShape, {
      depth: 1.76,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.05,
      bevelSegments: 3,
    })
    sedanGeo.rotateY(Math.PI / 2)
    sedanGeo.translate(-0.88, 0, 0)

    // Sculpted SUV side-profile
    const suvShape = new T.Shape()
    suvShape.moveTo(-2.4, 0.28)
    suvShape.lineTo(2.4, 0.28)
    suvShape.lineTo(2.36, 0.88)
    suvShape.lineTo(1.22, 1.02)
    suvShape.lineTo(0.55, 1.66)
    suvShape.lineTo(-1.95, 1.64)
    suvShape.lineTo(-2.36, 0.98)
    suvShape.closePath()
    const suvGeo = new T.ExtrudeGeometry(suvShape, {
      depth: 1.88,
      bevelEnabled: true,
      bevelThickness: 0.07,
      bevelSize: 0.05,
      bevelSegments: 3,
    })
    suvGeo.rotateY(Math.PI / 2)
    suvGeo.translate(-0.94, 0, 0)

    const plateMat = new T.MeshBasicMaterial({ color: 0xf8fafc })
    const busDestMat = new T.MeshBasicMaterial({ color: 0xfde047 })
    const cargoMat = new T.MeshStandardMaterial({ color: 0xe8edf2, roughness: 0.42, metalness: 0.35 })
    const stripeRedMat = new T.MeshBasicMaterial({ color: 0xdc2626 })
    const tireGeo = new T.CylinderGeometry(0.34, 0.34, 0.24, 14)
    const rimGeo = new T.CylinderGeometry(0.21, 0.21, 0.25, 10)

    for (let i = 0; i < 16; i++) {
      const car = new T.Group()
      const isBus = i % 6 === 0
      const isTruck = !isBus && i % 6 === 3
      const isSuv = !isBus && !isTruck && i % 2 === 1
      const paintMat = new T.MeshPhysicalMaterial({
        color: isBus ? 0x0284c7 : isTruck ? 0xf8fafc : paintColors[i % paintColors.length],
        roughness: 0.18,
        metalness: 0.35,
        clearcoat: 0.85,
      })

      if (isBus) {
        // High-Detail Korean Express Coach Bus (현대 유니버스 / 기아 그랜버드 고속버스 스타일!)
        const busBodyMat = new T.MeshPhysicalMaterial({ color: 0xf8fafc, roughness: 0.16, metalness: 0.22, clearcoat: 0.92 })
        const busBlueMat = new T.MeshPhysicalMaterial({ color: 0x1d4ed8, roughness: 0.18, metalness: 0.28, clearcoat: 0.85 })
        const busRedMat = new T.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.3 })
        const hull = new T.Mesh(new T.BoxGeometry(2.50, 2.86, 11.8), busBodyMat)
        hull.position.y = 1.82
        hull.castShadow = true
        car.add(hull)
        // Curved aerodynamic front upper brow + lower bumper skirt
        const brow = new T.Mesh(new T.BoxGeometry(2.46, 0.42, 0.55), busBlueMat)
        brow.position.set(0, 3.04, -5.82)
        brow.rotation.x = 0.28
        car.add(brow)
        const frontBumper = new T.Mesh(new T.BoxGeometry(2.54, 0.52, 0.32), bumperMat)
        frontBumper.position.set(0, 0.64, -5.90)
        car.add(frontBumper)
        // Signature KOBUS blue-red express livery sweep along sides
        const blueBand = new T.Mesh(new T.BoxGeometry(2.53, 0.46, 11.6), busBlueMat)
        blueBand.position.y = 1.18
        car.add(blueBand)
        const redAccent = new T.Mesh(new T.BoxGeometry(2.54, 0.12, 11.4), busRedMat)
        redAccent.position.y = 1.46
        car.add(redAccent)
        // Panoramic tinted side & wrap-around front windows + crisp dark window pillars
        const sideGlass = new T.Mesh(new T.BoxGeometry(2.53, 1.18, 10.6), glassMat)
        sideGlass.position.set(0, 2.28, 0.1)
        car.add(sideGlass)
        const frontGlass = new T.Mesh(new T.BoxGeometry(2.38, 1.48, 0.10), glassMat)
        frontGlass.position.set(0, 2.18, -5.90)
        frontGlass.rotation.x = 0.12
        car.add(frontGlass)
        for (let pz = -4.2; pz <= 4.4; pz += 1.72) {
          const pillar = new T.Mesh(new T.BoxGeometry(2.55, 1.18, 0.12), bumperMat)
          pillar.position.set(0, 2.28, pz)
          car.add(pillar)
        }
        // Underfloor luggage bay seam dividers
        for (let lz = -2.0; lz <= 2.0; lz += 1.35) {
          const seam = new T.Mesh(new T.BoxGeometry(2.54, 0.72, 0.04), bumperMat)
          seam.position.set(0, 0.78, lz)
          car.add(seam)
        }
        // Sculpted aerodynamic rooftop A/C condenser unit + amber LED route board + license plate
        const acPod = new T.Mesh(new T.BoxGeometry(1.82, 0.34, 4.4), cargoMat)
        acPod.position.set(0, 3.40, 0.3)
        car.add(acPod)
        const destLed = new T.Mesh(new T.BoxGeometry(1.42, 0.24, 0.06), busDestMat)
        destLed.position.set(0, 2.94, -5.94)
        car.add(destLed)
        const busPlate = new T.Mesh(new T.BoxGeometry(0.54, 0.14, 0.05), plateMat)
        busPlate.position.set(0, 0.54, -6.07)
        car.add(busPlate)
        // Long-arm express coach mirrors
        for (const sx of [-1.42, 1.42]) {
          const arm = new T.Mesh(new T.BoxGeometry(0.32, 0.06, 0.08), bumperMat)
          arm.position.set(sx * 0.92, 2.48, -5.92)
          car.add(arm)
          const mirror = new T.Mesh(new T.BoxGeometry(0.14, 0.44, 0.16), bumperMat)
          mirror.position.set(sx, 2.28, -5.98)
          car.add(mirror)
        }
        // Twin front LED headlamps + rear vertical taillight clusters
        for (const lx of [-0.92, 0.92]) {
          const hl = new T.Mesh(new T.BoxGeometry(0.46, 0.20, 0.08), headMat)
          hl.position.set(lx, 0.86, -5.95)
          car.add(hl)
          const tl = new T.Mesh(new T.BoxGeometry(0.24, 0.62, 0.08), tailMat)
          tl.position.set(lx * 1.05, 1.15, 5.92)
          car.add(tl)
        }
        for (const wz of [-3.75, 3.35]) {
          for (const wx of [-1.20, 1.20]) {
            const tire = new T.Mesh(new T.CylinderGeometry(0.52, 0.52, 0.30, 14), tireMat)
            tire.rotation.z = Math.PI / 2
            tire.position.set(wx, 0.52, wz)
            car.add(tire)
            const rim = new T.Mesh(new T.CylinderGeometry(0.30, 0.30, 0.31, 10), rimMat)
            rim.rotation.z = Math.PI / 2
            rim.position.set(wx, 0.52, wz)
            car.add(rim)
          }
        }
      } else if (isTruck) {
        // Korean 5-ton Wing-Body Cargo Truck (윙바디 화물트럭)
        const cab = new T.Mesh(new T.BoxGeometry(2.25, 2.15, 2.2), paintMat)
        cab.position.set(0, 1.55, -3.4)
        cab.castShadow = true
        car.add(cab)
        const cabWin = new T.Mesh(new T.BoxGeometry(2.28, 0.82, 1.5), glassMat)
        cabWin.position.set(0, 2.02, -3.76)
        car.add(cabWin)
        const cargo = new T.Mesh(new T.BoxGeometry(2.42, 2.45, 6.4), cargoMat)
        cargo.position.set(0, 2.08, 1.05)
        cargo.castShadow = true
        car.add(cargo)
        const safetyBar = new T.Mesh(new T.BoxGeometry(2.35, 0.14, 0.08), stripeRedMat)
        safetyBar.position.set(0, 0.96, 4.28)
        car.add(safetyBar)
        const hl = new T.Mesh(new T.BoxGeometry(1.9, 0.2, 0.08), headMat)
        hl.position.set(0, 0.85, -4.52)
        car.add(hl)
        for (const wz of [-3.3, 1.6, 2.85]) {
          for (const wx of [-1.12, 1.12]) {
            const tire = new T.Mesh(new T.CylinderGeometry(0.46, 0.46, 0.28, 12), tireMat)
            tire.rotation.z = Math.PI / 2
            tire.position.set(wx, 0.46, wz)
            car.add(tire)
          }
        }
      } else {
        const body = new T.Mesh(isSuv ? suvGeo : sedanGeo, paintMat)
        body.castShadow = true
        car.add(body)

        // Smoked cabin glass + B-pillar dividers
        const glass = new T.Mesh(new T.BoxGeometry(isSuv ? 1.82 : 1.7, isSuv ? 0.54 : 0.46, isSuv ? 2.55 : 2.1), glassMat)
        glass.position.set(0, isSuv ? 1.32 : 1.12, isSuv ? 0.32 : 0.18)
        car.add(glass)

        // Side-view mirrors + SUV roof rails
        for (const sx of [isSuv ? -1.04 : -0.96, isSuv ? 1.04 : 0.96]) {
          const mirror = new T.Mesh(new T.BoxGeometry(0.18, 0.12, 0.14), paintMat)
          mirror.position.set(sx, isSuv ? 1.12 : 0.96, -0.55)
          car.add(mirror)
          if (isSuv) {
            const rail = new T.Mesh(new T.BoxGeometry(0.06, 0.06, 2.2), rimMat)
            rail.position.set(sx * 0.72, 1.70, 0.4)
            car.add(rail)
          }
        }

        // Front grille + Korean white license plates + dual LED headlights + red taillight bar
        const grille = new T.Mesh(new T.BoxGeometry(1.4, 0.28, 0.08), bumperMat)
        grille.position.set(0, 0.56, isSuv ? -2.42 : -2.32)
        car.add(grille)
        const plateF = new T.Mesh(new T.BoxGeometry(0.48, 0.12, 0.04), plateMat)
        plateF.position.set(0, 0.44, isSuv ? -2.44 : -2.34)
        car.add(plateF)
        const plateR = plateF.clone()
        plateR.position.set(0, 0.52, isSuv ? 2.44 : 2.34)
        car.add(plateR)
        for (const lx of [-0.62, 0.62]) {
          const hl = new T.Mesh(new T.BoxGeometry(0.36, 0.14, 0.08), headMat)
          hl.position.set(lx, 0.66, isSuv ? -2.43 : -2.33)
          car.add(hl)
        }
        const tl = new T.Mesh(new T.BoxGeometry(1.56, 0.14, 0.08), tailMat)
        tl.position.set(0, 0.72, isSuv ? 2.43 : 2.33)
        car.add(tl)

        // 4 wheels with alloy rims
        for (const wz of [-1.42, 1.42]) {
          for (const wx of [isSuv ? -0.94 : -0.88, isSuv ? 0.94 : 0.88]) {
            const tire = new T.Mesh(tireGeo, tireMat)
            tire.rotation.z = Math.PI / 2
            tire.position.set(wx, 0.34, wz)
            car.add(tire)
            const rim = new T.Mesh(rimGeo, rimMat)
            rim.rotation.z = Math.PI / 2
            rim.position.set(wx, 0.34, wz)
            car.add(rim)
          }
        }
      }

      const forward = i % 2 === 0
      const laneX = forward ? 18 + (i % 3) * 3.8 : 29 + (i % 2) * 3.8
      const speedMs = forward ? (isTruck ? 21 : 25 + (i % 4) * 2.5) : -(isTruck ? 22 : 26 + (i % 3) * 2.5)
      this.scene.add(car)
      this.highwayCars.push({ mesh: car, d: this.sim.position + (i - 2) * 110, laneX, speedMs })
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
    this.precipitation.setMode(w)
    const wet = w === 'rain' || w === 'storm' || w === 'thunder'
    this.mats.rail.roughness = wet ? 0.08 : 0.16
  }

  setCameraMode(mode: CameraMode) {
    this.onPlatform = false
    this.cameraMode = mode
    this.lookYaw = 0
    this.lookPitch = 0
    this.train.setCabMode(mode === 'cab')
    if (mode === 'trackside') {
      this.tracksideD = this.sim.position + Math.max(90, this.sim.speed * 4.5)
    }
  }

  /** Step out onto the station platform when stopped with doors open, or board back onto KTX! */
  togglePlatformWalk(): boolean {
    if (this.onPlatform) {
      this.onPlatform = false
      this.train.setCabMode(this.cameraMode === 'cab')
      this.lookYaw = 0
      this.lookPitch = 0
      return false
    }
    if (!this.sim.stopped || this.sim.doors < 0.5) return false
    const nearest = this.course.nearestStation(this.sim.position)
    this.platformStationIdx = nearest.index
    this.platformX = 3.8 // right-hand granite platform outside Car 1 door
    this.platformZ = -34
    this.lookYaw = 0.22 // face along the platform toward parked KTX-Sancheon, Storyway storefront & passengers!
    this.lookPitch = 0
    this.onPlatform = true
    this.train.setCabMode(false)
    return true
  }

  walkOnPlatform(forward: number, strafe: number, dt: number) {
    if (!this.onPlatform) return
    const speed = 5.2 * dt
    const sinY = Math.sin(this.lookYaw)
    const cosY = Math.cos(this.lookYaw)
    // Move relative to where the player is looking on the platform
    this.platformX += (-sinY * forward + cosY * strafe) * speed
    this.platformZ += (-cosY * forward - sinY * strafe) * speed
    const st = this.course.stations[this.platformStationIdx]
    this.platformX = clamp(this.platformX, 2.2, 9.2)
    this.platformZ = clamp(this.platformZ, -st.halfPlatform + 4, st.halfPlatform - 4)
  }

  nudgeLook(dx: number, dy: number) {
    if (this.onPlatform) {
      this.lookYaw -= dx * 0.005
      this.lookPitch = clamp(this.lookPitch - dy * 0.004, -0.75, 0.75)
      return
    }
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
    const nowMs = performance.now()
    const frameDt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastRenderMs) * 0.001))
    this.lastRenderMs = nowMs
    const nowSec = (nowMs - this.startMs) * 0.001
    const pos = this.sim.position
    const speedKmh = this.sim.velocityKmh
    const inTunnel = this.course.isTunnel(pos + this.course.halfTrain)
    const isWet = this.weather === 'rain' || this.weather === 'storm' || this.weather === 'thunder'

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
        raining: isWet && !inTunnel,
        timeSec: nowSec,
      },
      inTunnel
    )

    // Keep real-time sun shadow frustum & far-horizon ground centered on the front of the train
    const leadPos = this.train.cars[0].position
    this.horizonGround.position.set(leadPos.x, leadPos.y - 19.5, leadPos.z)
    const p = SKY_PALETTES[this.timePreset]
    this.sunTarget.position.copy(leadPos)
    this.sunLight.position.set(
      leadPos.x + p.sunDir[0] * 140,
      leadPos.y + p.sunDir[1] * 140,
      leadPos.z + p.sunDir[2] * 140
    )

    // Opposing full-detail 10-car KTX-Sancheon streaking past on the adjacent track (-4.8 m)
    this.opposingD -= Math.max(0.8, (this.course.limitAt(this.opposingD) / 3.6) * frameDt)
    if (this.opposingD < pos - 1400 || this.opposingD > pos + 4500) {
      this.opposingD = pos + 2600
    }
    this.opposingTrain.update(this.course, this.opposingD, -4.8)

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

    // Smooth tunnel eye adaptation + weather-reactive sky/fog/storm lighting
    const targetOut = inTunnel ? 0 : 1
    this.eyeOutside += (targetOut - this.eyeOutside) * 0.14
    const isHeavy = this.weather === 'storm' || this.weather === 'thunder'
    const weatherFogTarget =
      this.weather === 'snow'
        ? new T.Color(0xcbd5e1)
        : isHeavy
          ? new T.Color(this.timePreset === 'night' ? 0x0a101b : 0x3a4350)
          : isWet
            ? new T.Color(this.timePreset === 'night' ? 0x0d1522 : 0x627080)
            : this.skyFogColor
    this.fog.color.copy(this.tunnelColor).lerp(weatherFogTarget, this.eyeOutside)
    const baseFog = isHeavy ? 0.0014 : isWet || this.weather === 'snow' ? 0.00095 : this.timePreset === 'night' ? 0.00085 : 0.00038
    this.fog.density = mix(0.0022, baseFog, this.eyeOutside)
    const weatherDim = isHeavy ? 0.45 : isWet || this.weather === 'snow' ? 0.68 : 1.0
    this.hemiLight.intensity = mix(0.32, p.ambientInt * weatherDim + this.precipitation.lightning * 1.4, this.eyeOutside)
    this.sunLight.intensity = mix(0.06, p.sunInt * (isHeavy ? 0.2 : isWet ? 0.42 : 1.0), this.eyeOutside)

    this.updateCamera(nowSec, speedKmh)
    this.sky.update(nowSec, this.weather, this.precipitation.lightning, 1 - this.eyeOutside, this.camera.position)

    // Update animated seoul-line2 Han River water shader uniforms every frame!
    const wu = this.mats.water.uniforms
    wu.phase.value = nowSec * 1.4
    wu.uSunDir.value.set(p.sunDir[0], p.sunDir[1], p.sunDir[2]).normalize()
    wu.uSunColor.value.setHex(p.sunColor)
    wu.uZenith.value.setHex(this.timePreset === 'night' ? 0x091224 : this.timePreset === 'sunset' ? 0x2c3c68 : 0x2b64b8)
    wu.uHorizonSun.value.setHex(this.timePreset === 'night' ? 0x1a263e : this.timePreset === 'sunset' ? 0xf59e6c : 0xd8eaf8)
    wu.uHorizonAway.value.setHex(this.timePreset === 'night' ? 0x111a2c : this.timePreset === 'sunset' ? 0x6c7fa0 : 0xc0daf0)
    wu.uFogColor.value.copy(this.fog.color)
    wu.uFogDensity.value = this.fog.density
    wu.uLamps.value = this.timePreset === 'night' ? 1.0 : this.timePreset === 'sunset' ? 0.35 : 0.0
    wu.uLightning.value = this.precipitation.lightning
    wu.uWet.value = isWet ? 1.0 : 0.0
    wu.uSnow.value = this.weather === 'snow' ? 1.0 : 0.0

    // Step full seoul-line2 GPU 3D precipitation + windshield/lightning overlay
    const activeCar = this.cameraMode === 'passenger' || this.cameraMode === 'window' ? this.train.cars[1] : this.train.cars[0]
    this.precipitation.update({
      dt: frameDt,
      speed: this.sim.speed,
      camMode: this.cameraMode,
      inTunnel,
      outside: this.eyeOutside,
      lamps: this.timePreset === 'night' ? 1 : 0.15,
      camera: this.camera,
      car: activeCar,
      train: {
        length: this.cameraMode === 'passenger' || this.cameraMode === 'window' ? this.course.train.coachLength : this.course.train.powerCarLength,
        width: this.course.train.width,
        height: this.course.train.height,
        floor: this.course.train.floorHeight,
        doors: [-7.5, 7.5],
        isCabCar: this.cameraMode === 'cab',
        leftDoor: 0,
        rightDoor: 0,
      },
    })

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

    if (this.onPlatform) {
      const stGroup = this.stations.get(this.platformStationIdx)
      if (stGroup) {
        const eyeY = 1.15 + 1.65 // platform height + human eye height
        localPos.set(this.platformX, eyeY, this.platformZ)
        localTarget.set(
          this.platformX - Math.sin(this.lookYaw) * 12,
          eyeY + Math.sin(this.lookPitch) * 10,
          this.platformZ - Math.cos(this.lookYaw) * 12
        )
        stGroup.localToWorld(localPos)
        stGroup.localToWorld(localTarget)
        this.camera.position.copy(localPos)
        this.camera.lookAt(localTarget)
        return
      }
    }

    if (this.cameraMode === 'cab') {
      // Positioned cleanly in driver's seat so the cobalt-blue sun visor, 3-pane windshield,
      // brushed-silver arch cowl, 3 angled glowing monitors, and chrome levers frame the view!
      localPos.set(swayX, spec.floorHeight + 1.66 + bobY, -spec.powerCarLength / 2 + 4.96)
      localTarget.set(
        Math.sin(this.lookYaw) * 18,
        spec.floorHeight + 1.12 + Math.sin(this.lookPitch) * 10,
        -spec.powerCarLength / 2 - 18
      )
      leadCar.localToWorld(localPos)
      leadCar.localToWorld(localTarget)
    } else if (this.cameraMode === 'trackside') {
      // Railfan trackside panning shot: camera waits ahead beside the track as KTX rockets past at 300 km/h!
      if (this.sim.position - this.tracksideD > 160 || this.tracksideD - this.sim.position > 650) {
        this.tracksideD = this.sim.position + Math.max(120, this.sim.speed * 4.2)
      }
      const tf = this.course.frame(this.tracksideD)
      const rightX = -tf.dz
      const rightZ = tf.dx
      this.camera.position.set(tf.x + rightX * 9.5, tf.y + 2.8, tf.z + rightZ * 9.5)
      this.camera.lookAt(leadCar.position.x, leadCar.position.y + 2.1, leadCar.position.z)
      return
    } else if (this.cameraMode === 'drone') {
      // Distant 360° continuously orbiting aerial drone chase camera soaring cleanly above city skyscrapers
      const midCar = this.train.cars[4]
      const angle = nowSec * 0.18 + this.lookYaw * 1.6
      const radius = 88
      const height = clamp(76 + Math.sin(nowSec * 0.25) * 8 + this.lookPitch * 45, 22, 130)
      localPos.set(Math.sin(angle) * radius, height, -Math.cos(angle) * radius)
      localTarget.set(0, 2.5, 0)
      midCar.localToWorld(localPos)
      midCar.localToWorld(localTarget)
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
    this.opposingTrain.dispose()
    this.precipitation.dispose()
    this.composer.dispose()
    this.renderer.dispose()
  }
}
