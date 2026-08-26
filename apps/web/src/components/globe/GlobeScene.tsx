'use client'

import React, { useRef, useEffect } from 'react'
import * as THREE from 'three'

interface GlobeSceneProps {
  scrollProgress: number
}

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

// Physical atmospheric scattering — subtle blue rim, no decorative ring
function createAtmosphere(radius: number): THREE.Mesh {
  const geometry = new THREE.SphereGeometry(radius * 1.02, 64, 64)
  const material = new THREE.ShaderMaterial({
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vWorldPos;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      varying vec3 vNormal;
      varying vec3 vWorldPos;
      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float fresnel = 1.0 - dot(viewDir, vNormal);
        fresnel = pow(fresnel, 4.0);
        vec3 rimColor = mix(vec3(0.08, 0.18, 0.4), vec3(0.12, 0.28, 0.55), fresnel);
        float alpha = fresnel * 0.35;
        gl_FragColor = vec4(rimColor, alpha);
      }
    `,
    side: THREE.FrontSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
  return new THREE.Mesh(geometry, material)
}

function createStarfield(): THREE.Points {
  const count = 400
  const positions = new Float32Array(count * 3)
  const sizes = new Float32Array(count)
  const offsets = new Float32Array(count)

  for (let i = 0; i < count; i++) {
    const theta = Math.random() * Math.PI * 2
    const phi = Math.acos(2 * Math.random() - 1)
    const r = 45 + Math.random() * 35
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta)
    positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta)
    positions[i * 3 + 2] = r * Math.cos(phi)
    sizes[i] = 0.3 + Math.random() * 1.0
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
        float twinkle = sin(uTime * 1.2 + aOffset) * 0.2 + 0.8;
        vAlpha = twinkle;
        gl_PointSize = aSize * twinkle * (140.0 / -mvPos.z);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      varying float vAlpha;
      uniform float uOpacity;
      void main() {
        float dist = length(gl_PointCoord - vec2(0.5));
        if (dist > 0.5) discard;
        float core = 1.0 - smoothstep(0.0, 0.08, dist);
        float glow = 1.0 - smoothstep(0.0, 0.35, dist);
        vec3 color = mix(vec3(0.6, 0.7, 0.9), vec3(1.0), core * 0.4);
        float alpha = (core * 0.7 + glow * 0.1) * vAlpha * uOpacity;
        gl_FragColor = vec4(color, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })

  return new THREE.Points(geometry, material)
}

const PHASE = {
  FLOAT:    { start: 0.00, end: 0.12 },
  ROTATE:   { start: 0.12, end: 0.35 },
  APPROACH: { start: 0.35, end: 0.55 },
  FILL:     { start: 0.55, end: 0.72 },
  DESCEND:  { start: 0.72, end: 0.85 },
  DISSOLVE: { start: 0.85, end: 1.00 },
}

const INDIA_LNG_RAD = (78 * Math.PI) / 180
const INDIA_LAT_RAD = (15 * Math.PI) / 180

export default function GlobeScene({ scrollProgress }: GlobeSceneProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const state = useRef({
    scene: null as THREE.Scene | null,
    camera: null as THREE.PerspectiveCamera | null,
    renderer: null as THREE.WebGLRenderer | null,
    globe: null as THREE.Mesh | null,
    globeMat: null as THREE.MeshStandardMaterial | null,
    nightMesh: null as THREE.Mesh | null,
    nightMat: null as THREE.ShaderMaterial | null,
    atmosphere: null as THREE.Mesh | null,
    clouds: null as THREE.Mesh | null,
    cloudMat: null as THREE.MeshStandardMaterial | null,
    stars: null as THREE.Points | null,
    starMat: null as THREE.ShaderMaterial | null,
    animFrame: 0,
    currentProgress: 0,
    disposed: false,
    // Smoothed camera values for physical interpolation
    smoothCamZ: 6,
    smoothCamX: 0,
    smoothRotX: 0,
    smoothRotY: 0,
  })

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const w = container.clientWidth
    const h = container.clientHeight

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(45, w / h, 0.1, 500)
    // Earth positioned slightly right of center
    camera.position.set(0.3, 0, 6)
    camera.lookAt(0, 0, 0)

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setSize(w, h)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setClearColor(0x000000, 0)
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.05
    container.appendChild(renderer.domElement)

    const radius = 1.5

    // Load NASA earth textures
    const textureLoader = new THREE.TextureLoader()
    const dayTexture = textureLoader.load('/8k_earth_daymap.jpg')
    const nightTexture = textureLoader.load('/8k_earth_nightmap.jpg')
    const cloudTexture = textureLoader.load('/8k_earth_clouds.jpg')

    dayTexture.colorSpace = THREE.SRGBColorSpace
    nightTexture.colorSpace = THREE.SRGBColorSpace
    cloudTexture.colorSpace = THREE.SRGBColorSpace

    // Earth sphere — physical material with real texture
    const geometry = new THREE.SphereGeometry(radius, 128, 128)
    const globeMat = new THREE.MeshStandardMaterial({
      map: dayTexture,
      roughness: 0.7,
      metalness: 0.0,
    })
    const globe = new THREE.Mesh(geometry, globeMat)
    scene.add(globe)

    // Night lights layer — additive blend on dark side
    const nightGeo = new THREE.SphereGeometry(radius * 1.001, 128, 128)
    const nightMat = new THREE.ShaderMaterial({
      uniforms: {
        uNightTexture: { value: nightTexture },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vWorldPos;
        void main() {
          vUv = uv;
          vNormal = normalize(normalMatrix * normal);
          vWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D uNightTexture;
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vWorldPos;
        void main() {
          vec3 sunDir = normalize(vec3(5.0, 3.0, 5.0));
          vec3 normal = normalize(vNormal);
          float sunDot = dot(normal, sunDir);
          float nightFactor = smoothstep(0.1, -0.2, sunDot);
          vec3 nightColor = texture2D(uNightTexture, vUv).rgb;
          float intensity = nightFactor * 1.2;
          gl_FragColor = vec4(nightColor * intensity, intensity * 0.6);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
    const nightMesh = new THREE.Mesh(nightGeo, nightMat)
    scene.add(nightMesh)

    // Cloud layer
    const cloudGeo = new THREE.SphereGeometry(radius * 1.008, 64, 64)
    const cloudMat = new THREE.MeshStandardMaterial({
      map: cloudTexture,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
    })
    const clouds = new THREE.Mesh(cloudGeo, cloudMat)
    scene.add(clouds)

    // Atmosphere — physical scattering, NOT decorative ring
    const atmosphere = createAtmosphere(radius)
    scene.add(atmosphere)

    const stars = createStarfield()
    const starMat = stars.material as THREE.ShaderMaterial
    scene.add(stars)

    // Lighting — single warm directional sun, realistic
    const sunLight = new THREE.DirectionalLight(0xfff5e6, 1.8)
    sunLight.position.set(5, 3, 5)
    scene.add(sunLight)

    const ambientLight = new THREE.AmbientLight(0x080e1a, 0.35)
    scene.add(ambientLight)

    // Very subtle rim light for depth on the dark side
    const rimLight = new THREE.DirectionalLight(0x0d2244, 0.2)
    rimLight.position.set(-4, -1, -4)
    scene.add(rimLight)

    Object.assign(state.current, {
      scene, camera, renderer, globe, globeMat,
      nightMesh, nightMat, atmosphere, clouds, cloudMat,
      stars, starMat, disposed: false,
    })

    const handleResize = () => {
      const cw = container.clientWidth
      const ch = container.clientHeight
      camera.aspect = cw / ch
      camera.updateProjectionMatrix()
      renderer.setSize(cw, ch)
    }
    window.addEventListener('resize', handleResize)

    const animate = () => {
      if (state.current.disposed) return
      state.current.animFrame = requestAnimationFrame(animate)

      const p = state.current.currentProgress
      const time = performance.now() * 0.001
      const s = state.current

      // Extremely subtle auto-rotation — barely perceptible
      const autoRotSpeed = lerp(0.04, 0, smoothstep(0, 0.25, p))
      const autoRot = time * autoRotSpeed

      // Target values for this frame
      let targetCamZ: number
      let targetCamX: number
      let targetRotY: number
      let targetRotX: number

      if (p <= PHASE.FLOAT.end) {
        targetCamZ = 6
        targetCamX = 0.3
        targetRotY = autoRot
        targetRotX = 0
      } else if (p <= PHASE.ROTATE.end) {
        const t = easeInOutCubic(smoothstep(PHASE.ROTATE.start, PHASE.ROTATE.end, p))
        targetRotY = lerp(autoRot, INDIA_LNG_RAD, t)
        targetRotX = lerp(0, INDIA_LAT_RAD, t)
        targetCamZ = 6
        targetCamX = lerp(0.3, 0, t)
      } else if (p <= PHASE.APPROACH.end) {
        const t = smoothstep(PHASE.APPROACH.start, PHASE.APPROACH.end, p)
        targetRotY = INDIA_LNG_RAD
        targetRotX = INDIA_LAT_RAD
        targetCamZ = lerp(6, 3.8, t)
        targetCamX = 0
      } else if (p <= PHASE.FILL.end) {
        const t = smoothstep(PHASE.FILL.start, PHASE.FILL.end, p)
        targetRotY = INDIA_LNG_RAD
        targetRotX = INDIA_LAT_RAD
        targetCamZ = lerp(3.8, 2.4, t)
        targetCamX = 0
      } else if (p <= PHASE.DESCEND.end) {
        const t = smoothstep(PHASE.DESCEND.start, PHASE.DESCEND.end, p)
        targetRotY = INDIA_LNG_RAD
        targetRotX = INDIA_LAT_RAD
        targetCamZ = lerp(2.4, 1.7, t)
        targetCamX = 0
      } else {
        targetRotY = INDIA_LNG_RAD
        targetRotX = INDIA_LAT_RAD
        targetCamZ = 1.7
        targetCamX = 0
      }

      // Physical interpolation — smooth camera movement with mass
      const camLerp = 0.06
      s.smoothCamZ += (targetCamZ - s.smoothCamZ) * camLerp
      s.smoothCamX += (targetCamX - s.smoothCamX) * camLerp
      s.smoothRotX += (targetRotX - s.smoothRotX) * camLerp
      s.smoothRotY += (targetRotY - s.smoothRotY) * camLerp

      camera.position.set(s.smoothCamX, 0, s.smoothCamZ)
      camera.lookAt(0, 0, 0)

      globe.rotation.set(s.smoothRotX, s.smoothRotY, 0)
      nightMesh.rotation.set(s.smoothRotX, s.smoothRotY, 0)
      clouds.rotation.set(s.smoothRotX, s.smoothRotY + time * 0.008, 0)
      atmosphere.rotation.set(s.smoothRotX, s.smoothRotY, 0)

      starMat.uniforms.uTime.value = time
      starMat.uniforms.uOpacity.value = lerp(1.0, 0, smoothstep(0.5, 0.7, p))

      if (p > PHASE.DISSOLVE.start) {
        const dissolveT = smoothstep(PHASE.DISSOLVE.start, PHASE.DISSOLVE.end, p)
        const opacity = 1 - dissolveT
        globeMat.transparent = true
        globeMat.opacity = opacity
        globeMat.needsUpdate = true
        cloudMat.opacity = opacity * 0.2
        nightMat.uniforms.uNightTexture.value = nightTexture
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
      dayTexture.dispose()
      nightTexture.dispose()
      cloudTexture.dispose()
      nightGeo.dispose()
      nightMat.dispose()
      cloudGeo.dispose()
      cloudMat.dispose()
      atmosphere.geometry.dispose()
      if (atmosphere.material instanceof THREE.Material) atmosphere.material.dispose()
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
