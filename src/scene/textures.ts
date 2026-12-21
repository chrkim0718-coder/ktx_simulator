import * as T from 'three'

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  return [c, ctx]
}

function toTexture(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1, srgb = true): T.CanvasTexture {
  const tex = new T.CanvasTexture(canvas)
  tex.wrapS = T.RepeatWrapping
  tex.wrapT = T.RepeatWrapping
  tex.repeat.set(repeatX, repeatY)
  tex.anisotropy = 8
  if (srgb) tex.colorSpace = T.SRGBColorSpace
  return tex
}

/** Concrete HSR slab trackbed with sleepers, fasteners, and ballast gravel shoulder */
export function createTrackSlabTexture(): T.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512)

  // Gravel/concrete base
  ctx.fillStyle = '#8b939c'
  ctx.fillRect(0, 0, 512, 512)

  // Subtle concrete noise speckles
  for (let i = 0; i < 4500; i++) {
    const x = (i * 73) % 512
    const y = (i * 197 + Math.floor(i / 7) * 13) % 512
    const v = 115 + ((i * 29) % 45)
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`
    ctx.fillRect(x, y, 2, 2)
  }

  // Two concrete slab lanes (track 1 & track 2)
  for (const cx of [128, 384]) {
    ctx.fillStyle = '#a5adb6'
    ctx.fillRect(cx - 88, 0, 176, 512)

    // Precast concrete sleepers every 32px
    for (let y = 0; y < 512; y += 32) {
      ctx.fillStyle = '#757d87'
      ctx.fillRect(cx - 76, y + 6, 152, 16)
      ctx.fillStyle = '#bfc6ce'
      ctx.fillRect(cx - 76, y + 6, 152, 3)
      // Rail clip fasteners
      ctx.fillStyle = '#334155'
      ctx.fillRect(cx - 46, y + 9, 10, 10)
      ctx.fillRect(cx + 36, y + 9, 10, 10)
    }

    // Center drainage trough line
    ctx.fillStyle = '#646c75'
    ctx.fillRect(cx - 4, 0, 8, 512)
  }

  // Center cable duct between double tracks
  ctx.fillStyle = '#6c7580'
  ctx.fillRect(244, 0, 24, 512)
  ctx.strokeStyle = '#4e5660'
  ctx.lineWidth = 2
  for (let y = 0; y < 512; y += 64) {
    ctx.beginPath()
    ctx.moveTo(244, y)
    ctx.lineTo(268, y)
    ctx.stroke()
  }

  return toTexture(c, 1, 2)
}

/** Granite station platform tiles */
export function createPlatformTileTexture(): T.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256)
  ctx.fillStyle = '#cbd5e1'
  ctx.fillRect(0, 0, 256, 256)

  const tile = 32
  for (let y = 0; y < 256; y += tile) {
    for (let x = 0; x < 256; x += tile) {
      const shade = 198 + (((x * 7 + y * 13) % 19) - 9)
      ctx.fillStyle = `rgb(${shade},${shade + 4},${shade + 9})`
      ctx.fillRect(x + 1, y + 1, tile - 2, tile - 2)
    }
  }
  ctx.strokeStyle = 'rgba(71, 85, 105, 0.25)'
  ctx.lineWidth = 1
  for (let i = 0; i <= 256; i += tile) {
    ctx.beginPath()
    ctx.moveTo(i, 0)
    ctx.lineTo(i, 256)
    ctx.moveTo(0, i)
    ctx.lineTo(256, i)
    ctx.stroke()
  }
  return toTexture(c, 4, 48)
}

/** Korean urban building / apartment facade texture */
export function createBuildingFacadeTexture(): T.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 512)
  ctx.fillStyle = '#cbd5e1'
  ctx.fillRect(0, 0, 256, 512)

  // Floor bands
  for (let y = 0; y < 512; y += 24) {
    ctx.fillStyle = '#e2e8f0'
    ctx.fillRect(0, y, 256, 6)
    ctx.fillStyle = '#94a3b8'
    ctx.fillRect(0, y + 6, 256, 2)

    // Windows per floor
    for (let x = 10; x < 246; x += 28) {
      const lit = (x * 17 + y * 31) % 7 === 0
      ctx.fillStyle = lit ? '#fef3c7' : '#334e68'
      ctx.fillRect(x, y + 9, 18, 12)
      // Subtle glass reflection highlight
      ctx.fillStyle = lit ? 'rgba(255,255,255,0.35)' : 'rgba(148,197,238,0.28)'
      ctx.fillRect(x + 2, y + 10, 6, 10)
    }
  }
  return toTexture(c, 1, 1)
}

/** Concrete tunnel wall lining with expansion ribs */
export function createTunnelWallTexture(): T.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256)
  ctx.fillStyle = '#3b434f'
  ctx.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 1200; i++) {
    const x = (i * 61) % 256
    const y = (i * 113) % 256
    const v = 48 + (i % 24)
    ctx.fillStyle = `rgb(${v},${v + 4},${v + 9})`
    ctx.fillRect(x, y, 3, 2)
  }
  // Vertical concrete segment joints
  ctx.fillStyle = '#252b34'
  for (let x = 0; x < 256; x += 64) {
    ctx.fillRect(x, 0, 4, 256)
  }
  // Lower safety reflector stripe
  ctx.fillStyle = '#475569'
  ctx.fillRect(0, 190, 256, 20)
  return toTexture(c, 2, 1)
}

/** KTX-Sancheon cockpit TCMS & TVM-430 dashboard instrument display */
export function createCabDisplayTexture(): T.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 160)
  ctx.fillStyle = '#071324'
  ctx.fillRect(0, 0, 512, 160)

  // Left screen: TVM-430 Cab Signal & Speed
  ctx.strokeStyle = '#1e3a5f'
  ctx.lineWidth = 3
  ctx.strokeRect(10, 10, 150, 140)
  ctx.fillStyle = '#0a254d'
  ctx.fillRect(14, 14, 142, 26)
  ctx.fillStyle = '#38bdf8'
  ctx.font = 'bold 14px monospace'
  ctx.fillText('TVM-430 ATC', 34, 32)
  ctx.fillStyle = '#052e16'
  ctx.fillRect(26, 52, 118, 48)
  ctx.strokeStyle = '#22c55e'
  ctx.strokeRect(26, 52, 118, 48)
  ctx.fillStyle = '#4ade80'
  ctx.font = 'bold 34px monospace'
  ctx.fillText('300', 54, 88)
  ctx.fillStyle = '#94a3b8'
  ctx.font = '12px monospace'
  ctx.fillText('LINE OK · 25kV', 32, 132)

  // Center screen: Analog Speedometer Dial
  ctx.strokeStyle = '#1e3a5f'
  ctx.strokeRect(174, 10, 164, 140)
  ctx.beginPath()
  ctx.arc(256, 86, 52, Math.PI * 0.75, Math.PI * 2.25)
  ctx.strokeStyle = '#38bdf8'
  ctx.lineWidth = 6
  ctx.stroke()
  ctx.fillStyle = '#e2e8f0'
  ctx.font = 'bold 20px monospace'
  ctx.textAlign = 'center'
  ctx.fillText('KTX', 256, 82)
  ctx.fillStyle = '#38bdf8'
  ctx.font = '12px monospace'
  ctx.fillText('110000', 256, 104)
  ctx.textAlign = 'left'

  // Right screen: TCMS Train Diagnostics
  ctx.strokeStyle = '#1e3a5f'
  ctx.lineWidth = 3
  ctx.strokeRect(352, 10, 150, 140)
  ctx.fillStyle = '#0a254d'
  ctx.fillRect(356, 14, 142, 26)
  ctx.fillStyle = '#38bdf8'
  ctx.font = 'bold 14px monospace'
  ctx.fillText('TCMS 10-CAR', 376, 32)
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = i === 0 || i === 9 ? '#38bdf8' : '#22c55e'
    ctx.fillRect(362 + i * 13, 56, 10, 18)
  }
  ctx.fillStyle = '#cbd5e1'
  ctx.font = '12px monospace'
  ctx.fillText('PWR: 8,800 kW', 366, 102)
  ctx.fillText('BRK: NORMAL', 366, 124)

  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  return tex
}

/** Natural organic Korean countryside terrain texture (soft rice paddies, meadows, earthen tracks) */
export function createTerrainTexture(): T.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512)
  ctx.fillStyle = '#4e6f45'
  ctx.fillRect(0, 0, 512, 512)

  // Soft natural patchwork of rice fields, grass meadows & earthy soil strips
  const tones = ['#4a6b42', '#567749', '#44623e', '#5d7c4c', '#536e46', '#61744d']
  for (let i = 0; i < 42; i++) {
    const x = (i * 97) % 512
    const y = (i * 151) % 512
    const w = 48 + ((i * 37) % 90)
    const h = 42 + ((i * 59) % 84)
    ctx.fillStyle = tones[i % tones.length]
    ctx.fillRect(x, y, w, h)
    // Subtle earthen levee border between fields
    ctx.strokeStyle = 'rgba(116, 108, 86, 0.35)'
    ctx.lineWidth = 2
    ctx.strokeRect(x, y, w, h)
  }

  // Organic fine foliage & soil speckle noise (eliminates blocky tiling!)
  for (let i = 0; i < 6500; i++) {
    const x = (i * 73 + Math.floor(i / 11) * 19) % 512
    const y = (i * 199 + Math.floor(i / 7) * 23) % 512
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,230,0.05)' : 'rgba(20,35,18,0.09)'
    ctx.fillRect(x, y, 3, 3)
  }
  return toTexture(c, 5, 2)
}

/** High-detail Korean mountain forest canopy + granite rock striation texture (multiplied with vertex colors) */
export function createMountainSurfaceTexture(): T.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512)
  // Neutral-bright organic base so vertex colors control elevation & granite tint cleanly
  ctx.fillStyle = '#c8cfc4'
  ctx.fillRect(0, 0, 512, 512)

  // Soft undulating forest canopy patches (layered pine & oak crowns)
  for (let i = 0; i < 900; i++) {
    const x = (i * 137 + Math.floor(i / 13) * 29) % 512
    const y = (i * 211 + Math.floor(i / 17) * 31) % 512
    const r = 6 + (i % 14)
    const shade = 155 + ((i * 23) % 68)
    ctx.fillStyle = `rgba(${shade - 10}, ${shade + 4}, ${shade - 12}, 0.42)`
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
    // Dark canopy shadow pocket underneath each tree crown cluster
    ctx.fillStyle = `rgba(${shade - 68}, ${shade - 54}, ${shade - 62}, 0.32)`
    ctx.beginPath()
    ctx.arc(x + 2, y + 3, r * 0.65, 0, Math.PI * 2)
    ctx.fill()
  }

  // Subtle granite ridge striations & gully crevices
  for (let i = 0; i < 160; i++) {
    const x = (i * 89) % 512
    const y = (i * 149) % 512
    const len = 18 + (i % 40)
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(72, 78, 74, 0.24)' : 'rgba(235, 238, 230, 0.18)'
    ctx.lineWidth = 1.5 + (i % 2)
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + len * 0.4, y + len)
    ctx.stroke()
  }

  // Crisp micro-foliage & scree grain
  for (let i = 0; i < 7000; i++) {
    const x = (i * 67 + Math.floor(i / 9) * 17) % 512
    const y = (i * 193 + Math.floor(i / 11) * 23) % 512
    ctx.fillStyle = i % 2 === 0 ? 'rgba(30, 44, 28, 0.14)' : 'rgba(245, 248, 238, 0.08)'
    ctx.fillRect(x, y, 2, 2)
  }

  return toTexture(c, 12, 4)
}

/** Realistic Korean urban city block ground texture (sidewalks, cross-streets, crosswalks, neighborhood green parks) */
export function createUrbanCityGroundTexture(): T.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512)
  // Bright natural concrete sidewalk & urban plaza base (never muddy black!)
  ctx.fillStyle = '#aeb6bf'
  ctx.fillRect(0, 0, 512, 512)

  // Paved city block pads & subtle tile grid
  for (let y = 0; y < 512; y += 128) {
    for (let x = 0; x < 512; x += 128) {
      const isPark = ((x / 128) + (y / 128)) % 3 === 1
      ctx.fillStyle = isPark ? '#6b8c5a' : '#bcc3cc'
      ctx.fillRect(x + 12, y + 12, 104, 104)
      ctx.strokeStyle = '#9aa3ae'
      ctx.lineWidth = 2
      ctx.strokeRect(x + 12, y + 12, 104, 104)
      if (isPark) {
        // Park walkway cross
        ctx.fillStyle = '#cbd2da'
        ctx.fillRect(x + 56, y + 12, 16, 104)
        ctx.fillRect(x + 12, y + 56, 104, 16)
      }
    }
  }

  // Secondary city asphalt streets running between blocks
  ctx.fillStyle = '#47505c'
  for (let p = 0; p < 512; p += 128) {
    ctx.fillRect(p - 10, 0, 20, 512)
    ctx.fillRect(0, p - 10, 512, 20)
  }
  // Crisp white lane markings & pedestrian crosswalk stripes
  ctx.fillStyle = '#e2e8f0'
  for (let p = 0; p < 512; p += 128) {
    for (let k = 16; k < 512; k += 32) {
      ctx.fillRect(p - 1, k, 2, 12)
      ctx.fillRect(k, p - 1, 12, 2)
    }
  }

  // Subtle realistic concrete grain
  for (let i = 0; i < 3500; i++) {
    const x = (i * 83) % 512
    const y = (i * 157) % 512
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(30,41,59,0.06)'
    ctx.fillRect(x, y, 2, 2)
  }

  return toTexture(c, 16, 4)
}
