'use client'

import React, { useRef, useEffect } from 'react'
import * as THREE from 'three'

interface GlobeSceneProps {
  scrollProgress: number
}

// ─── EASING ──────────────────────────────────────────────────────────────────
function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}
function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * smoothstep(0, 1, t)
}
function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

// ─── VALUE NOISE ─────────────────────────────────────────────────────────────
const PERM = new Uint8Array(512)
const GRAD3 = [
  [1,1,0],[-1,1,0],[1,-1,0],[-1,-1,0],
  [1,0,1],[-1,0,1],[1,0,-1],[-1,0,-1],
  [0,1,1],[0,-1,1],[0,1,-1],[0,-1,-1],
]

;(function initPerm() {
  const p = new Uint8Array(256)
  for (let i = 0; i < 256; i++) p[i] = i
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const tmp = p[i]; p[i] = p[j]; p[j] = tmp
  }
  for (let i = 0; i < 512; i++) PERM[i] = p[i & 255]
})()

function dot3(g: number[], x: number, y: number): number {
  return g[0] * x + g[1] * y
}

function noise2D(x: number, y: number): number {
  const X = Math.floor(x) & 255
  const Y = Math.floor(y) & 255
  const xf = x - Math.floor(x)
  const yf = y - Math.floor(y)
  const u = xf * xf * (3 - 2 * xf)
  const v = yf * yf * (3 - 2 * yf)
  const aa = PERM[PERM[X] + Y]
  const ab = PERM[PERM[X] + Y + 1]
  const ba = PERM[PERM[X + 1] + Y]
  const bb = PERM[PERM[X + 1] + Y + 1]
  const g00 = GRAD3[aa % 12]
  const g10 = GRAD3[ba % 12]
  const g01 = GRAD3[ab % 12]
  const g11 = GRAD3[bb % 12]
  const n00 = dot3(g00, xf, yf)
  const n10 = dot3(g10, xf - 1, yf)
  const n01 = dot3(g01, xf, yf - 1)
  const n11 = dot3(g11, xf - 1, yf - 1)
  const nx0 = n00 + u * (n10 - n00)
  const nx1 = n01 + u * (n11 - n01)
  return nx0 + v * (nx1 - nx0)
}

function fbm(x: number, y: number, octaves: number): number {
  let value = 0, amp = 0.5, freq = 1
  for (let i = 0; i < octaves; i++) {
    value += amp * noise2D(x * freq, y * freq)
    amp *= 0.5
    freq *= 2.1
  }
  return (value + 0.5) / 1.5
}

// ─── TERRAIN COLOR ───────────────────────────────────────────────────────────
const DEEP_OCEAN    = new THREE.Color(0x061428)
const SHALLOW_WATER = new THREE.Color(0x0a1e3a)
const COASTAL       = new THREE.Color(0x0d2e3a)
const LOWLAND       = new THREE.Color(0x1a3a2a)
const HIGHLAND      = new THREE.Color(0x3a3028)
const MOUNTAIN      = new THREE.Color(0x4a4a4a)
const SNOW          = new THREE.Color(0x8a8a8a)

function getTerrainColor(lat: number, lng: number): THREE.Color {
  const latR = lat * 0.017453
  const lngR = lng * 0.017453
  const x = Math.cos(latR) * Math.cos(lngR)
  const y = Math.sin(latR)
  const z = Math.cos(latR) * Math.sin(lngR)

  const n1 = fbm(x * 2.5 + 0.3, y * 2.5 + z * 1.1, 6)
  const n2 = fbm(x * 5.0 + 9.1, y * 5.0 + z * 3.7, 4)
  const detail = fbm(x * 12.0 + 4.3, y * 12.0 + z * 7.9, 3)
  const combined = n1 * 0.6 + n2 * 0.3 + detail * 0.1

  const absLat = Math.abs(lat)
  const polarFade = smoothstep(65, 80, absLat)
  const tropicFade = smoothstep(5, 20, absLat)

  if (combined < 0.42) {
    const t = smoothstep(0.3, 0.42, combined)
    const waterColor = new THREE.Color().copy(DEEP_OCEAN).lerp(SHALLOW_WATER, t)
    if (polarFade > 0) waterColor.lerp(new THREE.Color(0x1a3a5a), polarFade)
    return waterColor
  }
  if (combined < 0.46) {
    const t = smoothstep(0.42, 0.46, combined)
    return new THREE.Color().copy(SHALLOW_WATER).lerp(COASTAL, t)
  }
  if (combined < 0.55) {
    const t = smoothstep(0.46, 0.55, combined)
    const base = new THREE.Color().copy(COASTAL).lerp(LOWLAND, t)
    if (tropicFade < 0.3) {
      base.lerp(new THREE.Color(0x2a5a3a), 1 - tropicFade)
    }
    return base
  }
  if (combined < 0.65) {
    const t = smoothstep(0.55, 0.65, combined)
    return new THREE.Color().copy(LOWLAND).lerp(HIGHLAND, t)
  }
  if (combined < 0.75) {
    const t = smoothstep(0.65, 0.75, combined)
    return new THREE.Color().copy(HIGHLAND).lerp(MOUNTAIN, t)
  }
  const t = smoothstep(0.75, 0.9, combined)
  const base = new THREE.Color().copy(MOUNTAIN).lerp(SNOW, t)
  if (polarFade > 0) base.lerp(new THREE.Color(0xaaaaaa), polarFade * 0.5)
  return base
}

// ─── CREATE EARTH ────────────────────────────────────────────────────────────
function createEarth(radius: number): THREE.Mesh {
  const segments = 128
  const geometry = new THREE.SphereGeometry(radius, segments, segments)
  const colors = new Float32Array(geometry.attributes.position.count * 3)
  const pos = geometry.attributes.position

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const lat = Math.asin(y / radius) * (180 / Math.PI)
    const lng = Math.atan2(z, x) * (180 / Math.PI)
    const c = getTerrainColor(lat, lng)
    colors[i * 3]     = c.r
    colors[i * 3 + 1] = c.g
    colors[i * 3 + 2] = c.b
  }

  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  geometry.computeVertexNormals()

  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.7,
    metalness: 0.05,
  })

  return new THREE.Mesh(geometry, material)
}

// ─── CREATE ATMOSPHERE ───────────────────────────────────────────────────────
function createAtmosphere(radius: number): THREE.Mesh {
  const geometry = new THREE.SphereGeometry(radius * 1.15, 64, 64)
  const material = new THREE.ShaderMaterial({
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        float fresnel = 1.0 - dot(vViewDir, vNormal);
        fresnel = pow(fresnel, 3.5);
        vec3 color = vec3(0.102, 0.29, 0.54);
        float alpha = fresnel * 0.55;
        gl_FragColor = vec4(color, alpha);
      }
    `,
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
  return new THREE.Mesh(geometry, material)
}

function createInnerRing(radius: number): THREE.Mesh {
  const geometry = new THREE.RingGeometry(radius * 1.002, radius * 1.06, 128)
  const material = new THREE.ShaderMaterial({
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      void main() {
        float dist = length(vUv - vec2(0.5));
        float alpha = smoothstep(0.5, 0.0, dist) * 0.25;
        vec3 color = vec3(0.18, 0.45, 0.85);
        gl_FragColor = vec4(color, alpha);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.lookAt(new THREE.Vector3(0, 0, 1))
  return mesh
}

// ─── CREATE STARFIELD ────────────────────────────────────────────────────────
function createStarfield(): THREE.Points {
  const count = 600
  const positions = new Float32Array(count * 3)
  const sizes = new Float32Array(count)
  const offsets = new Float32Array(count)

  for (let i = 0; i < count; i++) {
    const theta = Math.random() * Math.PI * 2
    const phi = Math.acos(2 * Math.random() - 1)
    const r = 40 + Math.random() * 40
    positions[i * 3]     = r * Math.sin(phi) * Math.cos(theta)
    positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta)
    positions[i * 3 + 2] = r * Math.cos(phi)
    sizes[i] = 0.4 + Math.random() * 1.6
    offsets[i] = Math.random() * Math.PI * 2
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1))
  geometry.setAttribute('aOffset', new THREE.BufferAttribute(offsets, 1))

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 1.0 },
    },
    vertexShader: `
      attribute float aSize;
      attribute float aOffset;
      uniform float uTime;
      varying float vAlpha;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        float twinkle = sin(uTime * 1.8 + aOffset) * 0.3 + 0.7;
        vAlpha = twinkle;
        gl_PointSize = aSize * twinkle * (180.0 / -mvPos.z);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      varying float vAlpha;
      uniform float uOpacity;
      void main() {
        float dist = length(gl_PointCoord - vec2(0.5));
        if (dist > 0.5) discard;
        float core = 1.0 - smoothstep(0.0, 0.12, dist);
        float glow = 1.0 - smoothstep(0.0, 0.45, dist);
        vec3 color = mix(vec3(0.7, 0.8, 1.0), vec3(1.0), core * 0.6);
        float alpha = (core * 0.85 + glow * 0.15) * vAlpha * uOpacity;
        gl_FragColor = vec4(color, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })

  return new THREE.Points(geometry, material)
}

// ─── SCROLL PHASES ───────────────────────────────────────────────────────────
const PHASE = {
  FLOAT:    { start: 0.00, end: 0.10 },
  ROTATE:   { start: 0.10, end: 0.30 },
  APPROACH: { start: 0.30, end: 0.50 },
  FILL:     { start: 0.50, end: 0.70 },
  DESCEND:  { start: 0.70, end: 0.82 },
  DISSOLVE: { start: 0.82, end: 1.00 },
}

const INDIA_LNG_RAD = (78 * Math.PI) / 180
const INDIA_LAT_RAD = (15 * Math.PI) / 180

// ─── COMPONENT ───────────────────────────────────────────────────────────────
export default function GlobeScene({ scrollProgress }: GlobeSceneProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const state = useRef({
    scene: null as THREE.Scene | null,
    camera: null as THREE.PerspectiveCamera | null,
    renderer: null as THREE.WebGLRenderer | null,
    globe: null as THREE.Mesh | null,
    globeMat: null as THREE.MeshStandardMaterial | null,
    atmosphere: null as THREE.Mesh | null,
    innerRing: null as THREE.Mesh | null,
    stars: null as THREE.Points | null,
    starMat: null as THREE.ShaderMaterial | null,
    animFrame: 0,
    currentProgress: 0,
    disposed: false,
  })

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const w = container.clientWidth
    const h = container.clientHeight

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(45, w / h, 0.1, 500)
    camera.position.set(0, 0, 6)
    camera.lookAt(0, 0, 0)

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setSize(w, h)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setClearColor(0x000000, 0)
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.2
    container.appendChild(renderer.domElement)

    const globe = createEarth(1.5)
    const globeMat = globe.material as THREE.MeshStandardMaterial
    scene.add(globe)

    const atmosphere = createAtmosphere(1.5)
    scene.add(atmosphere)

    const innerRing = createInnerRing(1.5)
    scene.add(innerRing)

    const stars = createStarfield()
    const starMat = stars.material as THREE.ShaderMaterial
    scene.add(stars)

    const sunLight = new THREE.DirectionalLight(0xfff8f0, 1.8)
    sunLight.position.set(5, 3, 5)
    scene.add(sunLight)

    const ambientLight = new THREE.AmbientLight(0x0a1628, 0.25)
    scene.add(ambientLight)

    const rimLight = new THREE.DirectionalLight(0x2266aa, 0.4)
    rimLight.position.set(-5, -2, -5)
    scene.add(rimLight)

    Object.assign(state.current, {
      scene, camera, renderer, globe, globeMat,
      atmosphere, innerRing, stars, starMat, disposed: false,
    })

    const handleResize = () => {
      const cw = container.clientWidth
      const ch = container.clientHeight
      camera.aspect = cw / ch
      camera.updateProjectionMatrix()
      renderer.setSize(cw, ch)
    }
    window.addEventListener('resize', handleResize)

    // ── Animation loop ──
    const animate = () => {
      if (state.current.disposed) return
      state.current.animFrame = requestAnimationFrame(animate)

      const p = state.current.currentProgress
      const time = performance.now() * 0.001

      const autoRotSpeed = lerp(0.12, 0, smoothstep(0, 0.3, p))
      const autoRot = time * autoRotSpeed

      let camZ: number
      let rotY: number
      let rotX: number

      if (p <= PHASE.FLOAT.end) {
        camZ = 6
        rotY = autoRot
        rotX = 0
      } else if (p <= PHASE.ROTATE.end) {
        const t = easeInOutCubic(smoothstep(PHASE.ROTATE.start, PHASE.ROTATE.end, p))
        rotY = lerp(autoRot, INDIA_LNG_RAD, t)
        rotX = lerp(0, INDIA_LAT_RAD, t)
        camZ = 6
      } else if (p <= PHASE.APPROACH.end) {
        const t = smoothstep(PHASE.APPROACH.start, PHASE.APPROACH.end, p)
        rotY = INDIA_LNG_RAD
        rotX = INDIA_LAT_RAD
        camZ = lerp(6, 3.5, t)
      } else if (p <= PHASE.FILL.end) {
        const t = smoothstep(PHASE.FILL.start, PHASE.FILL.end, p)
        rotY = INDIA_LNG_RAD
        rotX = INDIA_LAT_RAD
        camZ = lerp(3.5, 2.2, t)
      } else if (p <= PHASE.DESCEND.end) {
        const t = smoothstep(PHASE.DESCEND.start, PHASE.DESCEND.end, p)
        rotY = INDIA_LNG_RAD
        rotX = INDIA_LAT_RAD
        camZ = lerp(2.2, 1.6, t)
      } else {
        rotY = INDIA_LNG_RAD
        rotX = INDIA_LAT_RAD
        camZ = 1.6
      }

      camera.position.set(0, 0, camZ)
      camera.lookAt(0, 0, 0)

      globe.rotation.set(rotX, rotY, 0)
      atmosphere.rotation.set(rotX, rotY, 0)
      innerRing.rotation.set(rotX, rotY, 0)

      starMat.uniforms.uTime.value = time
      starMat.uniforms.uOpacity.value = lerp(1.0, 0, smoothstep(0.5, 0.7, p))

      if (p > PHASE.DISSOLVE.start) {
        const dissolveT = smoothstep(PHASE.DISSOLVE.start, PHASE.DISSOLVE.end, p)
        const opacity = 1 - dissolveT
        globeMat.transparent = true
        globeMat.opacity = opacity
        globeMat.needsUpdate = true
        innerRing.visible = opacity > 0.05
      } else if (globeMat.transparent) {
        globeMat.transparent = false
        globeMat.opacity = 1
        globeMat.needsUpdate = true
      }

      renderer.render(scene, camera)
    }
    animate()

    return () => {
      state.current.disposed = true
      cancelAnimationFrame(state.current.animFrame)
      window.removeEventListener('resize', handleResize)

      globe.geometry.dispose()
      globeMat.dispose()
      atmosphere.geometry.dispose()
      if (atmosphere.material instanceof THREE.Material) atmosphere.material.dispose()
      innerRing.geometry.dispose()
      if (innerRing.material instanceof THREE.Material) innerRing.material.dispose()
      stars.geometry.dispose()
      starMat.dispose()
      renderer.dispose()

      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement)
      }
    }
  }, [])

  useEffect(() => {
    state.current.currentProgress = scrollProgress
  }, [scrollProgress])

  return (
    <div
      ref={containerRef}
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
      }}
    />
  )
}
