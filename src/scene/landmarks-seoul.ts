import * as T from 'three'

// Same projection anchor as scripts/build-ktx-data.mjs (Seoul Station 37.5547, 126.9707)
const REF_LAT = 37.5547
const REF_LON = 126.9707
const EARTH_R = 6378137

function projectLatLon(lat: number, lon: number): [number, number] {
  const x = (lon - REF_LON) * (Math.PI / 180) * EARTH_R * Math.cos((REF_LAT * Math.PI) / 180)
  const z = -(lat - REF_LAT) * (Math.PI / 180) * EARTH_R
  return [x, z]
}

/**
 * Iconic Seoul skyline landmarks placed at real GPS-projected coordinates
 * (inspired by kuris/seoultrain's seoul-skyline.js) visible during Seoul -> Yongsan -> Han River Bridge!
 */
export function buildSeoulLandmarks(): T.Group {
  const root = new T.Group()

  // 1) N Seoul Tower atop Mt. Namsan (37.5512°N, 126.9882°E)
  {
    const [x, z] = projectLatLon(37.5512, 126.9882)
    const g = new T.Group()
    g.position.set(x, 0, z)

    const mountain = new T.Mesh(
      new T.ConeGeometry(420, 210, 14),
      new T.MeshStandardMaterial({ color: 0x2f5a38, roughness: 0.95 })
    )
    mountain.position.y = 105
    g.add(mountain)

    const whiteMat = new T.MeshStandardMaterial({ color: 0xe8eef5, roughness: 0.4, metalness: 0.25 })
    const glassMat = new T.MeshPhysicalMaterial({ color: 0x38bdf8, roughness: 0.15, metalness: 0.5, clearcoat: 1 })
    const shaft = new T.Mesh(new T.CylinderGeometry(7, 9, 130, 12), whiteMat)
    shaft.position.y = 265
    g.add(shaft)

    const pod = new T.Mesh(new T.CylinderGeometry(20, 16, 26, 16), glassMat)
    pod.position.y = 338
    g.add(pod)

    const spire = new T.Mesh(new T.CylinderGeometry(1.5, 4.5, 95, 8), whiteMat)
    spire.position.y = 398
    g.add(spire)

    const beacon = new T.Mesh(new T.SphereGeometry(4, 8, 8), new T.MeshBasicMaterial({ color: 0xff3b3b }))
    beacon.position.y = 446
    g.add(beacon)
    root.add(g)
  }

  // 2) Yeouido 63 Building - Iconic golden curtain-wall tower (37.5194°N, 126.9403°E)
  {
    const [x, z] = projectLatLon(37.5194, 126.9403)
    const goldMat = new T.MeshPhysicalMaterial({
      color: 0xd9a84e,
      roughness: 0.18,
      metalness: 0.72,
      clearcoat: 0.9,
    })
    const tower = new T.Mesh(new T.BoxGeometry(52, 250, 28), goldMat)
    tower.position.set(x, 125, z)
    tower.rotation.y = 0.25
    root.add(tower)
  }

  // 3) Yeouido Parc1 Tower A (iconic red exoskeleton frame, 37.5260°N, 126.9285°E)
  {
    const [x, z] = projectLatLon(37.526, 126.9285)
    const g = new T.Group()
    g.position.set(x, 0, z)
    const glass = new T.MeshPhysicalMaterial({ color: 0x5c7c99, roughness: 0.16, metalness: 0.55, clearcoat: 0.9 })
    const redFrame = new T.MeshStandardMaterial({ color: 0xc81e1e, roughness: 0.35, metalness: 0.4 })
    const core = new T.Mesh(new T.BoxGeometry(46, 318, 46), glass)
    core.position.y = 159
    g.add(core)
    for (const sx of [-24, 24]) {
      for (const sz of [-24, 24]) {
        const col = new T.Mesh(new T.BoxGeometry(3.2, 326, 3.2), redFrame)
        col.position.set(sx, 163, sz)
        g.add(col)
      }
    }
    root.add(g)
  }

  // 4) Yeouido IFC Seoul Towers (37.5252°N, 126.9255°E)
  {
    const [x, z] = projectLatLon(37.5252, 126.9255)
    const glass = new T.MeshPhysicalMaterial({ color: 0x3b6388, roughness: 0.18, metalness: 0.5 })
    for (let i = 0; i < 3; i++) {
      const h = 190 + i * 42
      const t = new T.Mesh(new T.BoxGeometry(36, h, 36), glass)
      t.position.set(x + (i - 1) * 65, h / 2, z + i * 24)
      root.add(t)
    }
  }

  // 5) Distant Lotte World Tower on eastern horizon (555m, 37.5126°N, 127.1025°E)
  {
    const [x, z] = projectLatLon(37.5126, 127.1025)
    const lwtMat = new T.MeshPhysicalMaterial({ color: 0x9ec5e6, roughness: 0.16, metalness: 0.55, clearcoat: 0.9 })
    const lwt = new T.Mesh(new T.CylinderGeometry(10, 38, 555, 12), lwtMat)
    lwt.position.set(x, 277.5, z)
    root.add(lwt)
  }

  return root
}
