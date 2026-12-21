import * as T from 'three'
import type { TimePreset } from './world.ts'

interface SkyPalette {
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
}

export const SKY_PALETTES: Record<TimePreset, SkyPalette> = {
  day: {
    zenith: 0x3b82d6,
    horizon: 0xd4ebff,
    ground: 0x768f70,
    sunColor: 0xfffaf0,
    sunDir: [0.42, 0.58, -0.7],
    fog: 0xd4e8f8,
    ambientSky: 0xeaf4ff,
    ambientGround: 0x82947d,
    ambientInt: 1.65,
    sunInt: 2.8,
  },
  sunset: {
    zenith: 0x1e2c59,
    horizon: 0xf48c5b,
    ground: 0x3b2c35,
    sunColor: 0xffb36b,
    sunDir: [-0.62, 0.22, -0.75],
    fog: 0xd98a6c,
    ambientSky: 0xffcfa3,
    ambientGround: 0x473640,
    ambientInt: 0.9,
    sunInt: 1.85,
  },
  night: {
    zenith: 0x050b16,
    horizon: 0x10223d,
    ground: 0x090f18,
    sunColor: 0x9ec5fe,
    sunDir: [0.3, 0.48, -0.82],
    fog: 0x0d1b30,
    ambientSky: 0x2c4b75,
    ambientGround: 0x101824,
    ambientInt: 0.55,
    sunInt: 0.45,
  },
}

const VERT = /* glsl */ `
varying vec3 vWorldDir;
void main() {
  vWorldDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const FRAG = /* glsl */ `
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uGround;
uniform vec3 uSunColor;
uniform vec3 uSunDir;
uniform float uTunnel;
varying vec3 vWorldDir;

void main() {
  vec3 dir = normalize(vWorldDir);
  float h = dir.y;
  vec3 sky = h >= 0.0
    ? mix(uHorizon, uZenith, pow(clamp(h, 0.0, 1.0), 0.52))
    : mix(uHorizon, uGround, pow(clamp(-h, 0.0, 1.0), 0.45));

  // Crisp sun disc + soft atmospheric halo
  float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
  sky += uSunColor * pow(sunDot, 22.0) * 0.35;
  sky += uSunColor * smoothstep(0.9965, 0.9992, sunDot) * 1.4;

  // Soft procedural high-altitude cloud bands
  if (h > 0.03) {
    float c1 = sin(dir.x * 7.5 + dir.z * 5.2) * cos(dir.z * 6.3 - dir.x * 4.1);
    float c2 = sin(dir.x * 16.0 - dir.z * 11.0) * 0.5;
    float cloud = smoothstep(0.22, 0.78, (c1 + c2) * 0.5 + 0.35) * smoothstep(0.03, 0.25, h) * (1.0 - smoothstep(0.55, 0.95, h));
    sky = mix(sky, mix(uHorizon, vec3(1.0), 0.65), cloud * 0.32);
  }

  // Darken cleanly inside tunnels
  sky = mix(sky, vec3(0.015, 0.025, 0.045), uTunnel);
  gl_FragColor = vec4(sky, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

export class SkyDome {
  readonly mesh: T.Mesh
  private readonly mat: T.ShaderMaterial
  private envTarget: T.WebGLRenderTarget | null = null

  constructor() {
    const p = SKY_PALETTES.day
    this.mat = new T.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      side: T.BackSide,
      depthWrite: false,
      uniforms: {
        uZenith: { value: new T.Color(p.zenith) },
        uHorizon: { value: new T.Color(p.horizon) },
        uGround: { value: new T.Color(p.ground) },
        uSunColor: { value: new T.Color(p.sunColor) },
        uSunDir: { value: new T.Vector3(...p.sunDir).normalize() },
        uTunnel: { value: 0 },
      },
    })
    this.mesh = new T.Mesh(new T.SphereGeometry(2600, 32, 20), this.mat)
    this.mesh.frustumCulled = false
  }

  applyPreset(preset: TimePreset, renderer: T.WebGLRenderer, scene: T.Scene) {
    const p = SKY_PALETTES[preset]
    this.mat.uniforms.uZenith.value.setHex(p.zenith)
    this.mat.uniforms.uHorizon.value.setHex(p.horizon)
    this.mat.uniforms.uGround.value.setHex(p.ground)
    this.mat.uniforms.uSunColor.value.setHex(p.sunColor)
    this.mat.uniforms.uSunDir.value.set(...p.sunDir).normalize()

    // Bake PMREM environment map from sky dome so all metals & glass have realistic reflections!
    const pmrem = new T.PMREMGenerator(renderer)
    const envScene = new T.Scene()
    const envMesh = new T.Mesh(new T.SphereGeometry(50, 24, 16), this.mat.clone())
    envScene.add(envMesh)
    this.envTarget?.dispose()
    this.envTarget = pmrem.fromScene(envScene, 0.04)
    scene.environment = this.envTarget.texture
    envMesh.geometry.dispose()
    ;(envMesh.material as T.Material).dispose()
    pmrem.dispose()
  }

  setTunnelFactor(t: number) {
    this.mat.uniforms.uTunnel.value = t
  }

  dispose() {
    this.mesh.geometry.dispose()
    this.mat.dispose()
    this.envTarget?.dispose()
  }
}
