import * as T from 'three'
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js'
import type { TimePreset, WeatherPreset } from './world.ts'

export interface SkyPalette {
  hdrUrl: string
  zenith: number
  horizon: number
  ground: number
  sunColor: number
  sunDir: [number, number, number]
  fog: number
  ambientSky: number
  ambientGround: number
  ambientInt: number
  sunInt: number
  exposure: number
  stars: number
}

export const SKY_PALETTES: Record<TimePreset, SkyPalette> = {
  day: {
    hdrUrl: '/materials/kloofendal_38d_partly_cloudy_puresky.hdr',
    zenith: 0x1d5fa7,
    horizon: 0xbde0fc,
    ground: 0x5f735a,
    sunColor: 0xfff8e6,
    sunDir: [0.46, 0.56, -0.68],
    fog: 0xcbe2f5,
    ambientSky: 0xdceeff,
    ambientGround: 0x6b7b66,
    ambientInt: 0.78,
    sunInt: 1.9,
    exposure: 0.9,
    stars: 0,
  },
  sunset: {
    hdrUrl: '/materials/qwantani_dusk_1_puresky.hdr',
    zenith: 0x1a2654,
    horizon: 0xf08650,
    ground: 0x3a2a33,
    sunColor: 0xffa85c,
    sunDir: [-0.62, 0.18, -0.76],
    fog: 0xd48563,
    ambientSky: 0xffc694,
    ambientGround: 0x402d38,
    ambientInt: 0.65,
    sunInt: 1.75,
    exposure: 0.92,
    stars: 0.25,
  },
  night: {
    hdrUrl: '/materials/dresden_station_night.hdr',
    zenith: 0x040915,
    horizon: 0x12233f,
    ground: 0x070d16,
    sunColor: 0xa5c8ff,
    sunDir: [0.3, 0.48, -0.82],
    fog: 0x0b1629,
    ambientSky: 0x22385c,
    ambientGround: 0x0b121c,
    ambientInt: 0.42,
    sunInt: 0.35,
    exposure: 0.85,
    stars: 1.0,
  },
}

const VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const FRAG = /* glsl */ `
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uGround;
uniform vec3 uSunColor;
uniform vec3 uSunDir;
uniform float uTime;
uniform float uCloudCover;
uniform float uStorm;
uniform float uStars;
uniform float uLightning;
uniform float uTunnel;
varying vec3 vDir;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p *= 2.03;
    a *= 0.5;
  }
  return v;
}

void main() {
  vec3 dir = normalize(vDir);
  float h = dir.y;

  // Base gradient sky
  vec3 sky = h >= 0.0
    ? mix(uHorizon, uZenith, pow(clamp(h, 0.0, 1.0), 0.52))
    : mix(uHorizon, uGround, pow(clamp(-h, 0.0, 1.0), 0.45));

  // Sun / Moon glow (suppressed when storm overcast is heavy)
  float sunVis = 1.0 - uStorm * 0.85;
  float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
  sky += uSunColor * pow(sunDot, 16.0) * 0.35 * sunVis;
  sky += uSunColor * smoothstep(0.9965, 0.9994, sunDot) * 1.2 * sunVis;

  // Crisp stars at night when clear
  if (uStars > 0.02 && h > 0.04) {
    vec2 sp = floor(dir.xz / (h + 0.25) * 140.0);
    float s = hash21(sp);
    if (s > 0.993) {
      float twinkle = 0.65 + 0.35 * sin(uTime * 3.0 + s * 600.0);
      sky += vec3(0.85, 0.92, 1.0) * twinkle * uStars * (1.0 - uCloudCover * 0.85) * smoothstep(0.04, 0.25, h);
    }
  }

  // Volumetric drifting FBM cloud deck (expands & darkens dramatically in rain/snow/storm/thunder!)
  if (h > 0.01) {
    vec2 uv = dir.xz / (h + 0.22) * 1.35 + vec2(uTime * 0.012, uTime * 0.006);
    float n = fbm(uv);
    float thresh = mix(0.56, 0.20, uCloudCover);
    float cloud = smoothstep(thresh, thresh + 0.34, n) * smoothstep(0.01, 0.16, h);

    vec3 clearCloud = mix(uHorizon, vec3(0.98, 0.99, 1.0), 0.65);
    vec3 stormCloud = mix(vec3(0.16, 0.20, 0.26), vec3(0.30, 0.35, 0.42), n);
    vec3 cloudCol = mix(clearCloud, stormCloud, uStorm);
    cloudCol += vec3(0.65, 0.78, 1.0) * uLightning * 0.65;

    sky = mix(sky, cloudCol, cloud * mix(0.68, 0.96, uStorm));
  }

  // Overall storm gloom & lightning flash across sky dome
  vec3 stormFog = mix(vec3(0.24, 0.28, 0.34), vec3(0.08, 0.10, 0.15), uStars);
  sky = mix(sky, stormFog, uStorm * 0.45);
  sky += vec3(0.55, 0.68, 0.95) * uLightning * 0.4;

  // Tunnel interior darkness
  sky = mix(sky, vec3(0.015, 0.022, 0.036), uTunnel);

  gl_FragColor = vec4(sky, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

/**
 * Weather-reactive procedural SkyDome (day/sunset/night + stars + volumetric storm clouds)
 * paired with PolyHaven HDRI strictly for scene.environment metallic reflections!
 */
export class HdriSkyManager {
  readonly mesh: T.Mesh
  private readonly mat: T.ShaderMaterial
  private readonly loader = new RGBELoader()
  private readonly envCache = new Map<TimePreset, T.WebGLRenderTarget>()
  private activePreset: TimePreset = 'day'

  constructor() {
    const p = SKY_PALETTES.day
    this.mat = new T.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      side: T.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uZenith: { value: new T.Color(p.zenith) },
        uHorizon: { value: new T.Color(p.horizon) },
        uGround: { value: new T.Color(p.ground) },
        uSunColor: { value: new T.Color(p.sunColor) },
        uSunDir: { value: new T.Vector3(...p.sunDir).normalize() },
        uTime: { value: 0 },
        uCloudCover: { value: 0.35 },
        uStorm: { value: 0 },
        uStars: { value: 0 },
        uLightning: { value: 0 },
        uTunnel: { value: 0 },
      },
    })
    this.mesh = new T.Mesh(new T.SphereGeometry(2800, 32, 20), this.mat)
    this.mesh.frustumCulled = false
  }

  applyPreset(preset: TimePreset, renderer: T.WebGLRenderer, scene: T.Scene) {
    this.activePreset = preset
    const p = SKY_PALETTES[preset]
    this.mat.uniforms.uZenith.value.setHex(p.zenith)
    this.mat.uniforms.uHorizon.value.setHex(p.horizon)
    this.mat.uniforms.uGround.value.setHex(p.ground)
    this.mat.uniforms.uSunColor.value.setHex(p.sunColor)
    this.mat.uniforms.uSunDir.value.set(...p.sunDir).normalize()
    this.mat.uniforms.uStars.value = p.stars

    // Use HDRI strictly for metallic reflections (NEVER as scene.background!)
    // Scale environmentIntensity so Night is genuinely dark & atmospheric!
    scene.environmentIntensity = preset === 'night' ? 0.16 : preset === 'sunset' ? 0.58 : 0.85
    const cached = this.envCache.get(preset)
    if (cached) {
      scene.environment = cached.texture
      return
    }
    this.loader.load(p.hdrUrl, (hdrTex) => {
      hdrTex.mapping = T.EquirectangularReflectionMapping
      const pmrem = new T.PMREMGenerator(renderer)
      pmrem.compileEquirectangularShader()
      const envRT = pmrem.fromEquirectangular(hdrTex)
      pmrem.dispose()
      hdrTex.dispose()
      this.envCache.set(preset, envRT)
      if (this.activePreset === preset) {
        scene.environment = envRT.texture
      }
    })
  }

  update(timeSec: number, weather: WeatherPreset, lightning: number, tunnelFactor: number, camPos: T.Vector3) {
    this.mesh.position.copy(camPos)
    this.mat.uniforms.uTime.value = timeSec
    const targetCloud =
      weather === 'clear' ? 0.3 : weather === 'wind' ? 0.55 : weather === 'snow' ? 0.85 : 0.95
    const targetStorm =
      weather === 'thunder' || weather === 'storm' ? 0.95 : weather === 'rain' ? 0.65 : weather === 'snow' ? 0.4 : 0.0
    this.mat.uniforms.uCloudCover.value += (targetCloud - this.mat.uniforms.uCloudCover.value) * 0.06
    this.mat.uniforms.uStorm.value += (targetStorm - this.mat.uniforms.uStorm.value) * 0.06
    this.mat.uniforms.uLightning.value = lightning
    this.mat.uniforms.uTunnel.value = tunnelFactor
  }

  dispose() {
    this.mesh.geometry.dispose()
    this.mat.dispose()
    for (const rt of this.envCache.values()) rt.dispose()
    this.envCache.clear()
  }
}
