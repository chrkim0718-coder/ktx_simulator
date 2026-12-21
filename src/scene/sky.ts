import * as T from 'three'
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js'
import type { TimePreset } from './world.ts'

export interface SkyPalette {
  hdrUrl: string
  fallbackSky: number
  sunColor: number
  sunDir: [number, number, number]
  fog: number
  ambientSky: number
  ambientGround: number
  ambientInt: number
  sunInt: number
  exposure: number
}

export const SKY_PALETTES: Record<TimePreset, SkyPalette> = {
  day: {
    hdrUrl: '/materials/kloofendal_38d_partly_cloudy_puresky.hdr',
    fallbackSky: 0x8ec5f0,
    sunColor: 0xfff7e6,
    sunDir: [0.46, 0.56, -0.68],
    fog: 0xcbe2f5,
    ambientSky: 0xdceeff,
    ambientGround: 0x6b7b66,
    ambientInt: 0.72,
    sunInt: 1.85,
    exposure: 0.88,
  },
  sunset: {
    hdrUrl: '/materials/qwantani_dusk_1_puresky.hdr',
    fallbackSky: 0xd97d54,
    sunColor: 0xffa65c,
    sunDir: [-0.62, 0.2, -0.76],
    fog: 0xd18a6e,
    ambientSky: 0xffc896,
    ambientGround: 0x3f2e38,
    ambientInt: 0.72,
    sunInt: 2.1,
    exposure: 1.05,
  },
  night: {
    hdrUrl: '/materials/dresden_station_night.hdr',
    fallbackSky: 0x081222,
    sunColor: 0x8bb6f0,
    sunDir: [0.3, 0.48, -0.82],
    fog: 0x0a1628,
    ambientSky: 0x243e66,
    ambientGround: 0x0d1420,
    ambientInt: 0.45,
    sunInt: 0.4,
    exposure: 0.95,
  },
}

/**
 * Loads real PolyHaven HDRI equirectangular sky textures for photorealistic
 * sky backgrounds and physically accurate PMREM reflections (Running Train style).
 */
export class HdriSkyManager {
  private readonly loader = new RGBELoader()
  private readonly cache = new Map<TimePreset, { env: T.WebGLRenderTarget; bg: T.Texture }>()
  private activePreset: TimePreset = 'day'
  private tunnelBg = new T.Color(0x060b12)
  private currentBg: T.Texture | T.Color = new T.Color(SKY_PALETTES.day.fallbackSky)

  applyPreset(preset: TimePreset, renderer: T.WebGLRenderer, scene: T.Scene) {
    this.activePreset = preset
    const p = SKY_PALETTES[preset]
    const cached = this.cache.get(preset)
    if (cached) {
      this.currentBg = cached.bg
      scene.environment = cached.env.texture
      scene.background = cached.bg
      scene.backgroundBlurriness = 0.02
      return
    }

    // Immediate clean fallback while HDR streams in
    this.currentBg = new T.Color(p.fallbackSky)
    scene.background = this.currentBg

    this.loader.load(p.hdrUrl, (hdrTex) => {
      hdrTex.mapping = T.EquirectangularReflectionMapping
      const pmrem = new T.PMREMGenerator(renderer)
      pmrem.compileEquirectangularShader()
      const envRT = pmrem.fromEquirectangular(hdrTex)
      pmrem.dispose()

      this.cache.set(preset, { env: envRT, bg: hdrTex })
      if (this.activePreset === preset) {
        this.currentBg = hdrTex
        scene.environment = envRT.texture
        scene.background = hdrTex
        scene.backgroundBlurriness = 0.02
      }
    })
  }

  setTunnelMode(inTunnel: boolean, scene: T.Scene) {
    scene.background = inTunnel ? this.tunnelBg : this.currentBg
  }

  dispose() {
    for (const item of this.cache.values()) {
      item.env.dispose()
      item.bg.dispose()
    }
    this.cache.clear()
  }
}
