import { memo, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import {
  getToonGradient,
  getWoodPlankTexture,
  getWoodBumpTexture,
  getMossyStoneTexture,
  getStoneBumpTexture,
  getPainterlyGrassTexture,
  getPainterlyGrassBump,
  getEarthStrataTexture,
  getWaterCausticsTexture,
  getWaterFoamTexture,
  getSandSeabedTexture,
  getFoliageLeafTexture,
} from '../utils/stylizedMaterials.js'

// ---------------------------------------------------------------------------
// Local Cached Procedural Textures for Underwater Rays, Depth Walls & Corals
// ---------------------------------------------------------------------------
const _localTexCache = new Map()

function getGodRayTexture() {
  if (_localTexCache.has('godray')) return _localTexCache.get('godray')
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 256
  const ctx = canvas.getContext('2d')

  // Vertical soft fade (bright near surface, fading gently to seabed)
  const vGrad = ctx.createLinearGradient(0, 0, 0, 256)
  vGrad.addColorStop(0.0, 'rgba(180, 252, 255, 0.0)')
  vGrad.addColorStop(0.14, 'rgba(160, 250, 255, 0.85)')
  vGrad.addColorStop(0.55, 'rgba(90, 238, 255, 0.42)')
  vGrad.addColorStop(1.0, 'rgba(46, 232, 255, 0.0)')
  ctx.fillStyle = vGrad
  ctx.fillRect(0, 0, 128, 256)

  // Soft single diffused sunbeam gradient (no hard vertical bars)
  ctx.globalCompositeOperation = 'source-atop'
  const hGrad = ctx.createLinearGradient(0, 0, 128, 0)
  hGrad.addColorStop(0.0, 'rgba(255,255,255,0.0)')
  hGrad.addColorStop(0.25, 'rgba(255,255,255,0.55)')
  hGrad.addColorStop(0.5, 'rgba(255,255,255,1.0)')
  hGrad.addColorStop(0.75, 'rgba(255,255,255,0.55)')
  hGrad.addColorStop(1.0, 'rgba(255,255,255,0.0)')
  ctx.fillStyle = hGrad
  ctx.fillRect(0, 0, 128, 256)

  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.ClampToEdgeWrapping
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  _localTexCache.set('godray', tex)
  return tex
}

function getDepthWallTexture(shallow = false) {
  const key = shallow ? 'depthWallShallowV2' : 'depthWallDeepV2'
  if (_localTexCache.has(key)) return _localTexCache.get(key)
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 256
  const ctx = canvas.getContext('2d')

  const grad = ctx.createLinearGradient(0, 0, 0, 256)
  if (shallow) {
    grad.addColorStop(0, '#5BF0FF')
    grad.addColorStop(0.45, '#2CC4DB')
    grad.addColorStop(1, '#148BA8')
  } else {
    grad.addColorStop(0.0, '#5AF2FF')
    grad.addColorStop(0.18, '#32CBE2')
    grad.addColorStop(0.55, '#158BAE')
    grad.addColorStop(1.0, '#09435E')
  }
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 64, 256)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  _localTexCache.set(key, tex)
  return tex
}

function getBrainCoralTexture(baseHex = '#FF72A8') {
  const key = `brain:${baseHex}`
  if (_localTexCache.has(key)) return _localTexCache.get(key)
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 128
  const ctx = canvas.getContext('2d')

  const base = new THREE.Color(baseHex)
  const dark = base.clone().offsetHSL(0, 0.05, -0.22)
  const light = base.clone().offsetHSL(0.03, -0.05, 0.16)

  ctx.fillStyle = `#${dark.getHexString()}`
  ctx.fillRect(0, 0, 128, 128)

  ctx.strokeStyle = `#${light.getHexString()}`
  ctx.lineWidth = 4.5
  ctx.lineCap = 'round'
  for (let y = 8; y < 128; y += 14) {
    ctx.beginPath()
    for (let x = 0; x <= 128; x += 12) {
      const wy = y + Math.sin(x * 0.16 + y * 0.35) * 4.5
      if (x === 0) ctx.moveTo(x, wy)
      else ctx.lineTo(x, wy)
    }
    ctx.stroke()
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(2, 2)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  _localTexCache.set(key, tex)
  return tex
}

// Shared piling positions in world-local coordinates (WoodenPier sits at x = -0.7)
const PIER_OFFSET_X = -0.7
const PILING_LOCAL_POSITIONS = [
  [-1.12, -3.7],
  [1.12, -3.7],
  [-1.12, -2.0],
  [1.12, -2.0],
  [-1.12, -0.35],
  [1.12, -0.35],
]

// Expanded cove dimensions (~1.6x surface area) aligned 1:1 with IslandTerrain
// South Cove cutout: world x in [2.4, 17.2], world z in [10.2, 22.0]
const BAY_EXPANDED_WIDTH = 14.8
const BAY_EXPANDED_DEPTH = 11.8
const BAY_OFFSET_X = 1.6
const BAY_OFFSET_Z = 1.3

// Shared wave height + slope helper so WaterSurface vertices and floating lily pads stay 100% synced
function sampleBayWave(x, y, t, depth = BAY_EXPANDED_DEPTH) {
  const shoreTaper = Math.min(1, Math.max(0.32, (depth * 0.5 - y) / 1.8))
  const amp = 0.13 * shoreTaper

  const ph1 = x * 0.62 - y * 0.48 + t * 1.55
  const ph2 = y * 0.95 - t * 1.18
  const ph3 = (x + y) * 0.58 + t * 2.0

  const h = (Math.sin(ph1) * 0.55 + Math.cos(ph2) * 0.30 + Math.sin(ph3) * 0.18) * amp
  const dhdx = (Math.cos(ph1) * 0.55 * 0.62 + Math.cos(ph3) * 0.18 * 0.58) * amp
  const dhdy = (Math.cos(ph1) * 0.55 * -0.48 - Math.sin(ph2) * 0.30 * 0.95 + Math.cos(ph3) * 0.18 * 0.58) * amp
  return { h, dhdx, dhdy }
}

// Soft organic water-surface ripple texture (replaces harsh geometric hex lines on the ocean top)
function createSoftOceanRippleTexture(repX = 4, repY = 4) {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')

  ctx.fillStyle = '#8ccfe0'
  ctx.fillRect(0, 0, size, size)

  // Soft overlapping organic wave dappled highlights
  for (let i = 0; i < 42; i++) {
    const cx = ((i * 73) % size)
    const cy = ((i * 137) % size)
    const rx = 28 + (i % 5) * 10
    const ry = 14 + (i % 4) * 6
    const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, rx)
    grad.addColorStop(0, i % 2 === 0 ? 'rgba(235, 252, 255, 0.24)' : 'rgba(55, 165, 195, 0.20)')
    grad.addColorStop(1, 'rgba(140, 207, 224, 0)')
    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate((i % 7) * 0.22)
    ctx.scale(1, ry / rx)
    ctx.translate(-cx, -cy)
    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.arc(cx, cy, rx, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(repX, repY)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

// ---------------------------------------------------------------------------
// ProjectFish — Stylized swimming fish with glowing fin & holographic emblem rings
// ---------------------------------------------------------------------------
export function ProjectFish({
  color = '#3FD4E6',
  accentColor = '#2EE8FF',
  emblem = 'code',
  phaseOffset = 0,
  swimRadius = 1.6,
  swimSpeed = 0.75,
  swimCenter = [0, 0, 0],
  ...props
}) {
  const rootRef = useRef(null)
  const tailRef = useRef(null)
  const leftFinRef = useRef(null)
  const rightFinRef = useRef(null)
  const emblemRef = useRef(null)
  const ringARef = useRef(null)
  const ringBRef = useRef(null)

  const toonGrad = useMemo(() => getToonGradient(4), [])

  const bodyMat = useMemo(
    () =>
      new THREE.MeshToonMaterial({
        color,
        gradientMap: toonGrad,
        emissive: accentColor,
        emissiveIntensity: 0.22,
      }),
    [color, accentColor, toonGrad]
  )

  const glowMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: accentColor,
        emissive: accentColor,
        emissiveIntensity: 1.25,
        roughness: 0.2,
        transparent: true,
        opacity: 0.92,
      }),
    [accentColor]
  )

  const bellyMat = useMemo(
    () =>
      new THREE.MeshToonMaterial({
        color: '#ECFBFD',
        gradientMap: toonGrad,
      }),
    [toonGrad]
  )

  useFrame(({ clock }) => {
    const elapsed = clock.getElapsedTime()
    const t = elapsed * swimSpeed + phaseOffset
    const rx = swimRadius
    const rz = swimRadius * 0.68

    if (rootRef.current) {
      const x = swimCenter[0] + Math.cos(t) * rx
      const z = swimCenter[2] + Math.sin(t) * rz
      const y = swimCenter[1] + Math.sin(t * 2.1) * 0.08
      rootRef.current.position.set(x, y, z)

      // Tangent velocity vector for heading (+Z local forward)
      const dx = -rx * Math.sin(t)
      const dz = rz * Math.cos(t)
      rootRef.current.rotation.y = Math.atan2(dx, dz)
      rootRef.current.rotation.z = Math.sin(t * 2.1) * 0.06
    }

    const wiggle = Math.sin(elapsed * 7.5 + phaseOffset)
    if (tailRef.current) {
      tailRef.current.rotation.y = wiggle * 0.44
    }
    if (leftFinRef.current) {
      leftFinRef.current.rotation.y = 0.4 + wiggle * 0.22
    }
    if (rightFinRef.current) {
      rightFinRef.current.rotation.y = -0.4 - wiggle * 0.22
    }
    if (emblemRef.current) {
      emblemRef.current.rotation.y = elapsed * 1.45 + phaseOffset
      emblemRef.current.position.y = 0.36 + Math.sin(elapsed * 3.0 + phaseOffset) * 0.035
    }
    if (ringARef.current) {
      ringARef.current.rotation.z = elapsed * 1.1 + phaseOffset
    }
    if (ringBRef.current) {
      ringBRef.current.rotation.x = Math.PI * 0.36 + Math.sin(elapsed * 1.3 + phaseOffset) * 0.25
      ringBRef.current.rotation.y = -elapsed * 0.9
    }
  })

  return (
    <group {...props}>
      <group ref={rootRef}>
        {/* Main sculpted body (oriented along +Z) */}
        <mesh scale={[0.16, 0.19, 0.34]} material={bodyMat} castShadow>
          <sphereGeometry args={[1, 14, 12]} />
        </mesh>

        {/* Cream underside accent */}
        <mesh position={[0, -0.055, 0.02]} scale={[0.125, 0.12, 0.26]} material={bellyMat}>
          <sphereGeometry args={[1, 12, 10]} />
        </mesh>

        {/* Bioluminescent lateral stripe */}
        <mesh position={[0, 0.03, 0.02]} scale={[0.164, 0.024, 0.24]} material={glowMat}>
          <sphereGeometry args={[1, 10, 6]} />
        </mesh>

        {/* Glowing dorsal fin */}
        <mesh position={[0, 0.16, -0.03]} rotation={[-0.35, 0, 0]} material={glowMat}>
          <coneGeometry args={[0.075, 0.21, 4]} />
        </mesh>

        {/* Forked animated tail */}
        <group ref={tailRef} position={[0, 0, -0.3]}>
          <mesh position={[0, 0.058, -0.1]} rotation={[-0.75, 0, 0]} scale={[0.03, 0.16, 0.09]} material={glowMat}>
            <coneGeometry args={[1, 1.4, 4]} />
          </mesh>
          <mesh position={[0, -0.058, -0.1]} rotation={[0.75 - Math.PI, 0, 0]} scale={[0.03, 0.15, 0.09]} material={glowMat}>
            <coneGeometry args={[1, 1.4, 4]} />
          </mesh>
        </group>

        {/* Side pectoral fins */}
        <mesh ref={leftFinRef} position={[0.13, -0.03, 0.06]} rotation={[0.2, 0.4, -0.4]} scale={[0.115, 0.02, 0.072]} material={glowMat}>
          <sphereGeometry args={[1, 8, 6]} />
        </mesh>
        <mesh ref={rightFinRef} position={[-0.13, -0.03, 0.06]} rotation={[0.2, -0.4, 0.4]} scale={[0.115, 0.02, 0.072]} material={glowMat}>
          <sphereGeometry args={[1, 8, 6]} />
        </mesh>

        {/* Expressive eyes with catchlights */}
        <mesh position={[0.095, 0.045, 0.2]}>
          <sphereGeometry args={[0.03, 8, 8]} />
          <meshStandardMaterial color="#18222B" roughness={0.2} />
        </mesh>
        <mesh position={[-0.095, 0.045, 0.2]}>
          <sphereGeometry args={[0.03, 8, 8]} />
          <meshStandardMaterial color="#18222B" roughness={0.2} />
        </mesh>
        <mesh position={[0.108, 0.055, 0.215]}>
          <sphereGeometry args={[0.011, 6, 6]} />
          <meshBasicMaterial color="#FFFFFF" />
        </mesh>
        <mesh position={[-0.108, 0.055, 0.215]}>
          <sphereGeometry args={[0.011, 6, 6]} />
          <meshBasicMaterial color="#FFFFFF" />
        </mesh>

        {/* Floating glowing holographic project emblem rings & core */}
        <group ref={emblemRef} position={[0, 0.36, 0]}>
          {/* Subtle vertical holographic projection cone */}
          <mesh position={[0, -0.1, 0]}>
            <cylinderGeometry args={[0.095, 0.025, 0.16, 12, 1, true]} />
            <meshBasicMaterial
              color={accentColor}
              transparent
              opacity={0.22}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh ref={ringARef} rotation={[Math.PI / 2, 0, 0]} material={glowMat}>
            <torusGeometry args={[0.125, 0.013, 8, 24]} />
          </mesh>
          <mesh ref={ringBRef} rotation={[Math.PI * 0.36, 0.4, 0]}>
            <torusGeometry args={[0.155, 0.008, 6, 24]} />
            <meshBasicMaterial color="#E6FCFF" transparent opacity={0.7} />
          </mesh>
          {emblem === 'cube' ? (
            <mesh rotation={[0.6, 0.7, 0.2]} material={glowMat}>
              <boxGeometry args={[0.09, 0.09, 0.09]} />
            </mesh>
          ) : emblem === 'ring' ? (
            <mesh rotation={[0.5, 0.3, 0]} material={glowMat}>
              <torusKnotGeometry args={[0.048, 0.014, 24, 6]} />
            </mesh>
          ) : emblem === 'gem' ? (
            <mesh scale={[0.07, 0.1, 0.07]} material={glowMat}>
              <octahedronGeometry args={[1, 0]} />
            </mesh>
          ) : (
            <mesh scale={[0.08, 0.08, 0.08]} material={glowMat}>
              <icosahedronGeometry args={[1, 0]} />
            </mesh>
          )}
        </group>
      </group>
    </group>
  )
}

// ---------------------------------------------------------------------------
// Internal Sub-Components
// ---------------------------------------------------------------------------

function WoodenPier({ extendPilingsDeep = true }) {
  const pilingBottom = extendPilingsDeep ? -12.85 : -1.92
  const pilingTop = 0.56
  const pilingHeight = pilingTop - pilingBottom
  const pilingCenterY = (pilingTop + pilingBottom) * 0.5
  const anchorY = extendPilingsDeep ? -12.46 : -1.85

  const toonGrad = useMemo(() => getToonGradient(4), [])
  const plankTex = useMemo(() => getWoodPlankTexture('plank', 1, 1), [])
  const plankBump = useMemo(() => getWoodBumpTexture('plank', 1, 1), [])
  const barkTex = useMemo(() => getWoodPlankTexture('bark', 1, 3), [])
  const barkBump = useMemo(() => getWoodBumpTexture('bark', 1, 3), [])
  const mossTex = useMemo(() => getMossyStoneTexture('mossy', 1, 1), [])
  const sandTex = useMemo(() => getSandSeabedTexture(2, 2), [])

  const mats = useMemo(() => {
    const beam = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      map: plankTex,
      bumpMap: plankBump,
      bumpScale: 0.03,
      roughness: 0.84,
      metalness: 0,
    })
    const piling = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      map: barkTex,
      bumpMap: barkBump,
      bumpScale: 0.04,
      roughness: 0.86,
      metalness: 0,
    })
    const cap = new THREE.MeshStandardMaterial({
      color: '#FFF6EB',
      map: plankTex,
      bumpMap: plankBump,
      bumpScale: 0.025,
      roughness: 0.82,
      metalness: 0,
    })
    const rope = new THREE.MeshStandardMaterial({
      color: '#E2BA82',
      roughness: 0.88,
      metalness: 0,
    })
    const algaeCollar = new THREE.MeshStandardMaterial({
      color: '#B8E0A0',
      map: mossTex,
      roughness: 0.86,
      metalness: 0,
    })
    const barnacle = new THREE.MeshStandardMaterial({
      color: '#ECE7D6',
      roughness: 0.84,
      metalness: 0,
    })
    const sandAnchor = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      map: sandTex,
      roughness: 0.88,
      metalness: 0,
    })
    const iron = new THREE.MeshStandardMaterial({
      color: '#4B4845',
      roughness: 0.55,
      metalness: 0.5,
    })
    const plankShades = [
      new THREE.MeshStandardMaterial({ color: '#FFFFFF', map: plankTex, bumpMap: plankBump, bumpScale: 0.028, roughness: 0.82, metalness: 0 }),
      new THREE.MeshStandardMaterial({ color: '#FFF8EE', map: plankTex, bumpMap: plankBump, bumpScale: 0.028, roughness: 0.82, metalness: 0 }),
      new THREE.MeshStandardMaterial({ color: '#F5EAD9', map: plankTex, bumpMap: plankBump, bumpScale: 0.028, roughness: 0.82, metalness: 0 }),
    ]
    return { beam, piling, cap, rope, algaeCollar, barnacle, sandAnchor, iron, plankShades }
  }, [toonGrad, plankTex, plankBump, barkTex, barkBump, mossTex, sandTex])

  const planks = useMemo(() => {
    const items = []
    const count = 13
    for (let i = 0; i < count; i++) {
      const z = -4.05 + i * 0.32
      const shadeIdx = i % 3 === 0 ? 2 : i % 2 === 0 ? 0 : 1
      const jitterX = (((i * 7) % 5) - 2) * 0.012
      const tiltZ = (((i * 3) % 5) - 2) * 0.003
      items.push({ z, shadeIdx, jitterX, tiltZ })
    }
    return items
  }, [])

  const barnacleOffsets = useMemo(
    () => [
      [0.145, -0.37, 0.02, 0.038],
      [-0.135, -0.34, 0.06, 0.034],
      [0.04, -0.39, 0.14, 0.042],
      [-0.06, -0.32, -0.13, 0.03],
      [0.11, -0.41, -0.09, 0.036],
    ],
    []
  )

  return (
    <group position={[PIER_OFFSET_X, 0, 0]}>
      {/* Longitudinal support stringers under planks (extended shoreward onto bank) */}
      <mesh position={[-0.85, -0.1, -2.55]} material={mats.beam} castShadow receiveShadow>
        <boxGeometry args={[0.17, 0.19, 5.08]} />
      </mesh>
      <mesh position={[0.85, -0.1, -2.55]} material={mats.beam} castShadow receiveShadow>
        <boxGeometry args={[0.17, 0.19, 5.08]} />
      </mesh>
      <mesh position={[0, -0.1, -2.55]} material={mats.beam} castShadow receiveShadow>
        <boxGeometry args={[0.15, 0.16, 5.02]} />
      </mesh>

      {/* Matching shoreward entry planks bridging cobblestone path onto pier deck */}
      {[
        { z: -4.49, shade: 0, jx: 0.01 },
        { z: -4.79, shade: 1, jx: -0.01 },
        { z: -5.09, shade: 2, jx: 0.008 },
      ].map((ap, i) => (
        <group key={`ap-${i}`} position={[ap.jx, -0.035, ap.z]}>
          <mesh material={mats.plankShades[ap.shade]} castShadow receiveShadow>
            <boxGeometry args={[2.46, 0.07, 0.27]} />
          </mesh>
          <mesh position={[-0.85, 0.037, 0]} material={mats.iron}>
            <cylinderGeometry args={[0.016, 0.016, 0.012, 6]} />
          </mesh>
          <mesh position={[0.85, 0.037, 0]} material={mats.iron}>
            <cylinderGeometry args={[0.016, 0.016, 0.012, 6]} />
          </mesh>
        </group>
      ))}
      {/* Low shoreward entry bollards framing pier entrance */}
      {[-1.08, 1.08].map((bx, i) => (
        <mesh key={`eb-${i}`} position={[bx, 0.16, -5.05]} material={mats.piling} castShadow receiveShadow>
          <cylinderGeometry args={[0.1, 0.115, 0.42, 10]} />
        </mesh>
      ))}

      {/* Transverse cross-ties connecting piling pairs */}
      {[-3.7, -2.0, -0.35].map((cz, i) => (
        <mesh key={i} position={[0, -0.2, cz]} material={mats.beam} castShadow receiveShadow>
          <boxGeometry args={[2.38, 0.12, 0.14]} />
        </mesh>
      ))}

      {/* Deck planks (top surface sits cleanly at y = 0) */}
      {planks.map((p, idx) => (
        <group key={idx} position={[p.jitterX, -0.035, p.z]} rotation={[0, 0, p.tiltZ]}>
          <mesh material={mats.plankShades[p.shadeIdx]} castShadow receiveShadow>
            <boxGeometry args={[2.46, 0.07, 0.27]} />
          </mesh>
          {/* Iron plank nail heads */}
          <mesh position={[-0.85, 0.037, 0]} material={mats.iron}>
            <cylinderGeometry args={[0.016, 0.016, 0.012, 6]} />
          </mesh>
          <mesh position={[0.85, 0.037, 0]} material={mats.iron}>
            <cylinderGeometry args={[0.016, 0.016, 0.012, 6]} />
          </mesh>
        </group>
      ))}

      {/* Vertical timber pilings with waterline moss/barnacle collars & stepped seabed anchor mounds */}
      {PILING_LOCAL_POSITIONS.map(([px, pz], idx) => (
        <group key={idx} position={[px, 0, pz]}>
          <mesh position={[0, pilingCenterY, 0]} material={mats.piling} castShadow receiveShadow>
            <cylinderGeometry args={[0.125, 0.145, pilingHeight, 10]} />
          </mesh>

          {/* Beveled post cap */}
          <mesh position={[0, pilingTop + 0.032, 0]} material={mats.cap} castShadow>
            <cylinderGeometry args={[0.105, 0.13, 0.075, 10]} />
          </mesh>

          {/* Realistic mossy & barnacle waterline collar near y = -0.35 */}
          <group position={[0, 0, 0]}>
            {/* Wet darkened tidal band */}
            <mesh position={[0, -0.36, 0]}>
              <cylinderGeometry args={[0.142, 0.148, 0.24, 10]} />
              <meshToonMaterial color="#423225" gradientMap={toonGrad} />
            </mesh>
            {/* Mossy algae collar */}
            <mesh position={[0, -0.35, 0]} scale={[1.05, 0.6, 1.05]} material={mats.algaeCollar}>
              <torusGeometry args={[0.132, 0.028, 6, 12]} />
            </mesh>
            {/* Clustered barnacles clinging near waterline */}
            {barnacleOffsets.map(([bx, by, bz, bs], bi) => (
              <mesh key={bi} position={[bx, by, bz]} scale={[1, 0.75, 1]} material={mats.barnacle}>
                <dodecahedronGeometry args={[bs, 0]} />
              </mesh>
            ))}
          </group>

          {/* Stepped sandy seabed mound anchoring each piling */}
          <group position={[0, anchorY, 0]}>
            <mesh position={[0, 0.06, 0]} material={mats.sandAnchor} receiveShadow>
              <cylinderGeometry args={[0.38, 0.56, 0.14, 12]} />
            </mesh>
            <mesh position={[0, 0.16, 0]} material={mats.sandAnchor} receiveShadow>
              <cylinderGeometry args={[0.24, 0.36, 0.12, 10]} />
            </mesh>
            <mesh position={[0.22, 0.08, 0.16]} scale={[1.2, 0.7, 0.9]} material={mats.algaeCollar}>
              <dodecahedronGeometry args={[0.11, 0]} />
            </mesh>
          </group>

          {/* Rope wraps on front bollards */}
          {idx >= 4 && (
            <group position={[0, 0.22, 0]}>
              <mesh rotation={[Math.PI / 2, 0, 0]} material={mats.rope} castShadow>
                <torusGeometry args={[0.14, 0.026, 6, 14]} />
              </mesh>
              <mesh position={[0, 0.05, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.rope} castShadow>
                <torusGeometry args={[0.136, 0.025, 6, 14]} />
              </mesh>
              <mesh position={[0, 0.1, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.rope} castShadow>
                <torusGeometry args={[0.132, 0.022, 6, 14]} />
              </mesh>
            </group>
          )}
        </group>
      ))}

      {/* Coiled rope on pier deck */}
      <group position={[-0.78, 0.022, -0.82]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} material={mats.rope} castShadow>
          <torusGeometry args={[0.16, 0.032, 8, 18]} />
        </mesh>
        <mesh position={[0, 0.035, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.rope} castShadow>
          <torusGeometry args={[0.1, 0.028, 8, 16]} />
        </mesh>
      </group>

      {/* Small wooden tackle crate near shore edge */}
      <group position={[-0.72, 0.19, -3.15]} rotation={[0, 0.22, 0]}>
        <mesh material={mats.plankShades[0]} castShadow receiveShadow>
          <boxGeometry args={[0.42, 0.38, 0.36]} />
        </mesh>
        <mesh position={[0, 0.2, 0]} material={mats.plankShades[1]} castShadow>
          <boxGeometry args={[0.45, 0.045, 0.39]} />
        </mesh>
        {/* Brass clasp */}
        <mesh position={[0, 0.16, 0.195]}>
          <boxGeometry args={[0.07, 0.06, 0.02]} />
          <meshStandardMaterial color="#D6A94D" metalness={0.65} roughness={0.3} />
        </mesh>
      </group>

      {/* Pier lantern on rear-left piling */}
      <group position={[-1.12, 0.62, -3.7]}>
        <mesh position={[0, 0.14, 0]} castShadow>
          <cylinderGeometry args={[0.075, 0.09, 0.2, 6]} />
          <meshStandardMaterial color="#FFBE55" emissive="#FF9433" emissiveIntensity={1.4} roughness={0.22} />
        </mesh>
        <mesh position={[0, 0.27, 0]} material={mats.iron} castShadow>
          <coneGeometry args={[0.13, 0.1, 6]} />
        </mesh>
        <mesh position={[0, 0.02, 0]} material={mats.iron}>
          <cylinderGeometry args={[0.1, 0.11, 0.04, 6]} />
        </mesh>
        <pointLight position={[0, 0.18, 0]} color="#FFB35C" intensity={0.95} distance={4.5} decay={2} />
      </group>

      {/* Leaning fishing rod + taut line + bobbing red-white float */}
      <FishingRodAssembly toonGrad={toonGrad} />
    </group>
  )
}

function FishingRodAssembly({ toonGrad }) {
  const bobberRef = useRef(null)
  const rippleRef = useRef(null)
  const lineRef = useRef(null)

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime()
    const bobOffset = Math.sin(t * 2.6) * 0.032 + Math.sin(t * 5.2) * 0.01

    if (bobberRef.current) {
      bobberRef.current.position.y = -0.35 + bobOffset
      bobberRef.current.rotation.z = Math.sin(t * 1.9) * 0.12
      bobberRef.current.rotation.x = Math.cos(t * 2.3) * 0.1
    }
    if (rippleRef.current) {
      const cycle = (t * 0.55) % 1
      const s = 1 + cycle * 1.5
      rippleRef.current.scale.set(s, s, 1)
      rippleRef.current.material.opacity = Math.max(0, 0.55 * (1 - cycle))
    }
    if (lineRef.current) {
      lineRef.current.scale.y = 1 - bobOffset * 0.45
    }
  })

  return (
    <group>
      {/* Rod holder & angled fishing rod */}
      <group position={[0.96, 0.25, -0.46]} rotation={[0.58, -0.35, -0.18]}>
        <mesh position={[0, 0.16, 0]} castShadow>
          <cylinderGeometry args={[0.032, 0.036, 0.36, 8]} />
          <meshToonMaterial color="#8C5934" gradientMap={toonGrad} />
        </mesh>
        <mesh position={[0.035, 0.32, 0.02]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.055, 0.055, 0.05, 10]} />
          <meshStandardMaterial color="#C89E4C" metalness={0.65} roughness={0.35} />
        </mesh>
        <mesh position={[0, 1.05, 0]} castShadow>
          <cylinderGeometry args={[0.009, 0.024, 1.55, 8]} />
          <meshToonMaterial color="#C8A06B" gradientMap={toonGrad} />
        </mesh>
      </group>

      {/* Taut fishing line */}
      <mesh ref={lineRef} position={[1.42, 0.57, 0.48]}>
        <cylinderGeometry args={[0.004, 0.004, 1.84, 4]} />
        <meshBasicMaterial color="#EEF9FF" transparent opacity={0.82} />
      </mesh>

      {/* Bobbing red-white float */}
      <group ref={bobberRef} position={[1.42, -0.35, 0.48]}>
        <mesh position={[0, 0.035, 0]}>
          <sphereGeometry args={[0.068, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
          <meshToonMaterial color="#E84838" gradientMap={toonGrad} />
        </mesh>
        <mesh position={[0, 0.035, 0]}>
          <sphereGeometry args={[0.068, 12, 8, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5]} />
          <meshToonMaterial color="#F7F3E8" gradientMap={toonGrad} />
        </mesh>
        <mesh position={[0, 0.11, 0]}>
          <cylinderGeometry args={[0.009, 0.012, 0.06, 6]} />
          <meshToonMaterial color="#F7F3E8" gradientMap={toonGrad} />
        </mesh>
      </group>

      {/* Water surface ripple ring around bobber */}
      <mesh ref={rippleRef} position={[1.42, -0.335, 0.48]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.14, 0.18, 24]} />
        <meshBasicMaterial color="#E6FBFF" transparent opacity={0.45} side={THREE.DoubleSide} />
      </mesh>
    </group>
  )
}

function ShorelineEdge() {
  const reedsRef = useRef(null)
  const lilyPadsRef = useRef(null)

  const toonGrad = useMemo(() => getToonGradient(4), [])
  const grassTex = useMemo(() => getPainterlyGrassTexture(4), [])
  const grassBump = useMemo(() => getPainterlyGrassBump(4), [])
  const earthTex = useMemo(() => getEarthStrataTexture(4, 1), [])
  const stoneTex = useMemo(() => getMossyStoneTexture('mossy', 1, 1), [])
  const stoneBump = useMemo(() => getStoneBumpTexture(1, 1), [])
  const leafTex = useMemo(() => getFoliageLeafTexture('#4BA845'), [])

  const mats = useMemo(() => {
    const grass = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      map: grassTex,
      bumpMap: grassBump,
      bumpScale: 0.03,
      roughness: 0.86,
      metalness: 0,
    })
    const earth = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      map: earthTex,
      roughness: 0.9,
      metalness: 0,
    })
    const rock = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      map: stoneTex,
      bumpMap: stoneBump,
      bumpScale: 0.045,
      roughness: 0.86,
      metalness: 0,
    })
    const rockDark = new THREE.MeshStandardMaterial({
      color: '#ECE9DE',
      map: stoneTex,
      bumpMap: stoneBump,
      bumpScale: 0.045,
      roughness: 0.88,
      metalness: 0,
    })
    const moss = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      map: leafTex,
      roughness: 0.84,
      metalness: 0,
    })
    const reed = new THREE.MeshStandardMaterial({
      color: '#4F963C',
      roughness: 0.82,
      metalness: 0,
    })
    const cattail = new THREE.MeshStandardMaterial({
      color: '#7C4F2F',
      roughness: 0.86,
      metalness: 0,
    })
    const lilyPad = new THREE.MeshToonMaterial({
      color: '#4AA844',
      map: leafTex,
      gradientMap: toonGrad,
    })
    const lotusPetal = new THREE.MeshToonMaterial({
      color: '#FFD2E2',
      emissive: '#FF8AB5',
      emissiveIntensity: 0.16,
      gradientMap: toonGrad,
    })
    return { grass, earth, rock, rockDark, moss, reed, cattail, lilyPad, lotusPetal }
  }, [toonGrad, grassTex, grassBump, earthTex, stoneTex, stoneBump, leafTex])

  const rocks = useMemo(
    () => [
      // Organic clustered coastal rocks (varied sizes, natural gaps, clear of stream mouth x = -4.9)
      { pos: [-5.72, -0.18, -3.55], scale: [0.55, 0.34, 0.48], rot: [0.08, 0.25, 0.04], dark: true },
      { pos: [-3.35, -0.22, -4.18], scale: [0.46, 0.28, 0.42], rot: [0, -0.3, 0.1], dark: true },
      { pos: [-2.85, -0.14, -4.08], scale: [0.72, 0.44, 0.58], rot: [0.1, 0.9, 0], dark: false },
      { pos: [1.65, -0.18, -4.12], scale: [0.64, 0.38, 0.54], rot: [0, 0.5, -0.1], dark: false },
      { pos: [2.35, -0.24, -4.02], scale: [0.42, 0.26, 0.38], rot: [0.12, -0.2, 0.08], dark: true },
      { pos: [3.2, -0.10, -3.92], scale: [1.05, 0.64, 0.86], rot: [0.05, -0.6, 0], dark: true },
      { pos: [3.95, -0.22, -3.76], scale: [0.48, 0.30, 0.44], rot: [-0.1, 0.3, 0.08], dark: false },
      { pos: [6.15, -0.14, -4.08], scale: [0.88, 0.52, 0.70], rot: [0.08, -0.4, 0.05], dark: false },
      { pos: [6.85, -0.22, -4.02], scale: [0.46, 0.28, 0.42], rot: [-0.05, 0.7, 0], dark: true },
      { pos: [7.85, -0.16, -4.05], scale: [0.68, 0.42, 0.58], rot: [0.12, -0.8, 0.06], dark: false },
      // West (-X) clustered shoreline rocks
      { pos: [-5.52, -0.14, -1.85], scale: [0.78, 0.46, 0.82], rot: [0.06, 0.85, -0.04], dark: false },
      { pos: [-5.42, -0.24, -1.15], scale: [0.44, 0.28, 0.48], rot: [-0.08, 0.2, 0.1], dark: true },
      { pos: [-5.48, -0.12, 1.45], scale: [0.82, 0.50, 0.88], rot: [0.05, -0.5, 0.04], dark: false },
      { pos: [-5.52, -0.22, 2.25], scale: [0.48, 0.30, 0.52], rot: [0.1, 1.2, -0.05], dark: true },
      { pos: [-5.45, -0.15, 5.25], scale: [0.74, 0.44, 0.78], rot: [0.08, -0.7, 0.04], dark: true },
    ],
    []
  )

  const reeds = useMemo(
    () => [
      // North (-Z) shoreline reeds (clear of waterwheel at x = -4.9)
      [-5.55, -3.52, 0.86, 0.12],
      [-3.15, -4.05, 0.88, 0.15],
      [-2.95, -4.15, 0.98, -0.1],
      [-2.35, -4.15, 0.8, -0.2],
      [1.85, -4.08, 0.9, 0.1],
      [2.1, -4.18, 1.0, -0.15],
      [2.32, -3.98, 0.76, 0.3],
      [4.25, -3.72, 0.84, -0.18],
      [4.45, -3.88, 0.94, 0.12],
      [4.62, -3.62, 0.72, 0.4],
      [6.45, -4.05, 0.9, 0.2],
      [6.68, -4.15, 1.02, -0.12],
      [7.65, -3.95, 0.82, 0.28],
      // West (-X) shoreline reeds
      [-5.4, -2.05, 0.86, 0.22],
      [-5.32, -1.82, 0.95, -0.14],
      [-5.44, 0.15, 0.88, 0.18],
      [-5.35, 0.38, 0.76, -0.25],
      [-5.42, 2.95, 0.92, 0.1],
      [-5.34, 3.18, 0.8, -0.18],
      [-5.4, 5.15, 0.88, 0.24],
    ],
    []
  )

  const lilyPads = useMemo(
    () => [
      { pos: [-3.65, -0.334, -3.35], r: 0.26, rotY: 0.4, hasFlower: true, phase: 0.2 },
      { pos: [-3.15, -0.334, -3.12], r: 0.2, rotY: 2.1, hasFlower: false, phase: 1.1 },
      { pos: [-2.78, -0.334, -3.48], r: 0.22, rotY: -1.2, hasFlower: false, phase: 2.0 },
      { pos: [1.75, -0.334, -3.45], r: 0.25, rotY: 0.9, hasFlower: true, phase: 0.8 },
      { pos: [2.25, -0.334, -3.18], r: 0.19, rotY: 3.1, hasFlower: false, phase: 1.7 },
      { pos: [3.45, -0.334, -3.22], r: 0.27, rotY: -0.5, hasFlower: true, phase: 2.6 },
      { pos: [3.95, -0.334, -2.92], r: 0.21, rotY: 1.4, hasFlower: false, phase: 3.3 },
      { pos: [5.65, -0.334, -3.35], r: 0.24, rotY: 0.7, hasFlower: true, phase: 1.4 },
      { pos: [6.25, -0.334, -3.05], r: 0.2, rotY: -1.8, hasFlower: false, phase: 2.9 },
      // West (-X) shoreline lily pads
      { pos: [-4.75, -0.334, -1.45], r: 0.24, rotY: 1.1, hasFlower: true, phase: 0.6 },
      { pos: [-4.52, -0.334, -0.95], r: 0.19, rotY: -0.7, hasFlower: false, phase: 1.9 },
      { pos: [-4.68, -0.334, 1.85], r: 0.25, rotY: 2.3, hasFlower: true, phase: 2.4 },
      { pos: [-4.45, -0.334, 2.35], r: 0.2, rotY: 0.3, hasFlower: false, phase: 3.1 },
    ],
    []
  )

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime()
    if (reedsRef.current) {
      const children = reedsRef.current.children
      for (let i = 0; i < children.length; i++) {
        children[i].rotation.z = Math.sin(t * 1.8 + i * 0.7) * 0.075
      }
    }
    if (lilyPadsRef.current) {
      const pads = lilyPadsRef.current.children
      for (let i = 0; i < pads.length; i++) {
        const lp = lilyPads[i]
        const bx = lp.pos[0] - BAY_OFFSET_X
        const by = -(lp.pos[2] - BAY_OFFSET_Z)
        const wave = sampleBayWave(bx, by, t)
        pads[i].position.y = -0.312 + wave.h
        pads[i].rotation.x = wave.dhdy * 1.4
        pads[i].rotation.z = -wave.dhdx * 1.4 + Math.sin(t * 1.2 + lp.phase) * 0.025
      }
    }
  })

  return (
    <group>
      {/* Shoreline mossy boulders */}
      {rocks.map((r, i) => (
        <group key={i} position={r.pos} rotation={r.rot}>
          <mesh scale={r.scale} material={r.dark ? mats.rockDark : mats.rock} castShadow receiveShadow>
            <dodecahedronGeometry args={[0.7, 1]} />
          </mesh>
          <mesh
            position={[0, r.scale[1] * 0.42, 0]}
            scale={[r.scale[0] * 0.74, r.scale[1] * 0.26, r.scale[2] * 0.74]}
            material={mats.moss}
          >
            <sphereGeometry args={[0.68, 8, 6]} />
          </mesh>
        </group>
      ))}

      {/* Swaying reeds & cattails */}
      <group ref={reedsRef}>
        {reeds.map(([rx, rz, h, rotY], i) => (
          <group key={i} position={[rx, -0.16, rz]} rotation={[0, rotY, 0]}>
            <mesh position={[0, h * 0.5, 0]} material={mats.reed} castShadow>
              <cylinderGeometry args={[0.016, 0.026, h, 5]} />
            </mesh>
            {/* Side blade leaf */}
            <mesh position={[0.04, h * 0.36, 0]} rotation={[0, 0, -0.32]} material={mats.reed}>
              <boxGeometry args={[0.022, h * 0.48, 0.008]} />
            </mesh>
            {i % 2 === 0 && (
              <mesh position={[0, h * 0.88, 0]} material={mats.cattail}>
                <capsuleGeometry args={[0.032, 0.14, 4, 8]} />
              </mesh>
            )}
          </group>
        ))}
      </group>

      {/* Floating notched lily pads & blossoms near shoreline */}
      <group ref={lilyPadsRef}>
        {lilyPads.map((pad, idx) => (
          <group key={idx} position={pad.pos} rotation={[0, pad.rotY, 0]}>
            <mesh material={mats.lilyPad} receiveShadow>
              <cylinderGeometry args={[pad.r, pad.r * 0.96, 0.02, 14, 1, false, 0.3, Math.PI * 1.82]} />
            </mesh>
            {pad.hasFlower && (
              <group position={[0.03, 0.025, 0.02]}>
                {[0, 1, 2, 3, 4].map((p) => (
                  <mesh
                    key={p}
                    rotation={[0.45, (p / 5) * Math.PI * 2, 0]}
                    position={[Math.sin((p / 5) * Math.PI * 2) * 0.03, 0.02, Math.cos((p / 5) * Math.PI * 2) * 0.03]}
                    scale={[0.65, 1.15, 0.45]}
                    material={mats.lotusPetal}
                  >
                    <sphereGeometry args={[0.042, 6, 6]} />
                  </mesh>
                ))}
                <mesh position={[0, 0.03, 0]}>
                  <sphereGeometry args={[0.022, 6, 6]} />
                  <meshStandardMaterial color="#FFE066" emissive="#FFB830" emissiveIntensity={0.35} />
                </mesh>
              </group>
            )}
          </group>
        ))}
      </group>
    </group>
  )
}

function WaterSurface({ width = BAY_EXPANDED_WIDTH, depth = BAY_EXPANDED_DEPTH }) {
  const surfaceGeoRef = useRef(null)
  const foamNorthRef = useRef(null)
  const foamWestRef = useRef(null)
  const foamMatNorthRef = useRef(null)
  const foamMatWestRef = useRef(null)
  const shimmerRef = useRef(null)

  const segX = 32
  const segZ = 24

  const causticsTex = useMemo(() => {
    const tex = getWaterCausticsTexture(7, 6).clone()
    tex.needsUpdate = true
    return tex
  }, [])

  const rippleBumpTex = useMemo(() => createSoftOceanRippleTexture(5, 4), [])

  const shimmerTex = useMemo(() => {
    const tex = getWaterCausticsTexture(5, 4).clone()
    tex.needsUpdate = true
    return tex
  }, [])

  const foamTex = useMemo(() => {
    const tex = getWaterFoamTexture(5, 1).clone()
    tex.needsUpdate = true
    return tex
  }, [])

  const pilingFoamTex = useMemo(() => {
    const tex = getWaterFoamTexture(2, 2).clone()
    tex.needsUpdate = true
    return tex
  }, [])

  // Soft 1D fade on BOTH edges of shoreline foam strip so it never shows a sharp line
  const shoreFoamAlphaTex = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 4
    c.height = 64
    const ctx = c.getContext('2d')
    const g = ctx.createLinearGradient(0, 0, 0, 64)
    g.addColorStop(0.0, '#000000')
    g.addColorStop(0.25, '#999999')
    g.addColorStop(0.55, '#555555')
    g.addColorStop(1.0, '#000000')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 4, 64)
    const tex = new THREE.CanvasTexture(c)
    tex.wrapS = THREE.ClampToEdgeWrapping
    tex.wrapT = THREE.ClampToEdgeWrapping
    tex.needsUpdate = true
    return tex
  }, [])

  // Pre-store base XY coords and color buffer on plane geometry so useFrame mutates Z & crest colors without allocations
  const baseGrid = useMemo(() => {
    const count = (segX + 1) * (segZ + 1)
    const bx = new Float32Array(count)
    const by = new Float32Array(count)
    const colors = new Float32Array(count * 3)
    for (let iz = 0; iz <= segZ; iz++) {
      const py = (0.5 - iz / segZ) * depth // plane local +Y maps to world -Z after -PI/2 X rotation
      for (let ix = 0; ix <= segX; ix++) {
        const px = (ix / segX - 0.5) * width
        const idx = iz * (segX + 1) + ix
        bx[idx] = px
        by[idx] = py
        colors[idx * 3] = 0.35
        colors[idx * 3 + 1] = 0.88
        colors[idx * 3 + 2] = 0.95
      }
    }
    return { bx, by, colors, count }
  }, [width, depth])

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime()

    // Counter-scrolling dual caustic layers for organic water depth
    causticsTex.offset.x = (t * 0.032) % 1
    causticsTex.offset.y = (t * 0.022) % 1
    shimmerTex.offset.x = (-t * 0.021) % 1
    shimmerTex.offset.y = (t * 0.017) % 1

    foamTex.offset.x = (t * 0.048) % 1
    foamTex.offset.y = Math.sin(t * 1.1) * 0.12
    pilingFoamTex.offset.x = (-t * 0.04) % 1

    // Pulsing & washing shoreline foam bands
    const wash = Math.sin(t * 1.55)
    if (foamNorthRef.current) {
      foamNorthRef.current.position.z = -depth * 0.5 + 0.72 + wash * 0.14
    }
    if (foamWestRef.current) {
      foamWestRef.current.position.x = -width * 0.5 + 0.72 + Math.cos(t * 1.45) * 0.14
    }
    if (foamMatNorthRef.current) {
      foamMatNorthRef.current.opacity = 0.30 + wash * 0.12
    }
    if (foamMatWestRef.current) {
      foamMatWestRef.current.opacity = 0.30 + Math.cos(t * 1.45) * 0.12
    }

    if (shimmerRef.current) {
      shimmerRef.current.position.y = -0.39 + Math.sin(t * 1.4) * 0.014
    }

    // Mutate vertex wave displacement, analytical normals & crest-to-trough shading in-place
    const geo = surfaceGeoRef.current
    if (geo) {
      if (!geo.attributes.color) {
        geo.setAttribute('color', new THREE.BufferAttribute(baseGrid.colors, 3))
      }
      const posAttr = geo.attributes.position
      const normAttr = geo.attributes.normal
      const colAttr = geo.attributes.color
      const { bx, by, count } = baseGrid
      for (let i = 0; i < count; i++) {
        const x = bx[i]
        const y = by[i]
        const { h, dhdx, dhdy } = sampleBayWave(x, y, t, depth)
        posAttr.setZ(i, h)

        const nx = -dhdx
        const ny = -dhdy
        const nz = 1
        const invLen = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz)
        normAttr.setXYZ(i, nx * invLen, ny * invLen, nz * invLen)

        // Smooth crest-to-trough wave color: deep teal troughs -> turquoise mid -> bright seafoam crests
        const u = Math.max(0, Math.min(1, (h + 0.11) / 0.22))
        const crest = u * u
        const r = 0.12 + u * 0.30 + crest * 0.52
        const g = 0.62 + u * 0.28 + crest * 0.09
        const b = 0.78 + u * 0.16 + crest * 0.06
        colAttr.setXYZ(i, r, g, b)
      }
      posAttr.needsUpdate = true
      normAttr.needsUpdate = true
      colAttr.needsUpdate = true
    }
  })

  return (
    <group position={[BAY_OFFSET_X, 0, BAY_OFFSET_Z]}>
      {/* Crystal-clear turquoise ocean surface unified with stream caustics so underwater depth is visible */}
      <mesh position={[0, -0.35, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2} receiveShadow>
        <planeGeometry ref={surfaceGeoRef} args={[width, depth, segX, segZ]} />
        <meshStandardMaterial
          color="#FFFFFF"
          vertexColors
          map={causticsTex}
          bumpMap={rippleBumpTex}
          bumpScale={0.03}
          emissive="#1CA5BF"
          emissiveIntensity={0.14}
          roughness={0.05}
          metalness={0.25}
          transparent
          opacity={0.48}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Secondary counter-scrolling subsurface caustic shimmer sheet */}
      <mesh ref={shimmerRef} position={[0, -0.39, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
        <planeGeometry args={[width - 0.12, depth - 0.12]} />
        <meshBasicMaterial
          color="#9FF7FF"
          map={shimmerTex}
          transparent
          opacity={0.10}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Animated shoreline wash & foam lapping against North (-Z) & West (-X) banks */}
      <mesh ref={foamNorthRef} position={[0, -0.326, -depth * 0.5 + 0.52]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[width - 0.3, 1.05]} />
        <meshBasicMaterial
          ref={foamMatNorthRef}
          color="#F2FEFF"
          map={foamTex}
          alphaMap={shoreFoamAlphaTex}
          transparent
          opacity={0.5}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh ref={foamWestRef} position={[-width * 0.5 + 0.52, -0.326, 0]} rotation={[-Math.PI / 2, 0, -Math.PI / 2]}>
        <planeGeometry args={[depth - 0.3, 1.05]} />
        <meshBasicMaterial
          ref={foamMatWestRef}
          color="#F2FEFF"
          map={foamTex}
          alphaMap={shoreFoamAlphaTex}
          transparent
          opacity={0.46}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Subtle animated foam collars around pier pilings */}
      {PILING_LOCAL_POSITIONS.map(([px, pz], idx) => (
        <mesh
          key={idx}
          position={[PIER_OFFSET_X + px - BAY_OFFSET_X, -0.326, pz - BAY_OFFSET_Z]}
          rotation={[-Math.PI / 2, 0, idx * 0.7]}
        >
          <ringGeometry args={[0.14, 0.34, 16]} />
          <meshBasicMaterial
            color="#E8FDFF"
            map={pilingFoamTex}
            transparent
            opacity={0.48}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}

      {/* Crisp glowing meniscus edge lines on front/left/right cutaway rim */}
      <mesh position={[0, -0.35, depth * 0.5]}>
        <boxGeometry args={[width, 0.048, 0.048]} />
        <meshBasicMaterial color="#A8F9FF" transparent opacity={0.82} />
      </mesh>
      <mesh position={[width * 0.5, -0.35, 0]}>
        <boxGeometry args={[0.048, 0.048, depth]} />
        <meshBasicMaterial color="#A8F9FF" transparent opacity={0.82} />
      </mesh>
      <mesh position={[-width * 0.5, -0.35, 0]}>
        <boxGeometry args={[0.048, 0.048, depth]} />
        <meshBasicMaterial color="#A8F9FF" transparent opacity={0.82} />
      </mesh>
    </group>
  )
}

function UnderwaterVolumeAndSeabed({ width = BAY_EXPANDED_WIDTH, depth = BAY_EXPANDED_DEPTH, shallow = false, diving = false }) {
  const height = shallow ? 1.5 : 12.15
  const centerY = -0.35 - height * 0.5

  const toonGrad = useMemo(() => getToonGradient(4), [])
  const sandTex = useMemo(() => getSandSeabedTexture(4, 4), [])
  const earthTex = useMemo(() => getEarthStrataTexture(4, 1), [])
  const wallTex = useMemo(() => getDepthWallTexture(shallow), [shallow])
  const seabedCausticsTex = useMemo(() => {
    if (shallow) return null
    const tex = getWaterCausticsTexture(4, 4).clone()
    tex.needsUpdate = true
    return tex
  }, [shallow])

  useFrame(({ clock }) => {
    if (!seabedCausticsTex) return
    const t = clock.getElapsedTime()
    seabedCausticsTex.offset.set(t * 0.024, Math.sin(t * 0.35) * 0.04 + t * 0.015)
  })

  // Sculpted sandy seabed dune BufferGeometry around y = -12.5
  const duneGeometry = useMemo(() => {
    if (shallow) return null
    const segX = 44
    const segZ = 34
    const geo = new THREE.PlaneGeometry(width, depth, segX, segZ)
    geo.rotateX(-Math.PI / 2)

    const pos = geo.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const z = pos.getZ(i)

      // Smooth rolling dunes + current ripple undulation
      let y =
        -12.5 +
        Math.sin(x * 0.72 + z * 0.35) * 0.14 +
        Math.cos(z * 0.85 - x * 0.45) * 0.12 +
        Math.sin(x * 2.1 + z * 1.4) * 0.03

      // Subtle rising sandbar bank along rear (-Z) and far corners
      if (z < -2.6 - BAY_OFFSET_Z) {
        y += (-2.6 - BAY_OFFSET_Z - z) * 0.09
      }

      // Stepped sandy mounds anchoring pier pilings
      for (let p = 0; p < PILING_LOCAL_POSITIONS.length; p++) {
        const px = PIER_OFFSET_X + PILING_LOCAL_POSITIONS[p][0] - BAY_OFFSET_X
        const pz = PILING_LOCAL_POSITIONS[p][1] - BAY_OFFSET_Z
        const d2 = (x - px) * (x - px) + (z - pz) * (z - pz)
        if (d2 < 1.3) {
          y += Math.exp(-d2 * 2.4) * 0.16
        }
      }

      // Gently flatten near sunken arch foundation (2.6, -0.4) so plinths seat solidly
      const adx = x - (2.6 - BAY_OFFSET_X)
      const adz = z - (-0.4 - BAY_OFFSET_Z)
      const archDist2 = adx * adx + adz * adz
      if (archDist2 < 3.2) {
        const blend = Math.max(0, 1 - archDist2 / 3.2)
        y = y * (1 - blend * 0.65) + -12.48 * (blend * 0.65)
      }

      pos.setY(i, y)
    }
    pos.needsUpdate = true
    geo.computeVertexNormals()
    return geo
  }, [width, depth, shallow])

  const wallMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: wallTex,
        transparent: true,
        opacity: shallow ? 0.28 : diving ? 0.36 : 0.24,
        depthWrite: false,
        side: diving ? THREE.DoubleSide : THREE.FrontSide,
      }),
    [wallTex, shallow, diving]
  )

  return (
    <group position={[BAY_OFFSET_X, 0, BAY_OFFSET_Z]}>
      {/* Translucent ocean cutaway volume (BackSide encloses the diver in deep dark abyssal ocean when inside) */}
      <mesh position={[0, centerY, 0]} renderOrder={4}>
        <boxGeometry args={[width, height, depth]} />
        <meshPhysicalMaterial
          color={shallow ? '#32C3D8' : diving ? '#042030' : '#0D5E7E'}
          emissive={shallow ? '#0C4F6B' : diving ? '#02101A' : '#08374E'}
          emissiveIntensity={shallow ? 0.14 : diving ? 0.22 : 0.18}
          roughness={0.14}
          metalness={0.02}
          transparent
          opacity={shallow ? 0.20 : diving ? 0.72 : 0.22}
          depthWrite={false}
          side={THREE.BackSide}
        />
      </mesh>

      {/* Dark abyssal underwater trench walls sealing North & West sides down to seabed when diving (hides brown dirt & sky gap) */}
      {diving && !shallow && (
        <>
          <mesh position={[0, -6.75, -depth * 0.5 + 0.04]} receiveShadow>
            <planeGeometry args={[width, 13.0]} />
            <meshStandardMaterial color="#072231" roughness={0.94} metalness={0.05} />
          </mesh>
          <mesh position={[-width * 0.5 + 0.04, -6.75, 0]} rotation={[0, Math.PI / 2, 0]} receiveShadow>
            <planeGeometry args={[depth, 13.0]} />
            <meshStandardMaterial color="#061D2B" roughness={0.94} metalness={0.05} />
          </mesh>
        </>
      )}

      {/* Translucent turquoise gradient depth walls on front, left, right cutaway faces */}
      <mesh position={[0, centerY, depth * 0.5 + 0.005]} material={wallMat} renderOrder={5}>
        <planeGeometry args={[width, height]} />
      </mesh>
      <mesh position={[width * 0.5 + 0.005, centerY, 0]} rotation={[0, Math.PI / 2, 0]} material={wallMat} renderOrder={5}>
        <planeGeometry args={[depth, height]} />
      </mesh>
      <mesh position={[-width * 0.5 - 0.005, centerY, 0]} rotation={[0, -Math.PI / 2, 0]} material={wallMat} renderOrder={5}>
        <planeGeometry args={[depth, height]} />
      </mesh>

      {shallow ? (
        /* Shallow sandbar floor in 'surface' mode so pilings ground cleanly */
        <mesh position={[0, -1.87, 0]} receiveShadow>
          <boxGeometry args={[width, 0.1, depth]} />
          <meshToonMaterial color="#C8A976" map={sandTex} gradientMap={toonGrad} />
        </mesh>
      ) : (
        <>
          {/* Sculpted sandy seabed dunes around y = -12.5 */}
          {duneGeometry && (
            <mesh geometry={duneGeometry} receiveShadow>
              <meshStandardMaterial color="#FFFFFF" map={sandTex} roughness={0.86} metalness={0} />
            </mesh>
          )}

          {/* Animated scrolling underwater caustic light projection on seabed */}
          {seabedCausticsTex && (
            <mesh position={[0, -12.28, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
              <planeGeometry args={[width - 0.16, depth - 0.16]} />
              <meshBasicMaterial
                map={seabedCausticsTex}
                color="#8CF7FF"
                transparent
                opacity={0.28}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
              />
            </mesh>
          )}

          {/* Solid seabed cutaway base slab below dune troughs */}
          <mesh position={[0, -12.72, 0]} receiveShadow>
            <boxGeometry args={[width, 0.28, depth]} />
            <meshStandardMaterial color="#FFFFFF" map={sandTex} roughness={0.88} metalness={0} />
          </mesh>

          {/* Earthy geological strata cutaway crust under seabed */}
          <mesh position={[0, -13.12, 0]} receiveShadow>
            <boxGeometry args={[width, 0.54, depth]} />
            <meshStandardMaterial color="#FFFFFF" map={earthTex} roughness={0.9} metalness={0} />
          </mesh>
        </>
      )}
    </group>
  )
}

function FlutedColumn({ position, rotation = [0, 0, 0], height = 1.2, radius = 0.23, stoneMat, mossMat, toonGrad }) {
  const fluteCount = 8
  return (
    <group position={position} rotation={rotation}>
      <mesh position={[0, height * 0.5, 0]} material={stoneMat} castShadow receiveShadow>
        <cylinderGeometry args={[radius * 0.92, radius, height, 10]} />
      </mesh>
      {/* Vertical fluting ribs */}
      {Array.from({ length: fluteCount }).map((_, i) => {
        const a = (i / fluteCount) * Math.PI * 2
        return (
          <mesh
            key={i}
            position={[Math.cos(a) * radius * 0.94, height * 0.5, Math.sin(a) * radius * 0.94]}
            material={stoneMat}
          >
            <cylinderGeometry args={[0.025, 0.028, height * 0.94, 5]} />
          </mesh>
        )
      })}
      {/* Base ring */}
      <mesh position={[0, 0.06, 0]} material={stoneMat} receiveShadow>
        <cylinderGeometry args={[radius * 1.15, radius * 1.22, 0.12, 10]} />
      </mesh>
      {/* Mossy top fracture */}
      <mesh position={[0, height + 0.01, 0]} rotation={[0.12, 0.4, -0.08]} scale={[1, 0.35, 1]} material={mossMat}>
        <dodecahedronGeometry args={[radius * 0.9, 0]} />
      </mesh>
      {/* Accent moss collar */}
      <mesh position={[0, 0.15, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[radius * 1.02, 0.032, 6, 12]} />
        <meshToonMaterial color="#4D8E43" gradientMap={toonGrad} />
      </mesh>
    </group>
  )
}

function SunkenRuins() {
  const toonGrad = useMemo(() => getToonGradient(4), [])
  const stoneTex = useMemo(() => getMossyStoneTexture('mossy', 1, 1), [])
  const carvedTex = useMemo(() => getMossyStoneTexture('carved', 1, 1), [])
  const stoneBump = useMemo(() => getStoneBumpTexture(1, 1), [])
  const leafTex = useMemo(() => getFoliageLeafTexture('#4A9244'), [])

  const mats = useMemo(() => {
    const stone = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      map: stoneTex,
      bumpMap: stoneBump,
      bumpScale: 0.05,
      roughness: 0.85,
      metalness: 0,
    })
    const stoneDark = new THREE.MeshStandardMaterial({
      color: '#EAE7DC',
      map: stoneTex,
      bumpMap: stoneBump,
      bumpScale: 0.05,
      roughness: 0.87,
      metalness: 0,
    })
    const carved = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      map: carvedTex,
      bumpMap: stoneBump,
      bumpScale: 0.05,
      roughness: 0.85,
      metalness: 0,
    })
    const moss = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      map: leafTex,
      roughness: 0.82,
      metalness: 0,
    })
    const rune = new THREE.MeshStandardMaterial({
      color: '#2EE8FF',
      emissive: '#2EE8FF',
      emissiveIntensity: 1.7,
      roughness: 0.18,
    })
    return { stone, stoneDark, carved, moss, rune }
  }, [stoneTex, carvedTex, stoneBump, leafTex])

  const archBlocks = useMemo(() => {
    const blocks = []
    const count = 9
    for (let i = 0; i < count; i++) {
      const a = (i / (count - 1)) * Math.PI
      const radius = 1.25
      const x = Math.cos(a) * radius
      const y = Math.sin(a) * radius
      blocks.push({ x, y, rotZ: a - Math.PI / 2, isMossy: i % 2 === 0 })
    }
    return blocks
  }, [])

  return (
    <group>
      {/* Sunken Mossy Stone Arch at right-rear seabed (2.6, -12.5, -0.4) */}
      <group position={[2.6, -12.5, -0.4]} rotation={[0, -0.48, 0]}>
        {/* Stepped base plinths */}
        <mesh position={[-1.25, 0.2, 0]} material={mats.stoneDark} castShadow receiveShadow>
          <boxGeometry args={[0.76, 0.42, 0.76]} />
        </mesh>
        <mesh position={[1.25, 0.2, 0]} material={mats.stoneDark} castShadow receiveShadow>
          <boxGeometry args={[0.76, 0.42, 0.76]} />
        </mesh>

        {/* Fluted arch pillars */}
        <FlutedColumn
          position={[-1.25, 0.4, 0]}
          height={1.65}
          radius={0.26}
          stoneMat={mats.stone}
          mossMat={mats.moss}
          toonGrad={toonGrad}
        />
        <FlutedColumn
          position={[1.25, 0.4, 0]}
          height={1.65}
          radius={0.26}
          stoneMat={mats.stone}
          mossMat={mats.moss}
          toonGrad={toonGrad}
        />

        {/* Arch voussoir blocks with mossy caps */}
        <group position={[0, 2.04, 0]}>
          {archBlocks.map((b, i) => (
            <group key={i} position={[b.x, b.y, 0]} rotation={[0, 0, b.rotZ]}>
              <mesh material={b.isMossy ? mats.carved : mats.stone} castShadow receiveShadow>
                <boxGeometry args={[0.43, 0.35, 0.5]} />
              </mesh>
              {b.isMossy && (
                <mesh position={[0, 0.18, 0]} material={mats.moss}>
                  <boxGeometry args={[0.37, 0.08, 0.44]} />
                </mesh>
              )}
            </group>
          ))}
        </group>

        {/* Hanging sea moss / algae vines under arch */}
        {[-0.7, 0.65].map((vx, vi) => (
          <mesh key={vi} position={[vx, 2.58, 0.22]} material={mats.moss}>
            <capsuleGeometry args={[0.045, 0.34, 4, 6]} />
          </mesh>
        ))}

        {/* Glowing cyan keystone rune inside arch */}
        <mesh position={[0, 3.24, 0.27]} material={mats.rune}>
          <octahedronGeometry args={[0.14, 0]} />
        </mesh>
      </group>

      {/* Broken upright & fallen fluted columns */}
      <FlutedColumn
        position={[0.15, -12.5, 2.1]}
        height={1.25}
        radius={0.24}
        stoneMat={mats.stone}
        mossMat={mats.moss}
        toonGrad={toonGrad}
      />
      <FlutedColumn
        position={[0.92, -12.28, 1.72]}
        rotation={[0.25, 0.4, Math.PI / 2]}
        height={1.15}
        radius={0.21}
        stoneMat={mats.stoneDark}
        mossMat={mats.moss}
        toonGrad={toonGrad}
      />
      <FlutedColumn
        position={[-1.95, -12.32, 2.4]}
        rotation={[0.15, -0.6, Math.PI / 2 - 0.1]}
        height={1.35}
        radius={0.21}
        stoneMat={mats.stone}
        mossMat={mats.moss}
        toonGrad={toonGrad}
      />

      {/* 3 Glowing cyan seabed rune pedestals */}
      {[
        [-0.35, -12.5, 0.9],
        [1.55, -12.5, 2.05],
        [3.35, -12.5, 1.55],
      ].map(([px, py, pz], idx) => (
        <group key={idx} position={[px, py, pz]}>
          <mesh position={[0, 0.14, 0]} material={mats.stoneDark} castShadow receiveShadow>
            <boxGeometry args={[0.78, 0.28, 0.78]} />
          </mesh>
          <mesh position={[0, 0.48, 0]} material={mats.carved} castShadow receiveShadow>
            <boxGeometry args={[0.52, 0.42, 0.52]} />
          </mesh>
          <mesh position={[0, 0.71, 0]} material={mats.rune}>
            <boxGeometry args={[0.42, 0.06, 0.42]} />
          </mesh>
          <mesh position={[0, 0.97, 0]} material={mats.rune}>
            <octahedronGeometry args={[0.135, 0]} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

function StaghornCoral({ position, color, scale = 1, stoneMat, toonGrad }) {
  const mat = useMemo(
    () =>
      new THREE.MeshToonMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.58,
        gradientMap: toonGrad,
      }),
    [color, toonGrad]
  )

  const branches = useMemo(
    () => [
      { pos: [0, 0.34, 0], rot: [0.06, 0, 0.12], h: 0.46, r: 0.055 },
      { pos: [-0.14, 0.52, 0.06], rot: [0.15, 0.2, 0.52], h: 0.34, r: 0.04 },
      { pos: [0.15, 0.54, -0.05], rot: [-0.12, -0.1, -0.48], h: 0.36, r: 0.042 },
      { pos: [0.04, 0.44, 0.14], rot: [0.46, 0.1, -0.1], h: 0.3, r: 0.038 },
      { pos: [-0.22, 0.68, 0.08], rot: [0.1, 0.1, 0.22], h: 0.24, r: 0.03 },
      { pos: [0.24, 0.7, -0.08], rot: [-0.1, 0, -0.2], h: 0.24, r: 0.03 },
    ],
    []
  )

  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.1, 0]} material={stoneMat} castShadow receiveShadow>
        <dodecahedronGeometry args={[0.32, 1]} />
      </mesh>
      {branches.map((b, i) => (
        <group key={i} position={b.pos} rotation={b.rot}>
          <mesh material={mat}>
            <capsuleGeometry args={[b.r, b.h, 4, 8]} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

function BrainCoral({ position, color, scale = 1, stoneMat, toonGrad }) {
  const brainTex = useMemo(() => getBrainCoralTexture(color), [color])
  const mat = useMemo(
    () =>
      new THREE.MeshToonMaterial({
        color,
        map: brainTex,
        emissive: color,
        emissiveIntensity: 0.42,
        gradientMap: toonGrad,
      }),
    [color, brainTex, toonGrad]
  )

  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.08, 0]} material={stoneMat} receiveShadow>
        <dodecahedronGeometry args={[0.36, 1]} />
      </mesh>
      <mesh position={[0, 0.24, 0]} scale={[1.15, 0.76, 1.05]} material={mat}>
        <sphereGeometry args={[0.3, 14, 10]} />
      </mesh>
      <mesh position={[-0.22, 0.18, 0.14]} scale={[0.9, 0.72, 0.9]} material={mat}>
        <sphereGeometry args={[0.18, 10, 8]} />
      </mesh>
      <mesh position={[0.21, 0.19, -0.1]} scale={[0.92, 0.74, 0.92]} material={mat}>
        <sphereGeometry args={[0.2, 10, 8]} />
      </mesh>
    </group>
  )
}

function BioluminescentCoralsAndKelp() {
  const kelpGroupRef = useRef(null)

  const toonGrad = useMemo(() => getToonGradient(4), [])
  const stoneTex = useMemo(() => getMossyStoneTexture('mossy', 1, 1), [])
  const kelpTex = useMemo(() => getFoliageLeafTexture('#2B8C68'), [])

  const stoneMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        map: stoneTex,
        roughness: 0.86,
        metalness: 0,
      }),
    [stoneTex]
  )

  const kelpMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        map: kelpTex,
        roughness: 0.8,
        metalness: 0,
      }),
    [kelpTex]
  )

  const kelpStalks = useMemo(
    () => [
      { pos: [-4.65, -12.5, -2.1], h: 5.2, phase: 0.0 },
      { pos: [-4.22, -12.5, -1.55], h: 6.0, phase: 0.9 },
      { pos: [-4.72, -12.5, 0.85], h: 4.6, phase: 1.7 },
      { pos: [-4.28, -12.5, 1.45], h: 5.6, phase: 2.3 },
      { pos: [6.85, -12.5, -2.3], h: 5.3, phase: 0.4 },
      { pos: [7.45, -12.5, -1.4], h: 5.8, phase: 1.3 },
      { pos: [6.4, -12.5, 4.2], h: 4.7, phase: 2.8 },
      { pos: [-2.85, -12.5, -3.2], h: 4.9, phase: 1.1 },
    ],
    []
  )

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime()
    if (kelpGroupRef.current) {
      const stalks = kelpGroupRef.current.children
      for (let i = 0; i < stalks.length; i++) {
        const phase = kelpStalks[i].phase
        const segs = stalks[i].children
        for (let s = 0; s < segs.length; s++) {
          segs[s].rotation.z = Math.sin(t * 1.45 + phase + s * 0.55) * (0.09 + s * 0.042)
          segs[s].rotation.x = Math.cos(t * 1.1 + phase + s * 0.4) * 0.055
        }
      }
    }
  })

  return (
    <group>
      {/* Tall swaying kelp ribbons with side fronds */}
      <group ref={kelpGroupRef}>
        {kelpStalks.map((k, idx) => {
          const segH = k.h / 4
          return (
            <group key={idx} position={k.pos}>
              {[0, 1, 2, 3].map((s) => (
                <group key={s} position={[0, s * segH, 0]}>
                  <mesh position={[0, segH * 0.5, 0]} scale={[1 - s * 0.14, 1, 0.28]} material={kelpMat}>
                    <capsuleGeometry args={[0.1, segH * 0.82, 4, 8]} />
                  </mesh>
                  {/* Side ribbon frond */}
                  <mesh
                    position={[s % 2 === 0 ? 0.14 : -0.14, segH * 0.55, 0]}
                    rotation={[0, 0, s % 2 === 0 ? -0.48 : 0.48]}
                    scale={[0.6, 1, 0.22]}
                    material={kelpMat}
                  >
                    <capsuleGeometry args={[0.065, segH * 0.45, 3, 6]} />
                  </mesh>
                </group>
              ))}
            </group>
          )
        })}
      </group>

      {/* Multi-branch glowing pink / orange / blue staghorn corals */}
      <StaghornCoral position={[-3.3, -12.46, 2.3]} color="#FF6FA5" scale={1.15} stoneMat={stoneMat} toonGrad={toonGrad} />
      <StaghornCoral position={[-2.55, -12.46, 3.05]} color="#FF8A4C" scale={1.0} stoneMat={stoneMat} toonGrad={toonGrad} />
      <StaghornCoral position={[0.45, -12.46, 3.05]} color="#2EE8FF" scale={0.95} stoneMat={stoneMat} toonGrad={toonGrad} />
      <StaghornCoral position={[2.2, -12.46, 2.9]} color="#FF6FA5" scale={1.08} stoneMat={stoneMat} toonGrad={toonGrad} />
      <StaghornCoral position={[4.15, -12.46, -0.7]} color="#2EE8FF" scale={1.02} stoneMat={stoneMat} toonGrad={toonGrad} />

      {/* Sculpted glowing brain corals */}
      <BrainCoral position={[-3.9, -12.46, 1.15]} color="#FF6FA5" scale={1.0} stoneMat={stoneMat} toonGrad={toonGrad} />
      <BrainCoral position={[3.85, -12.46, 0.85]} color="#2EE8FF" scale={1.08} stoneMat={stoneMat} toonGrad={toonGrad} />
      <BrainCoral position={[-1.15, -12.46, -2.05]} color="#FF8A4C" scale={0.95} stoneMat={stoneMat} toonGrad={toonGrad} />
    </group>
  )
}

function UnderwaterGodRays() {
  const raysRef = useRef(null)
  const rayTex = useMemo(() => getGodRayTexture(), [])

  const rays = useMemo(
    () => [
      { pos: [-2.8, -6.0, -0.8], rot: [0.06, 0.2, -0.18], topR: 0.45, botR: 1.85, h: 11.4, phase: 0.0 },
      { pos: [-0.4, -6.1, 0.4], rot: [0.08, -0.1, -0.16], topR: 0.55, botR: 2.15, h: 11.5, phase: 1.2 },
      { pos: [1.9, -6.05, -0.5], rot: [0.04, 0.15, -0.2], topR: 0.5, botR: 2.0, h: 11.4, phase: 2.4 },
      { pos: [3.2, -5.95, 1.1], rot: [-0.05, 0.1, -0.15], topR: 0.4, botR: 1.7, h: 11.2, phase: 3.6 },
    ],
    []
  )

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime()
    if (raysRef.current) {
      const children = raysRef.current.children
      for (let i = 0; i < children.length; i++) {
        const phase = rays[i].phase
        children[i].material.opacity = 0.11 + Math.sin(t * 0.9 + phase) * 0.04
        children[i].rotation.z = rays[i].rot[2] + Math.sin(t * 0.55 + phase) * 0.025
      }
    }
  })

  return (
    <group ref={raysRef}>
      {rays.map((r, idx) => (
        <mesh key={idx} position={r.pos} rotation={r.rot}>
          <cylinderGeometry args={[r.topR, r.botR, r.h, 16, 1, true]} />
          <meshBasicMaterial
            color="#8CF9FF"
            map={rayTex}
            transparent
            opacity={0.13}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}
    </group>
  )
}

function RisingBubbles({ count = 48 }) {
  const meshRef = useRef(null)

  const bubbleData = useMemo(() => {
    const x = new Float32Array(count)
    const z = new Float32Array(count)
    const speed = new Float32Array(count)
    const phase = new Float32Array(count)
    const scale = new Float32Array(count)

    // Concentrated stream origins near ruins, corals, and project nodes
    const streamOrigins = [
      [2.6, -0.4],
      [-0.35, 0.9],
      [1.55, 2.05],
      [-2.2, 0.8],
      [0.2, 1.35],
      [-3.3, 2.3],
    ]

    for (let i = 0; i < count; i++) {
      const s1 = Math.sin(i * 12.9898) * 43758.5453
      const s2 = Math.sin(i * 78.233) * 43758.5453
      const r1 = s1 - Math.floor(s1)
      const r2 = s2 - Math.floor(s2)

      if (i < count * 0.55) {
        const origin = streamOrigins[i % streamOrigins.length]
        x[i] = origin[0] + (r1 - 0.5) * 0.55
        z[i] = origin[1] + (r2 - 0.5) * 0.55
      } else {
        x[i] = -4.8 + r1 * 12.8
        z[i] = -3.6 + r2 * 9.6
      }
      speed[i] = 0.6 + (i % 5) * 0.18
      phase[i] = (i / count) * 7.6
      scale[i] = 0.042 + (i % 4) * 0.02
    }
    return { x, z, speed, phase, scale }
  }, [count])

  // Pre-allocated scratch matrix to ensure zero per-frame allocations
  const dummy = useMemo(() => new THREE.Object3D(), [])

  useFrame(({ clock }) => {
    if (!meshRef.current) return
    const t = clock.getElapsedTime()
    for (let i = 0; i < count; i++) {
      const span = 11.6
      const progress = (t * bubbleData.speed[i] + bubbleData.phase[i]) % span
      const by = -12.2 + progress
      const bx = bubbleData.x[i] + Math.sin(t * 2.2 + i) * 0.09
      const bz = bubbleData.z[i] + Math.cos(t * 1.9 + i) * 0.09
      dummy.position.set(bx, by, bz)
      dummy.scale.setScalar(bubbleData.scale[i])
      dummy.updateMatrix()
      meshRef.current.setMatrixAt(i, dummy.matrix)
    }
    meshRef.current.instanceMatrix.needsUpdate = true
  })

  return (
    <instancedMesh ref={meshRef} args={[null, null, count]}>
      <sphereGeometry args={[1, 8, 8]} />
      <meshStandardMaterial
        color="#BFF9FF"
        emissive="#2EE8FF"
        emissiveIntensity={0.45}
        roughness={0.1}
        transparent
        opacity={0.58}
      />
    </instancedMesh>
  )
}

function UnderwaterProjectBubbles({ divingDepth = 0 }) {
  // Normalize divingDepth whether passed in [0..1] or [0..12.5]
  const normalizedDepth = divingDepth > 1 ? Math.min(1, divingDepth / 12.5) : Math.max(0, divingDepth)
  const targetY = -0.35 - normalizedDepth * 11.6

  const layers = useMemo(
    () => [
      { pos: [-2.2, -3.2, 0.8], color: '#2EE8FF', variant: 'cube', phase: 0.0 },
      { pos: [0.2, -6.8, 1.35], color: '#FF6FA5', variant: 'ring', phase: 1.4 },
      { pos: [-1.45, -10.2, 0.45], color: '#9E6BFF', variant: 'crystal', phase: 2.7 },
    ],
    []
  )

  return (
    <group>
      {layers.map((layer, idx) => (
        <ProjectBubbleNode
          key={idx}
          position={layer.pos}
          color={layer.color}
          variant={layer.variant}
          phase={layer.phase}
          targetY={targetY}
        />
      ))}
    </group>
  )
}

function ProjectBubbleNode({ position, color, variant, phase, targetY }) {
  const groupRef = useRef(null)
  const coreRef = useRef(null)
  const ringRef = useRef(null)
  const pedestalRingRef = useRef(null)
  const ringMatRef = useRef(null)
  const pedestalMatRef = useRef(null)

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime()
    const dist = Math.abs(position[1] - targetY)
    const focus = Math.max(0, 1 - dist / 2.2)
    const targetScale = 1 + focus * 0.28

    if (groupRef.current) {
      groupRef.current.position.y = position[1] + Math.sin(t * 1.7 + phase) * 0.1
      const currentScale = groupRef.current.scale.x
      const nextScale = currentScale + (targetScale - currentScale) * 0.1
      groupRef.current.scale.setScalar(nextScale)
    }
    if (coreRef.current) {
      coreRef.current.rotation.y = t * 0.9 + phase
      coreRef.current.rotation.x = Math.sin(t * 0.7 + phase) * 0.25
    }
    if (ringRef.current) {
      ringRef.current.rotation.z = t * 0.6 + phase
      ringRef.current.rotation.x = Math.PI * 0.22 + Math.sin(t * 0.8 + phase) * 0.18
    }
    if (pedestalRingRef.current) {
      pedestalRingRef.current.rotation.z = -t * 0.85 + phase
    }
    if (ringMatRef.current) {
      ringMatRef.current.emissiveIntensity = 1.0 + focus * 1.5
    }
    if (pedestalMatRef.current) {
      pedestalMatRef.current.opacity = 0.26 + focus * 0.35
    }
  })

  return (
    <group ref={groupRef} position={position}>
      {/* Translucent iridescent outer project bubble */}
      <mesh>
        <sphereGeometry args={[0.62, 20, 16]} />
        <meshPhysicalMaterial
          color="#CFFBFF"
          emissive={color}
          emissiveIntensity={0.24}
          roughness={0.08}
          metalness={0.05}
          transparent
          opacity={0.26}
          depthWrite={false}
        />
      </mesh>

      {/* Outer glowing frame ring */}
      <mesh ref={ringRef}>
        <torusGeometry args={[0.66, 0.028, 10, 32]} />
        <meshStandardMaterial ref={ringMatRef} color={color} emissive={color} emissiveIntensity={1.1} roughness={0.2} />
      </mesh>

      {/* Luminous underwater project pedestal ring & hologram beam below bubble */}
      <group position={[0, -0.76, 0]}>
        <mesh ref={pedestalRingRef} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.48, 0.024, 8, 24]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.35} />
        </mesh>
        <mesh position={[0, 0.24, 0]}>
          <cylinderGeometry args={[0.42, 0.48, 0.48, 18, 1, true]} />
          <meshBasicMaterial
            ref={pedestalMatRef}
            color={color}
            transparent
            opacity={0.28}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>
      </group>

      {/* Inner 3D holographic project icon */}
      <group ref={coreRef}>
        {variant === 'cube' && (
          <>
            <mesh>
              <boxGeometry args={[0.34, 0.34, 0.34]} />
              <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.15} roughness={0.2} wireframe />
            </mesh>
            <mesh>
              <octahedronGeometry args={[0.16, 0]} />
              <meshStandardMaterial color="#FFFFFF" emissive={color} emissiveIntensity={1.65} />
            </mesh>
          </>
        )}
        {variant === 'ring' && (
          <mesh>
            <torusKnotGeometry args={[0.18, 0.045, 36, 8]} />
            <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.25} roughness={0.2} />
          </mesh>
        )}
        {variant === 'crystal' && (
          <>
            <mesh scale={[0.24, 0.36, 0.24]}>
              <octahedronGeometry args={[1, 0]} />
              <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.3} roughness={0.18} />
            </mesh>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.34, 0.018, 8, 24]} />
              <meshStandardMaterial color="#2EE8FF" emissive="#2EE8FF" emissiveIntensity={1.4} />
            </mesh>
          </>
        )}
      </group>
    </group>
  )
}

// ---------------------------------------------------------------------------
// FishingAndDiveZone — SE Coastal Pier + Underwater Diving Cross-Section
// ---------------------------------------------------------------------------
export const FishingAndDiveZone = memo(function FishingAndDiveZone({
  viewMode = 'both',
  divingDepth = 0,
  isDiving = false,
  ...props
}) {
  const showSurface = viewMode === 'both' || viewMode === 'surface'
  const showUnderwater = viewMode === 'both' || viewMode === 'underwater'
  const diving = isDiving || divingDepth > 0

  const surfaceFish = useMemo(
    () => [
      { color: '#3FD4E6', accentColor: '#2EE8FF', emblem: 'code', phaseOffset: 0.0, swimRadius: 1.65, swimSpeed: 0.65, swimCenter: [2.6, -0.95, -0.6] },
      { color: '#FFB347', accentColor: '#FFE082', emblem: 'gem', phaseOffset: 2.1, swimRadius: 1.95, swimSpeed: 0.55, swimCenter: [-2.4, -1.15, 1.4] },
      { color: '#FF6FA5', accentColor: '#FF9EC4', emblem: 'ring', phaseOffset: 4.0, swimRadius: 1.6, swimSpeed: 0.72, swimCenter: [4.6, -1.05, 3.1] },
      { color: '#9E6BFF', accentColor: '#C5A8FF', emblem: 'cube', phaseOffset: 1.3, swimRadius: 1.75, swimSpeed: 0.6, swimCenter: [0.4, -1.25, 3.6] },
    ],
    []
  )

  return (
    <group {...props}>
      {/* Surface Pier, Shoreline & Surface Fish */}
      {showSurface && (
        <group>
          <ShorelineEdge />
          <WoodenPier extendPilingsDeep={showUnderwater} />
          {surfaceFish.map((fish, idx) => (
            <ProjectFish key={idx} {...fish} />
          ))}
        </group>
      )}

      {/* Turquoise Shimmering Caustic Water Surface at y = -0.35 */}
      <WaterSurface />

      {/* Ocean Cutaway Volume & Sculpted Seabed Dunes */}
      <UnderwaterVolumeAndSeabed shallow={!showUnderwater} diving={diving} />

      {/* Deep Underwater Ruins, Corals, Kelp & Bubbles */}
      {showUnderwater && (
        <group>
          <SunkenRuins />
          <BioluminescentCoralsAndKelp />
          <RisingBubbles count={48} />
          {/* Underwater swimming fish near sunken arch */}
          <ProjectFish
            color="#2EE8FF"
            accentColor="#9FF8FF"
            emblem="gem"
            phaseOffset={0.8}
            swimRadius={1.35}
            swimSpeed={0.5}
            swimCenter={[2.6, -5.2, -0.2]}
          />
          <ProjectFish
            color="#FFB347"
            accentColor="#FFD180"
            emblem="code"
            phaseOffset={3.2}
            swimRadius={1.55}
            swimSpeed={0.48}
            swimCenter={[-2.2, -3.5, 1.6]}
          />
          {/* Subtle underwater cyan ambient fill near seabed ruins */}
          <pointLight position={[1.2, -10.2, 1.0]} color="#2EE8FF" intensity={2.6} distance={10.5} />
        </group>
      )}
    </group>
  )
})

export default FishingAndDiveZone
