'use client'

import React, { useRef, useEffect } from 'react'
import * as THREE from 'three'

interface GlobeSceneProps {
  scrollProgress: number
}

// ─── EASING ──────────────────────────────────────────────────────────────────
function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}
function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}
function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * easeInOutCubic(Math.max(0, Math.min(1, t)))
}

// ─── CONTINENT DEFINITIONS (simplified polygon paths) ────────────────────────
// Each continent is an array of {lat, lng} vertices forming a closed polygon.
// We use a point-in-polygon test for much more accurate land detection.
interface Vec2 { x: number; y: number }

const CONTINENT_POLYGONS: Vec2[][] = [
  // North America (simplified outline)
  [
    { x: -130, y: 55 }, { x: -125, y: 60 }, { x: -120, y: 65 }, { x: -110, y: 68 },
    { x: -95, y: 72 }, { x: -80, y: 72 }, { x: -65, y: 60 }, { x: -55, y: 50 },
    { x: -65, y: 44 }, { x: -70, y: 42 }, { x: -75, y: 35 }, { x: -80, y: 30 },
    { x: -82, y: 25 }, { x: -90, y: 28 }, { x: -95, y: 28 }, { x: -100, y: 30 },
    { x: -105, y: 32 }, { x: -115, y: 32 }, { x: -118, y: 34 }, { x: -122, y: 38 },
    { x: -125, y: 42 }, { x: -125, y: 48 }, { x: -130, y: 55 },
  ],
  // South America
  [
    { x: -80, y: 10 }, { x: -75, y: 12 }, { x: -60, y: 10 }, { x: -50, y: 0 },
    { x: -45, y: -5 }, { x: -38, y: -10 }, { x: -35, y: -15 }, { x: -38, y: -22 },
    { x: -42, y: -23 }, { x: -48, y: -28 }, { x: -55, y: -34 }, { x: -65, y: -42 },
    { x: -70, y: -50 }, { x: -72, y: -52 }, { x: -75, y: -45 }, { x: -72, y: -38 },
    { x: -70, y: -18 }, { x: -75, y: -5 }, { x: -78, y: 2 }, { x: -80, y: 10 },
  ],
  // Europe
  [
    { x: -10, y: 36 }, { x: -5, y: 40 }, { x: 0, y: 43 }, { x: 5, y: 44 },
    { x: 10, y: 46 }, { x: 15, y: 48 }, { x: 20, y: 50 }, { x: 25, y: 52 },
    { x: 30, y: 55 }, { x: 35, y: 58 }, { x: 40, y: 60 }, { x: 40, y: 65 },
    { x: 30, y: 70 }, { x: 20, y: 72 }, { x: 10, y: 68 }, { x: 5, y: 62 },
    { x: 0, y: 58 }, { x: -5, y: 55 }, { x: -10, y: 50 }, { x: -10, y: 36 },
  ],
  // Africa
  [
    { x: -15, y: 35 }, { x: -10, y: 35 }, { x: 0, y: 35 }, { x: 10, y: 33 },
    { x: 25, y: 32 }, { x: 32, y: 30 }, { x: 38, y: 25 }, { x: 42, y: 12 },
    { x: 50, y: 8 }, { x: 50, y: 2 }, { x: 45, y: -5 }, { x: 40, y: -12 },
    { x: 35, y: -25 }, { x: 30, y: -32 }, { x: 20, y: -35 }, { x: 15, y: -30 },
    { x: 12, y: -20 }, { x: 10, y: -10 }, { x: 8, y: 0 }, { x: 5, y: 5 },
    { x: 0, y: 5 }, { x: -5, y: 5 }, { x: -10, y: 8 }, { x: -15, y: 10 },
    { x: -18, y: 15 }, { x: -18, y: 22 }, { x: -15, y: 28 }, { x: -15, y: 35 },
  ],
  // Asia (main mass)
  [
    { x: 40, y: 60 }, { x: 50, y: 60 }, { x: 60, y: 62 }, { x: 70, y: 65 },
    { x: 80, y: 68 }, { x: 90, y: 70 }, { x: 100, y: 68 }, { x: 110, y: 65 },
    { x: 120, y: 62 }, { x: 130, y: 58 }, { x: 140, y: 52 }, { x: 145, y: 45 },
    { x: 140, y: 40 }, { x: 135, y: 35 }, { x: 130, y: 30 }, { x: 120, y: 25 },
    { x: 110, y: 20 }, { x: 105, y: 15 }, { x: 100, y: 10 }, { x: 95, y: 8 },
    { x: 88, y: 22 }, { x: 82, y: 18 }, { x: 78, y: 10 }, { x: 75, y: 15 },
    { x: 72, y: 20 }, { x: 68, y: 24 }, { x: 60, y: 25 }, { x: 55, y: 27 },
    { x: 50, y: 30 }, { x: 45, y: 35 }, { x: 40, y: 42 }, { x: 35, y: 50 },
    { x: 38, y: 55 }, { x: 40, y: 60 },
  ],
  // India (separate for detail)
  [
    { x: 68, y: 35 }, { x: 72, y: 35 }, { x: 78, y: 35 }, { x: 82, y: 32 },
    { x: 88, y: 28 }, { x: 92, y: 26 }, { x: 92, y: 22 }, { x: 88, y: 20 },
    { x: 85, y: 16 }, { x: 80, y: 8 }, { x: 77, y: 8 }, { x: 74, y: 15 },
    { x: 72, y: 20 }, { x: 68, y: 24 }, { x: 65, y: 28 }, { x: 68, y: 35 },
  ],
  // Australia
  [
    { x: 115, y: -12 }, { x: 120, y: -14 }, { x: 130, y: -12 }, { x: 138, y: -12 },
    { x: 145, y: -15 }, { x: 150, y: -22 }, { x: 152, y: -28 }, { x: 150, y: -35 },
    { x: 140, y: -38 }, { x: 130, y: -35 }, { x: 118, y: -35 }, { x: 115, y: -32 },
    { x: 114, y: -25 }, { x: 115, y: -12 },
  ],
  // Antarctica (rough cap)
  [
    { x: -180, y: -65 }, { x: -120, y: -70 }, { x: -60, y: -72 }, { x: 0, y: -70 },
    { x: 60, y: -72 }, { x: 120, y: -70 }, { x: 180, y: -65 }, { x: 180, y: -90 },
    { x: -180, y: -90 }, { x: -180, y: -65 },
  ],
  // Greenland
  [
    { x: -55, y: 60 }, { x: -45, y: 60 }, { x: -20, y: 65 }, { x: -18, y: 72 },
    { x: -20, y: 78 }, { x: -35, y: 82 }, { x: -55, y: 80 }, { x: -60, y: 75 },
    { x: -55, y: 68 }, { x: -55, y: 60 },
  ],
]

// Eurasia main landmass
const EURASIA_POLYGON: Vec2[] = [
  { x: -10, y: 36 }, { x: 0, y: 43 }, { x: 10, y: 46 }, { x: 20, y: 50 },
  { x: 30, y: 55 }, { x: 40, y: 60 }, { x: 50, y: 60 }, { x: 60, y: 62 },
  { x: 70, y: 65 }, { x: 80, y: 68 }, { x: 90, y: 70 }, { x: 100, y: 68 },
  { x: 110, y: 65 }, { x: 120, y: 62 }, { x: 130, y: 58 }, { x: 140, y: 52 },
  { x: 145, y: 45 }, { x: 140, y: 40 }, { x: 135, y: 35 }, { x: 130, y: 30 },
  { x: 120, y: 25 }, { x: 110, y: 20 }, { x: 105, y: 15 }, { x: 100, y: 10 },
  { x: 95, y: 8 }, { x: 88, y: 22 }, { x: 82, y: 18 }, { x: 78, y: 10 },
  { x: 75, y: 15 }, { x: 72, y: 20 }, { x: 68, y: 24 }, { x: 60, y: 25 },
  { x: 55, y: 27 }, { x: 50, y: 30 }, { x: 45, y: 35 }, { x: 40, y: 42 },
  { x: 35, y: 50 }, { x: 38, y: 55 }, { x: 40, y: 60 },
]

const ALL_POLYGONS = [...CONTINENT_POLYGONS, EURASIA_POLYGON]

function pointInPolygon(lat: number, lng: number, polygon: Vec2[]): boolean {
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x, yi = polygon[i].y
    const xj = polygon[j].x, yj = polygon[j].y
    const intersect = ((yi > lat) !== (yj > lat)) &&
      (lng < (xj - xi) * (lat - yi) / (yj - yi) + xi)
    if (intersect) inside = !inside
  }
  return inside
}

function isLandDetailed(lat: number, lng: number): boolean {
  for (const poly of ALL_POLYGONS) {
    if (pointInPolygon(lat, lng, poly)) return true
  }
  return false
}

// Elevation-like noise (simplified hash-based)
function pseudoNoise(x: number, y: number): number {
  const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453
  return n - Math.floor(n)
}

function elevationAt(lat: number, lng: number): number {
  const n1 = pseudoNoise(lat * 3.7 + lng * 1.3, lng * 2.1 + lat * 0.9)
  const n2 = pseudoNoise(lat * 7.3 + lng * 3.1, lng * 5.7 + lat * 2.3) * 0.5
  const n3 = pseudoNoise(lat * 15.1 + lng * 8.2, lng * 11.4 + lat * 6.1) * 0.25
  return (n1 + n2 + n3) / 1.75
}

// ─── COLOR GENERATION ────────────────────────────────────────────────────────
const DEEP_OCEAN = new THREE.Color(0x0a1628)
const SHALLOW_OCEAN = new THREE.Color(0x0d2847)
const COAST_WATER = new THREE.Color(0x1a4a6e)
const LOW_LAND = new THREE.Color(0x1a5c2a)
const MID_LAND = new THREE.Color(0x4a7a3a)
const HIGH_LAND = new THREE.Color(0x8a7a5a)
const MOUNTAIN = new THREE.Color(0x6a6a6a)
const SNOW = new THREE.Color(0xe8e8f0)
const DESERT = new THREE.Color(0xc4a86a)
const TROPICAL = new THREE.Color(0x2a8a3a)

function getEarthColor(lat: number, lng: number): THREE.Color {
  const absLat = Math.abs(lat)
  const elev = elevationAt(lat, lng)

  // Polar caps
  if (absLat > 72) {
    const polarBlend = smoothstep(72, 80, absLat)
    const land = isLandDetailed(lat, lng)
    if (land) return new THREE.Color().copy(SNOW).lerp(new THREE.Color(0xd0d0d8), polarBlend)
    return new THREE.Color().copy(SHALLOW_OCEAN).lerp(new THREE.Color(0x1a3a5a), polarBlend)
  }

  const land = isLandDetailed(lat, lng)

  if (land) {
    // Terrain color based on elevation and latitude
    if (elev < 0.3) {
      // Lowlands - green
      if (absLat < 25) {
        return new THREE.Color().copy(TROPICAL).lerp(LOW_LAND, elev / 0.3)
      }
      return new THREE.Color().copy(LOW_LAND).lerp(MID_LAND, elev / 0.3)
    } else if (elev < 0.6) {
      // Mid elevation
      const t = (elev - 0.3) / 0.3
      if (absLat > 35 && absLat < 50) {
        // Temperate: mix green and brown
        return new THREE.Color().copy(MID_LAND).lerp(HIGH_LAND, t)
      }
      if (absLat < 20) {
        // Desert belt
        return new THREE.Color().copy(DESERT).lerp(HIGH_LAND, t)
      }
      return new THREE.Color().copy(MID_LAND).lerp(HIGH_LAND, t)
    } else if (elev < 0.8) {
      // Highland
      return new THREE.Color().copy(HIGH_LAND).lerp(MOUNTAIN, (elev - 0.6) / 0.2)
    } else {
      // Mountain peaks
      const snowLine = smoothstep(0.8, 0.95, elev)
      return new THREE.Color().copy(MOUNTAIN).lerp(SNOW, snowLine)
    }
  }

  // Ocean colors
  const distToLand = getDistanceToLand(lat, lng)
  if (distToLand < 5) {
    // Near coast - shallow water
    const coastalBlend = smoothstep(0, 5, distToLand)
    return new THREE.Color().copy(COAST_WATER).lerp(SHALLOW_OCEAN, coastalBlend)
  }
  if (distToLand < 15) {
    // Mid ocean
    return new THREE.Color().copy(SHALLOW_OCEAN).lerp(DEEP_OCEAN, smoothstep(5, 15, distToLand))
  }
  return new THREE.Color().copy(DEEP_OCEAN).lerp(new THREE.Color(0x060e1a), smoothstep(15, 40, distToLand))
}

function getDistanceToLand(lat: number, lng: number): number {
  let minDist = Infinity
  const step = 3
  for (let dlat = -15; dlat <= 15; dlat += step) {
    for (let dlng = -15; dlng <= 15; dlng += step) {
      const checkLat = lat + dlat
      const checkLng = lng + dlng
      if (isLandDetailed(checkLat, checkLng)) {
        const dist = Math.sqrt(dlat * dlat + dlng * dlng)
        if (dist < minDist) minDist = dist
      }
    }
  }
  return minDist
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
    const lat = (Math.asin(y / radius) * 180) / Math.PI
    const lng = (Math.atan2(z, x) * 180) / Math.PI
    const color = getEarthColor(lat, lng)
    colors[i * 3] = color.r
    colors[i * 3 + 1] = color.g
    colors[i * 3 + 2] = color.b
  }

  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  geometry.computeVertexNormals()

  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.7,
    metalness: 0.1,
    transparent: false,
    opacity: 1.0,
  })

  return new THREE.Mesh(geometry, material)
}

// ─── CREATE OUTER ATMOSPHERE ─────────────────────────────────────────────────
function createOuterAtmosphere(radius: number): THREE.Mesh {
  const geometry = new THREE.SphereGeometry(radius * 1.2, 64, 64)
  const material = new THREE.ShaderMaterial({
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vWorldPos;
      void main() {
        vNormal = normalize(normalMatrix * normal);
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vNormal;
      varying vec3 vWorldPos;
      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float fresnel = 1.0 - dot(viewDir, vNormal);
        fresnel = pow(fresnel, 3.0);
        vec3 color = mix(vec3(0.15, 0.4, 0.9), vec3(0.3, 0.6, 1.0), fresnel);
        float alpha = fresnel * 0.45;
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

// ─── CREATE INNER ATMOSPHERE RING ────────────────────────────────────────────
function createInnerAtmosphereRing(radius: number): THREE.Mesh {
  const geometry = new THREE.RingGeometry(radius * 1.005, radius * 1.08, 128)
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
        float alpha = smoothstep(0.5, 0.0, dist) * 0.3;
        vec3 color = vec3(0.3, 0.6, 1.0);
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
  const count = 800
  const positions = new Float32Array(count * 3)
  const sizes = new Float32Array(count)
  const twinkleOffsets = new Float32Array(count)

  for (let i = 0; i < count; i++) {
    const theta = Math.random() * Math.PI * 2
    const phi = Math.acos(2 * Math.random() - 1)
    const r = 50 + Math.random() * 50
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta)
    positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta)
    positions[i * 3 + 2] = r * Math.cos(phi)
    sizes[i] = 0.5 + Math.random() * 1.5
    twinkleOffsets[i] = Math.random() * Math.PI * 2
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1))
  geometry.setAttribute('aTwinkleOffset', new THREE.BufferAttribute(twinkleOffsets, 1))

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 1.0 },
    },
    vertexShader: `
      attribute float aSize;
      attribute float aTwinkleOffset;
      uniform float uTime;
      varying float vAlpha;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        float twinkle = sin(uTime * 2.0 + aTwinkleOffset) * 0.3 + 0.7;
        vAlpha = twinkle;
        gl_PointSize = aSize * twinkle * (200.0 / -mvPos.z);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      varying float vAlpha;
      uniform float uOpacity;
      void main() {
        float dist = length(gl_PointCoord - vec2(0.5));
        if (dist > 0.5) discard;
        float core = 1.0 - smoothstep(0.0, 0.15, dist);
        float glow = 1.0 - smoothstep(0.0, 0.5, dist);
        vec3 color = mix(vec3(0.7, 0.8, 1.0), vec3(1.0), core * 0.5);
        float alpha = (core * 0.8 + glow * 0.2) * vAlpha * uOpacity;
        gl_FragColor = vec4(color, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })

  return new THREE.Points(geometry, material)
}

// ─── SCROLL PHASE CONSTANTS ──────────────────────────────────────────────────
const PHASE = {
  FLOAT: { start: 0.0, end: 0.15 },
  ROTATE: { start: 0.15, end: 0.30 },
  APPROACH: { start: 0.30, end: 0.50 },
  FILL: { start: 0.50, end: 0.65 },
  DESCEND: { start: 0.65, end: 0.80 },
  DISSOLVE: { start: 0.80, end: 1.0 },
}

const INDIA_LNG = 78
const INDIA_LAT = 15

// ─── MAIN COMPONENT ──────────────────────────────────────────────────────────
export default function GlobeScene({ scrollProgress }: GlobeSceneProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const stateRef = useRef({
    scene: null as THREE.Scene | null,
    camera: null as THREE.PerspectiveCamera | null,
    renderer: null as THREE.WebGLRenderer | null,
    globe: null as THREE.Mesh | null,
    outerAtmosphere: null as THREE.Mesh | null,
    innerRing: null as THREE.Mesh | null,
    stars: null as THREE.Points | null,
    sunLight: null as THREE.DirectionalLight | null,
    animFrame: 0,
    currentProgress: 0,
    disposed: false,
  })

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const width = container.clientWidth
    const height = container.clientHeight

    // Scene
    const scene = new THREE.Scene()

    // Camera
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000)
    camera.position.set(0, 0, 6)
    camera.lookAt(0, 0, 0)

    // Renderer
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setSize(width, height)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setClearColor(0x000000, 0)
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.2
    container.appendChild(renderer.domElement)

    // ── Globe ──
    const globe = createEarth(1.5)
    scene.add(globe)

    // ── Atmosphere ──
    const outerAtmosphere = createOuterAtmosphere(1.5)
    scene.add(outerAtmosphere)

    // ── Inner ring ──
    const innerRing = createInnerAtmosphereRing(1.5)
    scene.add(innerRing)

    // ── Stars ──
    const stars = createStarfield()
    scene.add(stars)

    // ── Lighting ──
    // Sun: warm white from upper-right
    const sunLight = new THREE.DirectionalLight(0xfff5e6, 1.5)
    sunLight.position.set(5, 3, 5)
    scene.add(sunLight)

    // Ambient: very dim blue
    const ambientLight = new THREE.AmbientLight(0x0a1628, 0.3)
    scene.add(ambientLight)

    // Rim: cool blue from behind-left
    const rimLight = new THREE.DirectionalLight(0x4488ff, 0.4)
    rimLight.position.set(-5, -2, -5)
    scene.add(rimLight)

    // Fill light: subtle warm from below-right
    const fillLight = new THREE.DirectionalLight(0xffeedd, 0.15)
    fillLight.position.set(3, -4, 2)
    scene.add(fillLight)

    // Store refs
    stateRef.current.scene = scene
    stateRef.current.camera = camera
    stateRef.current.renderer = renderer
    stateRef.current.globe = globe
    stateRef.current.outerAtmosphere = outerAtmosphere
    stateRef.current.innerRing = innerRing
    stateRef.current.stars = stars
    stateRef.current.sunLight = sunLight
    stateRef.current.disposed = false

    // ── Resize ──
    const handleResize = () => {
      const w = container.clientWidth
      const h = container.clientHeight
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      renderer.setSize(w, h)
    }
    window.addEventListener('resize', handleResize)

    // ── Animation loop ──
    const targetRotY = (INDIA_LNG * Math.PI) / 180
    const targetRotX = (INDIA_LAT * Math.PI) / 180
    const globeMat = globe.material as THREE.MeshStandardMaterial
    const starMat = stars.material as THREE.ShaderMaterial

    const animate = () => {
      if (stateRef.current.disposed) return
      stateRef.current.animFrame = requestAnimationFrame(animate)

      const p = stateRef.current.currentProgress
      const time = performance.now() * 0.001

      // Auto-rotation speed (slows down as we approach)
      const autoRotSpeed = lerp(0.15, 0, smoothstep(0, 0.5, p))
      const autoRot = time * autoRotSpeed

      // ── Phase 1: Float in space (0–15%) ──
      const camZ1 = 6
      const rotY1 = autoRot
      const rotX1 = 0

      // ── Phase 2: Rotate to India (15–30%) ──
      const phase2T = smoothstep(PHASE.ROTATE.start, PHASE.ROTATE.end, p)
      const rotY2 = lerp(autoRot, targetRotY, phase2T)
      const rotX2 = lerp(0, targetRotX, phase2T)
      const camZ2 = 6

      // ── Phase 3: Camera approaches (30–50%) ──
      const phase3T = smoothstep(PHASE.APPROACH.start, PHASE.APPROACH.end, p)
      const camZ3 = lerp(6, 3.5, phase3T)
      const rotY3 = targetRotY
      const rotX3 = targetRotX

      // ── Phase 4: India fills viewport (50–65%) ──
      const phase4T = smoothstep(PHASE.FILL.start, PHASE.FILL.end, p)
      const camZ4 = lerp(3.5, 2.5, phase4T)
      const rotY4 = targetRotY
      const rotX4 = targetRotX

      // ── Phase 5: Descend toward India (65–80%) ──
      const phase5T = smoothstep(PHASE.DESCEND.start, PHASE.DESCEND.end, p)
      const camZ5 = lerp(2.5, 1.8, phase5T)
      const rotY5 = targetRotY
      const rotX5 = targetRotX

      // ── Phase 6: Dissolve (80–100%) ──
      const phase6T = smoothstep(PHASE.DISSOLVE.start, PHASE.DISSOLVE.end, p)
      const camZ6 = 1.8
      const opacity = lerp(1, 0, phase6T)

      // Determine current camera Z
      let camZ: number
      let rotY: number
      let rotX: number

      if (p <= PHASE.FLOAT.end) {
        camZ = camZ1
        rotY = rotY1
        rotX = rotX1
      } else if (p <= PHASE.ROTATE.end) {
        camZ = camZ2
        rotY = rotY2
        rotX = rotX2
      } else if (p <= PHASE.APPROACH.end) {
        camZ = camZ3
        rotY = rotY3
        rotX = rotX3
      } else if (p <= PHASE.FILL.end) {
        camZ = camZ4
        rotY = rotY4
        rotX = rotX4
      } else if (p <= PHASE.DESCEND.end) {
        camZ = camZ5
        rotY = rotY5
        rotX = rotX5
      } else {
        camZ = camZ6
        rotY = rotY5
        rotX = rotX5
      }

      // Apply camera position
      camera.position.set(0, 0, camZ)
      camera.lookAt(0, 0, 0)

      // Apply globe rotation
      globe.rotation.set(rotX, rotY, 0)
      outerAtmosphere.rotation.set(rotX, rotY, 0)
      innerRing.rotation.set(rotX, rotY, 0)

      // ── Atmosphere intensity (increases slightly on approach, thins on descend) ──
      const atmosIntensity = lerp(1.0, 0.6, smoothstep(0.3, 0.7, p))
      if (outerAtmosphere.material instanceof THREE.ShaderMaterial) {
        outerAtmosphere.scale.setScalar(lerp(1.0, 1.05, smoothstep(0, 0.5, p)))
      }

      // ── Star twinkle ──
      starMat.uniforms.uTime.value = time
      const starOpacity = lerp(1.0, 0, smoothstep(0.5, 0.75, p))
      starMat.uniforms.uOpacity.value = starOpacity

      // ── Dissolve phase: fade globe opacity ──
      if (p > PHASE.DISSOLVE.start) {
        globeMat.transparent = true
        globeMat.opacity = opacity
        globeMat.needsUpdate = true

        // Fade atmosphere
        if (outerAtmosphere.material instanceof THREE.ShaderMaterial) {
          outerAtmosphere.material.opacity = opacity * 0.45
        }
        innerRing.visible = opacity > 0.05
      } else {
        if (globeMat.transparent) {
          globeMat.transparent = false
          globeMat.opacity = 1.0
          globeMat.needsUpdate = true
        }
      }

      renderer.render(scene, camera)
    }
    animate()

    // ── Cleanup ──
    return () => {
      stateRef.current.disposed = true
      cancelAnimationFrame(stateRef.current.animFrame)
      window.removeEventListener('resize', handleResize)

      // Dispose geometries
      globe.geometry.dispose()
      outerAtmosphere.geometry.dispose()
      innerRing.geometry.dispose()
      stars.geometry.dispose()

      // Dispose materials
      globeMat.dispose()
      if (outerAtmosphere.material instanceof THREE.ShaderMaterial) {
        outerAtmosphere.material.dispose()
      }
      if (innerRing.material instanceof THREE.ShaderMaterial) {
        innerRing.material.dispose()
      }
      starMat.dispose()

      // Dispose lights (no-op but for completeness)
      sunLight.dispose()

      // Dispose renderer
      renderer.dispose()

      // Remove DOM element
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement)
      }
    }
  }, [])

  // Update scroll progress without re-rendering
  useEffect(() => {
    stateRef.current.currentProgress = scrollProgress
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
