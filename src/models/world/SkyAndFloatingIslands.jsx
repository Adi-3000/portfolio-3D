import React, { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { BirdFlock } from '../characters/CompanionsAndFauna.jsx'
import { useWorld } from '../../context/WorldContext.jsx'
import { createSolarSample, sampleSolarCycle } from '../../utils/solarCycle.js'
import {
  createPainterlyToonMaterial,
  getPainterlyGrassTexture,
  getPainterlyGrassBump,
  getFoliageLeafTexture,
  getWoodPlankTexture,
  getWoodBumpTexture,
  getMossyStoneTexture,
  getStoneBumpTexture,
  getEarthStrataTexture,
} from '../utils/stylizedMaterials.js'

// ---------------------------------------------------------------------------
// Module-level deterministic helpers & scratch objects (zero useFrame allocs)
// ---------------------------------------------------------------------------
const clamp = (v, min, max) => (v < min ? min : v > max ? max : v)
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1)
  return t * t * (3 - 2 * t)
}

function createRng(seed = 1) {
  let a = (Math.floor(seed * 9973) + 0x9e3779b9) >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const _dummy = new THREE.Object3D()
const _tmpColor = new THREE.Color()
const _tmpVecA = new THREE.Vector3()
const _tmpVecB = new THREE.Vector3()
const _upAxis = new THREE.Vector3(0, 1, 0)
const _tmpQuat = new THREE.Quaternion()

// ---------------------------------------------------------------------------
// 1. Sculpted Cloud Puff Geometry (Vertex-Colored Sunlit Top / Pastel Bottom)
// ---------------------------------------------------------------------------
let _cloudPuffGeo = null
function getCloudPuffGeometry() {
  if (_cloudPuffGeo) return _cloudPuffGeo

  const geo = new THREE.IcosahedronGeometry(1, 2)
  const pos = geo.attributes.position
  const colors = new Float32Array(pos.count * 3)

  const cTop = new THREE.Color('#FFF8EC')
  const cMid = new THREE.Color('#FCECD8')
  const cWarmUnder = new THREE.Color('#EBC9B4')
  const cLavenderUnder = new THREE.Color('#D6CBE0')
  const v = new THREE.Vector3()
  const col = new THREE.Color()

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i)
    const dir = _tmpVecA.copy(v).normalize()

    // Soft painterly billow displacement
    const lobe =
      1.0 +
      0.08 * Math.sin(dir.x * 3.6 + 0.5) * Math.cos(dir.z * 3.2 - 0.3) +
      0.05 * Math.cos(dir.y * 4.4 + dir.x * 2.1)
    v.multiplyScalar(lobe)

    // Gently cushion the underside so clouds rest on a soft flat base
    if (v.y < -0.22) {
      v.y = -0.22 + (v.y + 0.22) * 0.52
    }
    pos.setXYZ(i, v.x, v.y, v.z)

    // Smooth vertical gradient: #FFF8EC top -> #EBC9B4 / #D6CBE0 pastel underside
    const h = clamp((v.y + 0.65) / 1.55, 0, 1)
    if (h >= 0.52) {
      col.copy(cMid).lerp(cTop, (h - 0.52) / 0.48)
    } else {
      const underBlend = 0.5 + 0.5 * Math.sin(dir.x * 1.9 - dir.z * 1.6)
      _tmpColor.copy(cWarmUnder).lerp(cLavenderUnder, underBlend * 0.55)
      col.copy(_tmpColor).lerp(cMid, h / 0.52)
    }

    colors[i * 3 + 0] = col.r
    colors[i * 3 + 1] = col.g
    colors[i * 3 + 2] = col.b
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  _cloudPuffGeo = geo
  return _cloudPuffGeo
}

// ---------------------------------------------------------------------------
// 2. Sculpted Floating Sky-Island Geometry Builders
// ---------------------------------------------------------------------------
function buildFloatingIslandGeometries(seed, radiusX, radiusZ, depth) {
  const rng = createRng(seed)
  const N_THETA = 36
  const N_R = 10

  const boundaryRadii = new Float32Array(N_THETA)
  const p1 = rng() * Math.PI * 2
  const p2 = rng() * Math.PI * 2
  const p3 = rng() * Math.PI * 2

  for (let i = 0; i < N_THETA; i++) {
    const theta = (i / N_THETA) * Math.PI * 2
    const wobble =
      1.0 +
      0.13 * Math.sin(3 * theta + p1) +
      0.08 * Math.cos(5 * theta + p2) +
      0.04 * Math.sin(8 * theta + p3)
    const ellip =
      (radiusX * radiusZ) /
      Math.hypot(radiusZ * Math.cos(theta), radiusX * Math.sin(theta))
    boundaryRadii[i] = ellip * wobble
  }

  // --- A. Lush Sunlit Grass Top ---
  const topPos = []
  const topUvs = []
  const topCols = []
  const topIdx = []

  const cGrassSun = new THREE.Color('#FFFFFF')
  const cGrassMid = new THREE.Color('#EFF8DF')
  const cGrassRim = new THREE.Color('#CBE2AF')

  topPos.push(0, 0.24, 0)
  topUvs.push(0.5, 0.5)
  topCols.push(cGrassSun.r, cGrassSun.g, cGrassSun.b)

  const rimY = new Float32Array(N_THETA)
  for (let rIdx = 1; rIdx <= N_R; rIdx++) {
    const frac = rIdx / N_R
    for (let tIdx = 0; tIdx < N_THETA; tIdx++) {
      const theta = (tIdx / N_THETA) * Math.PI * 2
      const r = frac * boundaryRadii[tIdx]
      const x = r * Math.cos(theta)
      const z = r * Math.sin(theta)
      const mound = 0.24 * (1 - frac * frac) + 0.05 * Math.sin(theta * 4 + p1) * (1 - frac)
      const y = mound
      if (rIdx === N_R) rimY[tIdx] = y

      topPos.push(x, y, z)
      topUvs.push(0.5 + x / (radiusX * 2.2), 0.5 + z / (radiusZ * 2.2))

      _tmpColor.copy(cGrassSun).lerp(cGrassMid, frac * 0.55)
      if (frac > 0.72) {
        _tmpColor.lerp(cGrassRim, smoothstep(0.72, 1.0, frac) * 0.65)
      }
      topCols.push(_tmpColor.r, _tmpColor.g, _tmpColor.b)
    }
  }

  for (let tIdx = 0; tIdx < N_THETA; tIdx++) {
    const nextT = (tIdx + 1) % N_THETA
    topIdx.push(0, 1 + nextT, 1 + tIdx)
  }
  for (let rIdx = 1; rIdx < N_R; rIdx++) {
    const rowA = 1 + (rIdx - 1) * N_THETA
    const rowB = 1 + rIdx * N_THETA
    for (let tIdx = 0; tIdx < N_THETA; tIdx++) {
      const nextT = (tIdx + 1) % N_THETA
      topIdx.push(
        rowA + tIdx,
        rowA + nextT,
        rowB + nextT,
        rowA + tIdx,
        rowB + nextT,
        rowB + tIdx
      )
    }
  }

  const topGeo = new THREE.BufferGeometry()
  topGeo.setAttribute('position', new THREE.Float32BufferAttribute(topPos, 3))
  topGeo.setAttribute('uv', new THREE.Float32BufferAttribute(topUvs, 2))
  topGeo.setAttribute('color', new THREE.Float32BufferAttribute(topCols, 3))
  topGeo.setIndex(topIdx)
  topGeo.computeVertexNormals()

  // --- B. Overhanging Turf Rim ---
  const lipPos = []
  const lipUvs = []
  const lipCols = []
  const lipIdx = []
  const lipRings = [
    { dr: -0.14, dy: 0.02, col: new THREE.Color('#DDF2BD') },
    { dr: 0.14, dy: 0.03, col: new THREE.Color('#E9F7CF') },
    { dr: 0.18, dy: -0.16, col: new THREE.Color('#A6CF80') },
    { dr: 0.04, dy: -0.34, col: new THREE.Color('#77A856') },
    { dr: -0.16, dy: -0.3, col: new THREE.Color('#5C8742') },
  ]

  for (let l = 0; l < lipRings.length; l++) {
    const { dr, dy, col } = lipRings[l]
    for (let tIdx = 0; tIdx < N_THETA; tIdx++) {
      const theta = (tIdx / N_THETA) * Math.PI * 2
      const r = boundaryRadii[tIdx] + dr
      const wave = l === 2 || l === 3 ? 0.06 * Math.sin(theta * 11 + p2) : 0
      const x = r * Math.cos(theta)
      const z = r * Math.sin(theta)
      const y = rimY[tIdx] + dy + wave
      lipPos.push(x, y, z)
      lipUvs.push(0.5 + x / (radiusX * 2.2), 0.5 + z / (radiusZ * 2.2) + l * 0.04)
      lipCols.push(col.r, col.g, col.b)
    }
  }

  for (let l = 0; l < lipRings.length - 1; l++) {
    const rowA = l * N_THETA
    const rowB = (l + 1) * N_THETA
    for (let tIdx = 0; tIdx < N_THETA; tIdx++) {
      const nextT = (tIdx + 1) % N_THETA
      lipIdx.push(
        rowA + tIdx,
        rowA + nextT,
        rowB + nextT,
        rowA + tIdx,
        rowB + nextT,
        rowB + tIdx
      )
    }
  }

  const lipGeo = new THREE.BufferGeometry()
  lipGeo.setAttribute('position', new THREE.Float32BufferAttribute(lipPos, 3))
  lipGeo.setAttribute('uv', new THREE.Float32BufferAttribute(lipUvs, 2))
  lipGeo.setAttribute('color', new THREE.Float32BufferAttribute(lipCols, 3))
  lipGeo.setIndex(lipIdx)
  lipGeo.computeVertexNormals()

  // --- C. Tapered Craggy Floating Earth / Rock Underside ---
  const underPos = []
  const underUvs = []
  const underCols = []
  const underIdx = []
  const tiers = 7
  const cTop = new THREE.Color('#FFFFFF')
  const cMid = new THREE.Color('#F3E8DC')
  const cTip = new THREE.Color('#DCD4CA')

  for (let s = 0; s <= tiers; s++) {
    const v = s / tiers
    // Taper smoothly at first, then sharply to a craggy spire tip
    const rScale = Math.max(0.03, Math.pow(1 - v, 0.72) * (1 - 0.14 * Math.sin(v * Math.PI)))
    for (let tIdx = 0; tIdx < N_THETA; tIdx++) {
      const theta = (tIdx / N_THETA) * Math.PI * 2
      const facet =
        1.0 +
        0.16 * Math.sin(theta * 5 + v * 4.2 + p1) +
        0.1 * Math.cos(theta * 9 - v * 3.1 + p3)
      const r = boundaryRadii[tIdx] * rScale * (v < 0.08 ? 0.96 : facet)
      const x = r * Math.cos(theta)
      const z = r * Math.sin(theta)
      const y = rimY[tIdx] - 0.12 - v * depth - (v > 0.75 ? 0.12 * Math.sin(theta * 4 + p2) : 0)

      underPos.push(x, y, z)
      underUvs.push((tIdx / N_THETA) * 2.5, v)

      if (v < 0.5) {
        _tmpColor.copy(cTop).lerp(cMid, v * 2)
      } else {
        _tmpColor.copy(cMid).lerp(cTip, (v - 0.5) * 2)
      }
      underCols.push(_tmpColor.r, _tmpColor.g, _tmpColor.b)
    }
  }

  // Bottom apex vertex
  const apexIdx = (tiers + 1) * N_THETA
  underPos.push(0.08 * Math.cos(p1), -depth - 0.42, 0.08 * Math.sin(p2))
  underUvs.push(0.5, 1)
  underCols.push(cTip.r, cTip.g, cTip.b)

  for (let s = 0; s < tiers; s++) {
    const rowA = s * N_THETA
    const rowB = (s + 1) * N_THETA
    for (let tIdx = 0; tIdx < N_THETA; tIdx++) {
      const nextT = (tIdx + 1) % N_THETA
      underIdx.push(
        rowA + tIdx,
        rowA + nextT,
        rowB + nextT,
        rowA + tIdx,
        rowB + nextT,
        rowB + tIdx
      )
    }
  }
  const lastRow = tiers * N_THETA
  for (let tIdx = 0; tIdx < N_THETA; tIdx++) {
    const nextT = (tIdx + 1) % N_THETA
    underIdx.push(lastRow + tIdx, lastRow + nextT, apexIdx)
  }

  const underGeo = new THREE.BufferGeometry()
  underGeo.setAttribute('position', new THREE.Float32BufferAttribute(underPos, 3))
  underGeo.setAttribute('uv', new THREE.Float32BufferAttribute(underUvs, 2))
  underGeo.setAttribute('color', new THREE.Float32BufferAttribute(underCols, 3))
  underGeo.setIndex(underIdx)
  underGeo.computeVertexNormals()

  return { topGeo, lipGeo, underGeo }
}

// ---------------------------------------------------------------------------
// 3. Mini Stylized Island Props (Trees, Ruin Arch, Crystals, Waterfall, Rocks)
// ---------------------------------------------------------------------------
function MiniCartoonTree({
  position = [0, 0, 0],
  scale = 1,
  variant = 'oak',
  leafMat,
  barkMat,
}) {
  const isPine = variant === 'pine'
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.55, 0]} material={barkMat} castShadow>
        <cylinderGeometry args={[0.09, 0.16, 1.15, 7]} />
      </mesh>
      {isPine ? (
        <>
          <mesh position={[0, 1.25, 0]} material={leafMat} castShadow>
            <coneGeometry args={[0.72, 1.05, 8]} />
          </mesh>
          <mesh position={[0, 1.78, 0]} material={leafMat} castShadow>
            <coneGeometry args={[0.55, 0.9, 8]} />
          </mesh>
          <mesh position={[0, 2.22, 0]} material={leafMat} castShadow>
            <coneGeometry args={[0.36, 0.68, 7]} />
          </mesh>
        </>
      ) : (
        <>
          <mesh position={[0, 1.48, 0]} material={leafMat} castShadow>
            <icosahedronGeometry args={[0.74, 1]} />
          </mesh>
          <mesh position={[-0.44, 1.28, 0.25]} material={leafMat} castShadow>
            <icosahedronGeometry args={[0.48, 1]} />
          </mesh>
          <mesh position={[0.45, 1.32, -0.2]} material={leafMat} castShadow>
            <icosahedronGeometry args={[0.46, 1]} />
          </mesh>
          <mesh position={[0.08, 1.88, 0.12]} material={leafMat} castShadow>
            <icosahedronGeometry args={[0.42, 1]} />
          </mesh>
        </>
      )}
    </group>
  )
}

function MiniRuinArchWithCrystals({ position = [0, 0, 0], rotation = [0, 0, 0], stoneMat }) {
  const crystalsRef = useRef()
  useFrame(({ clock }) => {
    if (!crystalsRef.current) return
    const t = clock.getElapsedTime()
    crystalsRef.current.position.y = 1.08 + Math.sin(t * 1.9) * 0.11
    crystalsRef.current.rotation.y = t * 0.75
  })

  return (
    <group position={position} rotation={rotation}>
      {/* Base step */}
      <mesh position={[0, 0.14, 0]} material={stoneMat} castShadow receiveShadow>
        <boxGeometry args={[2.1, 0.28, 0.95]} />
      </mesh>
      {/* Left pillar */}
      <mesh position={[-0.72, 0.92, 0]} material={stoneMat} castShadow receiveShadow>
        <boxGeometry args={[0.42, 1.35, 0.48]} />
      </mesh>
      {/* Right pillar */}
      <mesh position={[0.72, 0.92, 0]} material={stoneMat} castShadow receiveShadow>
        <boxGeometry args={[0.42, 1.35, 0.48]} />
      </mesh>
      {/* Arch lintel blocks */}
      <mesh position={[-0.42, 1.72, 0]} rotation={[0, 0, 0.34]} material={stoneMat} castShadow>
        <boxGeometry args={[0.58, 0.34, 0.44]} />
      </mesh>
      <mesh position={[0.42, 1.72, 0]} rotation={[0, 0, -0.34]} material={stoneMat} castShadow>
        <boxGeometry args={[0.58, 0.34, 0.44]} />
      </mesh>
      <mesh position={[0, 1.88, 0]} material={stoneMat} castShadow>
        <boxGeometry args={[0.54, 0.32, 0.46]} />
      </mesh>

      {/* Floating Glowing Rune Crystals */}
      <group ref={crystalsRef} position={[0, 1.08, 0]}>
        <mesh>
          <octahedronGeometry args={[0.26, 0]} />
          <meshStandardMaterial
            color="#B8FCFF"
            emissive="#2EE8FF"
            emissiveIntensity={2.1}
            roughness={0.22}
            metalness={0}
          />
        </mesh>
        <mesh position={[-0.24, -0.14, 0.14]} rotation={[0.2, 0.4, 0.25]} scale={0.55}>
          <octahedronGeometry args={[0.22, 0]} />
          <meshStandardMaterial
            color="#C2FDFF"
            emissive="#3BF0FF"
            emissiveIntensity={1.9}
            roughness={0.22}
            metalness={0}
          />
        </mesh>
        <mesh position={[0.24, 0.1, -0.1]} rotation={[-0.25, 0.3, -0.2]} scale={0.48}>
          <octahedronGeometry args={[0.22, 0]} />
          <meshStandardMaterial
            color="#C2FDFF"
            emissive="#3BF0FF"
            emissiveIntensity={1.9}
            roughness={0.22}
            metalness={0}
          />
        </mesh>
      </group>
    </group>
  )
}

function MiniWaterfallStream({
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  height = 5.4,
  width = 0.85,
  stoneMat,
}) {
  const mistRef = useRef()
  const waterMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: {
          uTime: { value: 0 },
        },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          varying vec2 vUv;
          void main() {
            float flow = vUv.y * 5.0 + uTime * 1.8;
            float streak1 = 0.5 + 0.5 * sin(vUv.x * 16.0 + sin(flow) * 1.4);
            float streak2 = 0.5 + 0.5 * sin(vUv.x * 9.0 - flow * 1.2);
            float foam = smoothstep(0.58, 0.96, streak1 * 0.55 + streak2 * 0.45);
            float bottomFade = smoothstep(0.0, 0.24, vUv.y);
            float edgeSoft = sin(vUv.x * 3.14159);
            vec3 waterCol = mix(vec3(0.24, 0.82, 0.94), vec3(0.92, 0.99, 1.0), foam * 0.85 + smoothstep(0.86, 1.0, vUv.y) * 0.45);
            float alpha = (0.58 + foam * 0.34) * bottomFade * smoothstep(0.0, 0.16, edgeSoft);
            gl_FragColor = vec4(waterCol, alpha);
          }
        `,
      }),
    []
  )

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime()
    waterMat.uniforms.uTime.value = t
    if (mistRef.current) {
      const s = 1 + Math.sin(t * 2.1) * 0.08
      mistRef.current.scale.set(s, 0.82 + Math.cos(t * 1.7) * 0.06, s)
    }
  })

  return (
    <group position={position} rotation={rotation}>
      {/* Small mossy spring basin at lip */}
      <mesh position={[0, 0.04, -0.35]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[width * 0.68, 16]} />
        <meshStandardMaterial
          color="#55DCEB"
          emissive="#1FA6C2"
          emissiveIntensity={0.22}
          roughness={0.25}
          metalness={0}
        />
      </mesh>
      <mesh position={[-width * 0.62, 0.12, -0.25]} material={stoneMat} castShadow>
        <dodecahedronGeometry args={[0.32, 0]} />
      </mesh>
      <mesh position={[width * 0.62, 0.1, -0.22]} material={stoneMat} castShadow>
        <dodecahedronGeometry args={[0.28, 0]} />
      </mesh>

      {/* Cascading ribbon */}
      <mesh
        position={[0, -height * 0.48, 0.28]}
        rotation={[-0.08, 0, 0]}
        material={waterMat}
      >
        <planeGeometry args={[width, height, 4, 16]} />
      </mesh>

      {/* Swirling cloud mist cluster at bottom of cascade */}
      <group ref={mistRef} position={[0, -height * 0.92, 0.55]}>
        <mesh position={[0, 0, 0]}>
          <sphereGeometry args={[width * 0.65, 10, 8]} />
          <meshStandardMaterial
            color="#FFFBF4"
            transparent
            opacity={0.72}
            roughness={0.9}
            metalness={0}
            depthWrite={false}
          />
        </mesh>
        <mesh position={[-width * 0.42, -0.08, 0.1]}>
          <sphereGeometry args={[width * 0.46, 10, 8]} />
          <meshStandardMaterial
            color="#FFF8EC"
            transparent
            opacity={0.62}
            roughness={0.9}
            metalness={0}
            depthWrite={false}
          />
        </mesh>
        <mesh position={[width * 0.42, -0.05, -0.08]}>
          <sphereGeometry args={[width * 0.44, 10, 8]} />
          <meshStandardMaterial
            color="#FFF8EC"
            transparent
            opacity={0.62}
            roughness={0.9}
            metalness={0}
            depthWrite={false}
          />
        </mesh>
      </group>
    </group>
  )
}

function OrbitingRockChunks({
  orbitRadius = 3.8,
  speed = 0.28,
  phase = 0,
  stoneMat,
  grassMat,
}) {
  const orbitRef = useRef()
  useFrame(({ clock }) => {
    if (!orbitRef.current) return
    const t = clock.getElapsedTime()
    orbitRef.current.rotation.y = phase + t * speed
    orbitRef.current.position.y = -0.35 + Math.sin(t * 1.4 + phase) * 0.22
  })

  return (
    <group ref={orbitRef}>
      <group position={[orbitRadius, 0.25, 0]} rotation={[0.2, 0.4, 0.1]}>
        <mesh material={stoneMat} castShadow>
          <dodecahedronGeometry args={[0.42, 0]} />
        </mesh>
        <mesh position={[0, 0.28, 0]} scale={[1, 0.42, 1]} material={grassMat}>
          <dodecahedronGeometry args={[0.36, 0]} />
        </mesh>
      </group>
      <group position={[-orbitRadius * 0.85, -0.5, orbitRadius * 0.45]} rotation={[0.4, -0.3, 0.25]}>
        <mesh material={stoneMat} castShadow>
          <dodecahedronGeometry args={[0.3, 0]} />
        </mesh>
      </group>
      <group position={[orbitRadius * 0.25, -0.85, -orbitRadius * 0.92]} rotation={[-0.2, 0.6, 0.15]}>
        <mesh material={stoneMat} castShadow>
          <dodecahedronGeometry args={[0.24, 0]} />
        </mesh>
      </group>
    </group>
  )
}

// ---------------------------------------------------------------------------
// 4. Individual Floating Sky-Island Component (Out-of-phase Bobbing)
// ---------------------------------------------------------------------------
function FloatingSkyIsland({ config, mats }) {
  const rootRef = useRef()
  const { topGeo, lipGeo, underGeo } = useMemo(
    () => buildFloatingIslandGeometries(config.seed, config.rx, config.rz, config.depth),
    [config.seed, config.rx, config.rz, config.depth]
  )

  useFrame(({ clock }) => {
    if (!rootRef.current) return
    const t = clock.getElapsedTime()
    rootRef.current.position.y =
      config.position[1] + Math.sin(t * config.bobSpeed + config.phase) * config.bobAmp
  })

  return (
    <group ref={rootRef} position={config.position} rotation={[0, config.rotY, 0]}>
      <mesh geometry={topGeo} material={mats.grass} receiveShadow castShadow />
      <mesh geometry={lipGeo} material={mats.grass} receiveShadow castShadow />
      <mesh
        geometry={underGeo}
        material={config.useStoneUnderside ? mats.stone : mats.earth}
        receiveShadow
        castShadow
      />

      {/* Island-specific charming details */}
      {config.trees?.map((tree, idx) => (
        <MiniCartoonTree
          key={idx}
          position={tree.pos}
          scale={tree.scale}
          variant={tree.variant}
          leafMat={tree.bright ? mats.leafBright : mats.leafDeep}
          barkMat={mats.bark}
        />
      ))}

      {config.rocks?.map((rock, idx) => (
        <mesh
          key={`r-${idx}`}
          position={rock.pos}
          rotation={rock.rot}
          scale={rock.scale}
          material={mats.stone}
          castShadow
        >
          <dodecahedronGeometry args={[0.45, 0]} />
        </mesh>
      ))}

      {config.ruinArch && (
        <MiniRuinArchWithCrystals
          position={config.ruinArch.pos}
          rotation={config.ruinArch.rot}
          stoneMat={mats.carvedStone}
        />
      )}

      {config.waterfall && (
        <MiniWaterfallStream
          position={config.waterfall.pos}
          rotation={config.waterfall.rot}
          height={config.waterfall.height}
          width={config.waterfall.width}
          stoneMat={mats.stone}
        />
      )}

      {config.lantern && (
        <group position={config.lantern}>
          <mesh position={[0, 0.3, 0]} material={mats.carvedStone} castShadow>
            <cylinderGeometry args={[0.14, 0.2, 0.6, 6]} />
          </mesh>
          <mesh position={[0, 0.68, 0]}>
            <boxGeometry args={[0.24, 0.24, 0.24]} />
            <meshStandardMaterial
              color="#FFF2C4"
              emissive="#FFB84D"
              emissiveIntensity={1.6}
              roughness={0.35}
              metalness={0}
            />
          </mesh>
          <mesh position={[0, 0.88, 0]} material={mats.carvedStone} castShadow>
            <coneGeometry args={[0.28, 0.22, 4]} />
          </mesh>
        </group>
      )}

      {config.orbiters && (
        <OrbitingRockChunks
          orbitRadius={config.orbiters.radius}
          speed={config.orbiters.speed}
          phase={config.phase}
          stoneMat={mats.stone}
          grassMat={mats.grass}
        />
      )}
    </group>
  )
}

// ---------------------------------------------------------------------------
// 5. Sea of Layered Fluffy Clouds (Instanced below islands, y = -15..-8)
// ---------------------------------------------------------------------------
function SeaOfFluffyClouds({ puffGeo, cloudMat }) {
  const innerRef = useRef()
  const outerRef = useRef()

  const { innerPuffs, outerPuffs } = useMemo(() => {
    const rng = createRng(701)
    const inner = []
    const outer = []

    const pushCluster = (target, cx, cy, cz, scale, puffCount) => {
      for (let i = 0; i < puffCount; i++) {
        const ang = (i / puffCount) * Math.PI * 2 + rng() * 0.5
        const dist = i === 0 ? 0 : (0.9 + rng() * 1.35) * scale
        const px = cx + Math.cos(ang) * dist
        const pz = cz + Math.sin(ang) * dist
        let py = cy + (i === 0 ? 0.35 : (rng() - 0.35) * 0.65) * scale
        const rx = (i === 0 ? 2.2 : 1.35 + rng() * 0.9) * scale
        const ry = (i === 0 ? 1.25 : 0.82 + rng() * 0.48) * scale
        const rz = (i === 0 ? 1.85 : 1.2 + rng() * 0.8) * scale
        // Keep rotating cloud sea strictly below y = -14.2 wherever it passes near the deeper South Cove tank (r <= 32.5)
        if (Math.hypot(px, pz) - Math.max(rx, rz) < 32.5) {
          py = Math.min(py, -14.2 - ry)
        }
        const tint = rng() > 0.5 ? '#FFFFFF' : '#FDF5EC'
        target.push({ px, py, pz, rx, ry, rz, ryRot: rng() * Math.PI, tint })
      }
    }

    // Inner & mid-sea cloud ring (radius 25..48, y = -13.5..-9.5)
    const innerCount = 42
    for (let c = 0; c < innerCount; c++) {
      const theta = (c / innerCount) * Math.PI * 2 + (rng() - 0.5) * 0.16
      const r = 25 + rng() * 23
      const cx = Math.cos(theta) * r
      const cz = Math.sin(theta) * r
      const cy = -9.5 - rng() * 4.0
      const scale = 2.4 + rng() * 1.7
      pushCluster(inner, cx, cy, cz, scale, 6)
    }

    // Deep outer cloud sea ring (radius 44..75, y = -16.0..-10.8)
    const outerCount = 48
    for (let c = 0; c < outerCount; c++) {
      const theta = (c / outerCount) * Math.PI * 2 + (rng() - 0.5) * 0.14
      const r = 44 + rng() * 31
      const cx = Math.cos(theta) * r
      const cz = Math.sin(theta) * r
      const cy = -10.8 - rng() * 5.2
      const scale = 2.9 + rng() * 2.2
      pushCluster(outer, cx, cy, cz, scale, 6)
    }

    return { innerPuffs: inner, outerPuffs: outer }
  }, [])

  useLayoutEffect(() => {
    const populate = (mesh, list) => {
      if (!mesh) return
      for (let i = 0; i < list.length; i++) {
        const p = list[i]
        _dummy.position.set(p.px, p.py, p.pz)
        _dummy.rotation.set(0, p.ryRot, 0)
        _dummy.scale.set(p.rx, p.ry, p.rz)
        _dummy.updateMatrix()
        mesh.setMatrixAt(i, _dummy.matrix)
        _tmpColor.set(p.tint)
        mesh.setColorAt(i, _tmpColor)
      }
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }

    populate(innerRef.current, innerPuffs)
    populate(outerRef.current, outerPuffs)
  }, [innerPuffs, outerPuffs])

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime()
    if (innerRef.current) {
      innerRef.current.rotation.y = t * 0.014
      innerRef.current.position.y = Math.sin(t * 0.42) * 0.22
    }
    if (outerRef.current) {
      outerRef.current.rotation.y = -t * 0.009
      outerRef.current.position.y = Math.cos(t * 0.34) * 0.26
    }
  })

  return (
    <group>
      <instancedMesh
        ref={innerRef}
        args={[puffGeo, cloudMat, innerPuffs.length]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={outerRef}
        args={[puffGeo, cloudMat, outerPuffs.length]}
        frustumCulled={false}
      />
    </group>
  )
}

// ---------------------------------------------------------------------------
// 6. Drifting Stylized Multi-Puff Sky Clouds (orbiting + linear wind streams)
// ---------------------------------------------------------------------------
function DriftingSkyClouds({ puffGeo, cloudMat }) {
  const orbitRefs = useRef([])
  const windRefs = useRef([])

  // Continuous slow-orbiting horizon clouds around the sky perimeter
  const cloudDefs = useMemo(
    () => [
      { angle: 2.35, radius: 44, y: 4.5, scale: 1.7, speed: 0.022, bobPhase: 0.2 },
      { angle: 2.85, radius: 52, y: 9.4, scale: 2.0, speed: 0.017, bobPhase: 1.1 },
      { angle: 3.35, radius: 42, y: 2.4, scale: 1.6, speed: 0.026, bobPhase: 2.0 },
      { angle: 3.88, radius: 56, y: 11.2, scale: 2.1, speed: 0.015, bobPhase: 2.8 },
      { angle: 4.35, radius: 48, y: 6.2, scale: 1.8, speed: 0.021, bobPhase: 3.5 },
      { angle: 4.82, radius: 60, y: 12.6, scale: 2.2, speed: 0.014, bobPhase: 4.2 },
      { angle: 5.32, radius: 50, y: 3.6, scale: 1.8, speed: 0.019, bobPhase: 4.9 },
      { angle: 5.85, radius: 40, y: 7.8, scale: 1.55, speed: 0.025, bobPhase: 5.6 },
      { angle: 2.15, radius: 48, y: 3.4, scale: 1.65, speed: 0.02, bobPhase: 0.7 },
      { angle: -0.15, radius: 52, y: 6.8, scale: 1.85, speed: 0.018, bobPhase: 1.9 },
    ],
    []
  )

  // Wind-stream clouds drifting smoothly across the back/flank skies & high above
  // Wind direction: (+0.78, 0, -0.625); perpendicular axis: (+0.625, 0, +0.78)
  const windClouds = useMemo(
    () => [
      { lane: -34, y: 4.6, span: 100, speed: 1.45, phase: 0.08, scale: 1.55, rotY: 0.68 },
      { lane: -28, y: 8.6, span: 100, speed: 1.2, phase: 0.34, scale: 1.75, rotY: 0.62 },
      { lane: -22, y: 12.0, span: 96, speed: 1.35, phase: 0.61, scale: 1.45, rotY: 0.74 },
      { lane: -38, y: 2.0, span: 104, speed: 1.28, phase: 0.82, scale: 1.8, rotY: 0.58 },
      { lane: -14, y: 14.0, span: 94, speed: 1.55, phase: 0.19, scale: 1.35, rotY: 0.7 },
      { lane: -25, y: 6.4, span: 98, speed: 1.4, phase: 0.52, scale: 1.5, rotY: 0.65 },
      { lane: -32, y: 10.0, span: 100, speed: 1.12, phase: 0.91, scale: 1.85, rotY: 0.6 },
      { lane: -42, y: 6.8, span: 106, speed: 1.25, phase: 0.27, scale: 1.65, rotY: 0.72 },
      { lane: -16, y: 15.5, span: 92, speed: 1.6, phase: 0.75, scale: 1.25, rotY: 0.64 },
      { lane: -36, y: 4.4, span: 98, speed: 1.3, phase: 0.44, scale: 1.5, rotY: 0.66 },
    ],
    []
  )

  const puffOffsets = useMemo(
    () => [
      { pos: [0, 0.45, 0], scale: [1.55, 1.05, 1.15] },
      { pos: [-1.45, 0.06, 0.2], scale: [1.15, 0.85, 0.95] },
      { pos: [1.5, 0.1, -0.15], scale: [1.22, 0.88, 1.0] },
      { pos: [0.58, 0.88, 0.22], scale: [0.95, 0.86, 0.9] },
      { pos: [-0.68, 0.75, -0.18], scale: [0.9, 0.8, 0.88] },
      { pos: [0.05, -0.14, 0.04], scale: [2.15, 0.56, 1.18] },
    ],
    []
  )

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime()

    for (let i = 0; i < cloudDefs.length; i++) {
      const grp = orbitRefs.current[i]
      if (!grp) continue
      const def = cloudDefs[i]
      const a = def.angle + t * def.speed
      grp.position.set(
        Math.cos(a) * def.radius,
        def.y + Math.sin(t * 0.55 + def.bobPhase) * 0.42,
        Math.sin(a) * def.radius
      )
      grp.rotation.y = -a + Math.PI * 0.5
    }

    const dirX = 0.78
    const dirZ = -0.625
    const perpX = 0.625
    const perpZ = 0.78

    for (let i = 0; i < windClouds.length; i++) {
      const grp = windRefs.current[i]
      if (!grp) continue
      const wc = windClouds[i]
      const u = ((wc.phase + (t * wc.speed) / wc.span) % 1 + 1) % 1
      const along = (u - 0.5) * wc.span
      const edgeFade = smoothstep(0, 0.14, u) * smoothstep(1, 0.86, u)
      const breathe = 1 + 0.045 * Math.sin(t * 0.85 + wc.phase * 10)
      const s = wc.scale * edgeFade * breathe

      grp.position.set(
        along * dirX + wc.lane * perpX,
        wc.y + Math.sin(t * 0.65 + wc.phase * 12) * 0.3,
        along * dirZ + wc.lane * perpZ
      )
      grp.scale.setScalar(s)
    }
  })

  return (
    <group>
      {cloudDefs.map((def, i) => (
        <group
          key={`orbit-${i}`}
          ref={(el) => {
            orbitRefs.current[i] = el
          }}
          position={[Math.cos(def.angle) * def.radius, def.y, Math.sin(def.angle) * def.radius]}
          rotation={[0, -def.angle + Math.PI * 0.5, 0]}
          scale={def.scale}
        >
          {puffOffsets.map((puff, j) => (
            <mesh
              key={j}
              geometry={puffGeo}
              material={cloudMat}
              position={puff.pos}
              scale={puff.scale}
            />
          ))}
        </group>
      ))}

      {windClouds.map((wc, i) => (
        <group
          key={`wind-${i}`}
          ref={(el) => {
            windRefs.current[i] = el
          }}
          rotation={[0, wc.rotY, 0]}
          scale={wc.scale}
        >
          {puffOffsets.map((puff, j) => (
            <mesh
              key={j}
              geometry={puffGeo}
              material={cloudMat}
              position={puff.pos}
              scale={puff.scale}
            />
          ))}
        </group>
      ))}
    </group>
  )
}

// ---------------------------------------------------------------------------
// 7. Volumetric Golden-Hour Sun Rays / Light Shafts
// ---------------------------------------------------------------------------
function VolumetricSunRays({ intensity = 0.28 }) {
  const rayMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        fog: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: {
          uTime: { value: 0 },
          uIntensity: { value: intensity },
          uColorCore: { value: new THREE.Color('#FFE9AF') },
          uColorEdge: { value: new THREE.Color('#FFC670') },
        },
        vertexShader: `
          varying vec2 vUv;
          varying vec3 vWorldNormal;
          varying vec3 vViewDir;
          void main() {
            vUv = uv;
            vec4 worldPos = modelMatrix * vec4(position, 1.0);
            vWorldNormal = normalize(mat3(modelMatrix) * normal);
            vViewDir = normalize(cameraPosition - worldPos.xyz);
            gl_Position = projectionMatrix * viewMatrix * worldPos;
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform float uIntensity;
          uniform vec3 uColorCore;
          uniform vec3 uColorEdge;
          varying vec2 vUv;
          varying vec3 vWorldNormal;
          varying vec3 vViewDir;
          void main() {
            // Soft longitudinal fade at both ends (no hard edges)
            float topFade = smoothstep(1.0, 0.72, vUv.y);
            float bottomFade = smoothstep(0.0, 0.36, vUv.y);
            float lengthMask = topFade * bottomFade;

            // Smooth lateral Gaussian-like falloff across width
            float across = sin(vUv.x * 3.14159265);
            float widthMask = pow(max(across, 0.0), 2.3);

            // Soft grazing-angle fade so crossed planes stay silky from any orbit angle
            float facing = abs(dot(normalize(vWorldNormal), normalize(vViewDir)));
            float viewFade = smoothstep(0.06, 0.52, facing);

            // Gentle animated atmospheric shimmer
            float shimmer = 0.88 + 0.12 * sin(vUv.y * 6.0 - uTime * 0.55 + vUv.x * 3.0);

            float alpha = lengthMask * widthMask * viewFade * shimmer * uIntensity * 0.72;
            vec3 col = mix(uColorEdge, uColorCore, widthMask * 0.8 + vUv.y * 0.2);
            gl_FragColor = vec4(col, alpha);
          }
        `,
      }),
    []
  )

  const shafts = useMemo(() => {
    const configs = [
      { start: [-26, 30, -56], end: [-6, -7, -14], topW: 3.4, botW: 9.5 },
      { start: [-19, 32, -54], end: [2, -6, -8], topW: 3.8, botW: 11.0 },
      { start: [-12, 29, -52], end: [9, -7, -2], topW: 3.2, botW: 9.2 },
      { start: [-31, 27, -50], end: [-14, -8, -10], topW: 2.8, botW: 8.4 },
      { start: [-6, 31, -55], end: [14, -6, -12], topW: 3.0, botW: 8.8 },
      { start: [-23, 25, -48], end: [-2, -9, 6], topW: 3.6, botW: 10.5 },
    ]

    return configs.map((cfg) => {
      const start = _tmpVecA.set(cfg.start[0], cfg.start[1], cfg.start[2])
      const end = _tmpVecB.set(cfg.end[0], cfg.end[1], cfg.end[2])
      const center = start.clone().add(end).multiplyScalar(0.5)
      const dir = end.clone().sub(start)
      const length = dir.length()
      dir.normalize()

      // Orient cylinder/plane Y-axis from end -> start (so vUv.y = 1 is at sun end)
      _tmpQuat.setFromUnitVectors(_upAxis, dir.clone().negate())

      const geo = new THREE.PlaneGeometry(1, length, 1, 8)
      const pos = geo.attributes.position
      for (let i = 0; i < pos.count; i++) {
        const yFrac = (pos.getY(i) + length * 0.5) / length
        const w = cfg.botW + (cfg.topW - cfg.botW) * yFrac
        pos.setX(i, pos.getX(i) * w)
      }
      geo.computeVertexNormals()

      return {
        center: [center.x, center.y, center.z],
        quaternion: _tmpQuat.clone(),
        geo,
      }
    })
  }, [])

  useFrame(({ clock }) => {
    rayMat.uniforms.uTime.value = clock.getElapsedTime()
    rayMat.uniforms.uIntensity.value = intensity
  })

  if (intensity <= 0.001) return null

  return (
    <group>
      {shafts.map((shaft, idx) => (
        <group key={idx} position={shaft.center} quaternion={shaft.quaternion}>
          {/* Crossed soft planes so beams remain volumetric from any camera orbit */}
          <mesh geometry={shaft.geo} material={rayMat} />
          <mesh geometry={shaft.geo} material={rayMat} rotation={[0, Math.PI * 0.5, 0]} />
        </group>
      ))}
    </group>
  )
}

// ---------------------------------------------------------------------------
// 8. Main Exported Component: SkyAndFloatingIslands
// ---------------------------------------------------------------------------
const _skySolarSample = createSolarSample()

export function SkyAndFloatingIslands({
  sunRayIntensity = 0.28,
  showClouds = true,
  showFloatingIslands = true,
  showBirds = true,
  timeOfDay = 'day',
  ...props
}) {
  const { solarPhaseRef } = useWorld()
  const skyTargets = useMemo(
    () => ({
      day: {
        zenith: new THREE.Color('#4E97CC'),
        azure: new THREE.Color('#6EB6E5'),
        cream: new THREE.Color('#F7E9D6'),
        horizon: new THREE.Color('#FFD79B'),
        lowerMist: new THREE.Color('#F4C48A'),
        sun: new THREE.Color('#FFF4D0'),
        sunGlow: new THREE.Color('#FFD185'),
        cloudEmissive: new THREE.Color('#FFE4BE'),
      },
      twilight: {
        zenith: new THREE.Color('#192444'),
        azure: new THREE.Color('#2F3F6E'),
        cream: new THREE.Color('#8F6A8E'),
        horizon: new THREE.Color('#E08663'),
        lowerMist: new THREE.Color('#4A3A69'),
        sun: new THREE.Color('#FFD89B'),
        sunGlow: new THREE.Color('#E88565'),
        cloudEmissive: new THREE.Color('#8B6488'),
      },
    }),
    []
  )
  // Golden-Hour Sky Dome shader (radius = 125, fog: false)
  const skyShaderMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          uZenithColor: { value: new THREE.Color('#4E97CC') },
          uAzureColor: { value: new THREE.Color('#6EB6E5') },
          uCreamColor: { value: new THREE.Color('#F7E9D6') },
          uHorizonColor: { value: new THREE.Color('#FFD79B') },
          uLowerMistColor: { value: new THREE.Color('#F4C48A') },
          uSunColor: { value: new THREE.Color('#FFF4D0') },
          uSunGlowColor: { value: new THREE.Color('#FFD185') },
          // Upper-right sky from [24, 21, 24] camera while staying above eye-level horizon
          uSunDir: { value: new THREE.Vector3(-0.34, 0.03, -0.94).normalize() },
        },
        vertexShader: `
          varying vec3 vWorldDir;
          void main() {
            vec4 worldPos = modelMatrix * vec4(position, 1.0);
            vWorldDir = normalize(position);
            gl_Position = projectionMatrix * viewMatrix * worldPos;
          }
        `,
        fragmentShader: `
          uniform vec3 uZenithColor;
          uniform vec3 uAzureColor;
          uniform vec3 uCreamColor;
          uniform vec3 uHorizonColor;
          uniform vec3 uLowerMistColor;
          uniform vec3 uSunColor;
          uniform vec3 uSunGlowColor;
          uniform vec3 uSunDir;
          varying vec3 vWorldDir;
          void main() {
            vec3 dir = normalize(vWorldDir);
            float h = clamp(dir.y, -0.95, 1.0);

            // Smooth atmospheric gradient from warm amber-peach horizon through soft cream into azure sky
            vec3 col = mix(uLowerMistColor, uHorizonColor, smoothstep(-0.46, -0.22, h));
            col = mix(col, uCreamColor, smoothstep(-0.22, -0.04, h));
            col = mix(col, uAzureColor, smoothstep(-0.05, 0.18, h));
            col = mix(col, uZenithColor, smoothstep(0.18, 0.56, h));

            // Soft solar glow in upper-right sky
            float sunDot = max(dot(dir, uSunDir), 0.0);
            col += uSunGlowColor * pow(sunDot, 4.0) * 0.24;
            col += uSunColor * pow(sunDot, 16.0) * 0.28;
            col += uSunColor * pow(sunDot, 84.0) * 0.36;

            gl_FragColor = vec4(col, 1.0);
          }
        `,
      }),
    []
  )

  const puffGeo = useMemo(() => getCloudPuffGeometry(), [])
  const cloudMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        vertexColors: true,
        emissive: '#FFE4BE',
        emissiveIntensity: 0.18,
        roughness: 0.88,
        metalness: 0,
        fog: false,
      }),
    []
  )

  useFrame(() => {
    const sample = sampleSolarCycle(solarPhaseRef.current, _skySolarSample)
    const u = skyShaderMat.uniforms
    u.uZenithColor.value.copy(sample.zenith)
    u.uAzureColor.value.copy(sample.azure)
    u.uCreamColor.value.copy(sample.cream)
    u.uHorizonColor.value.copy(sample.horizon)
    u.uLowerMistColor.value.copy(sample.lowerMist)
    u.uSunColor.value.copy(sample.skySun)
    u.uSunGlowColor.value.copy(sample.sunGlow)
    cloudMat.emissive.copy(sample.cloudEmissive)
    cloudMat.emissiveIntensity = sample.cloudEmissiveI
  })

  const islandMats = useMemo(
    () => ({
      grass: createPainterlyToonMaterial({
        color: '#FFFFFF',
        map: getPainterlyGrassTexture(2),
        bumpMap: getPainterlyGrassBump(2),
        bumpScale: 0.03,
        roughness: 0.85,
        metalness: 0,
        vertexColors: true,
      }),
      earth: createPainterlyToonMaterial({
        color: '#FFFFFF',
        map: getEarthStrataTexture(2, 1),
        bumpMap: getStoneBumpTexture(2, 1),
        bumpScale: 0.035,
        roughness: 0.88,
        metalness: 0,
        vertexColors: true,
      }),
      stone: createPainterlyToonMaterial({
        color: '#FFFFFF',
        map: getMossyStoneTexture('mossy', 2, 1),
        bumpMap: getStoneBumpTexture(2, 1),
        bumpScale: 0.04,
        roughness: 0.88,
        metalness: 0,
      }),
      carvedStone: createPainterlyToonMaterial({
        color: '#FFFFFF',
        map: getMossyStoneTexture('carved', 1, 1),
        bumpMap: getStoneBumpTexture(1, 1),
        bumpScale: 0.04,
        roughness: 0.86,
        metalness: 0,
      }),
      leafBright: createPainterlyToonMaterial({
        color: '#FFFFFF',
        map: getFoliageLeafTexture('#7BC24B'),
        roughness: 0.83,
        metalness: 0,
      }),
      leafDeep: createPainterlyToonMaterial({
        color: '#FFFFFF',
        map: getFoliageLeafTexture('#569E3D'),
        roughness: 0.84,
        metalness: 0,
      }),
      bark: createPainterlyToonMaterial({
        color: '#FFFFFF',
        map: getWoodPlankTexture('bark', 1, 2),
        bumpMap: getWoodBumpTexture('bark', 1, 2),
        bumpScale: 0.03,
        roughness: 0.88,
        metalness: 0,
      }),
    }),
    []
  )

  // 5 Smaller Floating Sky-Islands (radius = 34..46, y = -3..+8, front-right clear)
  const floatingIslandConfigs = useMemo(
    () => [
      // 1. Mid-Left Ruin Arch & Floating Rune Crystals
      {
        seed: 11,
        position: [-36, 3.8, -3],
        rotY: 0.65,
        rx: 2.8,
        rz: 2.4,
        depth: 4.4,
        bobAmp: 0.32,
        bobSpeed: 0.72,
        phase: 0.0,
        useStoneUnderside: true,
        ruinArch: { pos: [-0.2, 0.16, -0.25], rot: [0, 0.35, 0] },
        trees: [{ pos: [1.35, 0.12, 0.5], scale: 0.82, variant: 'oak', bright: true }],
        rocks: [
          { pos: [-1.4, 0.16, 0.65], rot: [0.1, 0.4, 0.2], scale: [0.95, 0.75, 0.85] },
        ],
      },
      // 2. Back-Left Cascading Waterfall & Cloud Mist Island
      {
        seed: 23,
        position: [-30, 4.8, -28],
        rotY: -0.55,
        rx: 3.1,
        rz: 2.7,
        depth: 5.0,
        bobAmp: 0.36,
        bobSpeed: 0.64,
        phase: 1.4,
        useStoneUnderside: false,
        waterfall: { pos: [0.2, 0.15, 2.45], rot: [0, 0.05, 0], height: 5.2, width: 0.85 },
        trees: [
          { pos: [-1.25, 0.14, -0.7], scale: 1.0, variant: 'pine', bright: false },
          { pos: [1.2, 0.14, -0.85], scale: 0.75, variant: 'oak', bright: true },
        ],
        rocks: [
          { pos: [-0.3, 0.22, -1.2], rot: [0.2, 0.8, 0.1], scale: [1.25, 0.95, 1.0] },
        ],
      },
      // 3. High Back Twin Stylized Oaks & Orbiting Rock Chunks
      {
        seed: 37,
        position: [-14, 5.6, -38],
        rotY: 0.25,
        rx: 3.0,
        rz: 2.6,
        depth: 4.8,
        bobAmp: 0.4,
        bobSpeed: 0.58,
        phase: 2.7,
        useStoneUnderside: false,
        trees: [
          { pos: [-0.9, 0.18, -0.2], scale: 1.05, variant: 'oak', bright: true },
          { pos: [1.0, 0.15, 0.4], scale: 0.8, variant: 'oak', bright: false },
        ],
        rocks: [
          { pos: [0.15, 0.2, -1.0], rot: [0.3, 0.2, 0.15], scale: [1.1, 0.8, 0.95] },
          { pos: [-1.45, 0.12, 0.8], rot: [0.1, 0.9, 0.3], scale: [0.7, 0.6, 0.7] },
        ],
        orbiters: { radius: 3.8, speed: 0.26 },
      },
      // 4. Mid-Right Pine & Stone Lantern Outpost Island
      {
        seed: 53,
        position: [22, 1.8, -36],
        rotY: -0.45,
        rx: 2.5,
        rz: 2.3,
        depth: 4.1,
        bobAmp: 0.28,
        bobSpeed: 0.78,
        phase: 4.1,
        useStoneUnderside: true,
        trees: [
          { pos: [-0.8, 0.16, -0.4], scale: 0.95, variant: 'pine', bright: false },
          { pos: [0.85, 0.12, -0.65], scale: 0.72, variant: 'pine', bright: true },
        ],
        lantern: [0.4, 0.16, 0.7],
        orbiters: { radius: 3.2, speed: -0.32 },
      },
      // 5. Lower-Left Stepping-Stone Spire & Mini Cascade
      {
        seed: 67,
        position: [-28, -2.0, 20],
        rotY: 0.95,
        rx: 2.1,
        rz: 1.9,
        depth: 4.6,
        bobAmp: 0.3,
        bobSpeed: 0.84,
        phase: 5.2,
        useStoneUnderside: false,
        waterfall: { pos: [0.15, 0.12, 1.75], rot: [0, 0.1, 0], height: 4.0, width: 0.62 },
        trees: [{ pos: [-0.5, 0.16, -0.35], scale: 0.78, variant: 'oak', bright: true }],
        orbiters: { radius: 2.9, speed: 0.34 },
      },
    ],
    []
  )

  return (
    <group {...props}>
      {/* 1. Golden-Hour Sky Dome (radius = 150, fog: false) */}
      <mesh material={skyShaderMat} renderOrder={-10}>
        <sphereGeometry args={[150, 48, 32]} />
      </mesh>

      {/* 2. Sea of Layered Fluffy Clouds & Drifting Sky Clouds */}
      {showClouds && (
        <group>
          <SeaOfFluffyClouds puffGeo={puffGeo} cloudMat={cloudMat} />
          <DriftingSkyClouds puffGeo={puffGeo} cloudMat={cloudMat} />
        </group>
      )}

      {/* 3. 5 Smaller Floating Sky-Islands */}
      {showFloatingIslands && (
        <group>
          {floatingIslandConfigs.map((cfg) => (
            <FloatingSkyIsland key={cfg.seed} config={cfg} mats={islandMats} />
          ))}
        </group>
      )}

      {/* 4. Distant Sky-Island Bird Flocks */}
      {showBirds && (
        <group>
          <BirdFlock
            position={[-19, 10.6, -16]}
            count={4}
            variant="seagull"
            radiusX={11}
            radiusZ={8.5}
            verticalAmp={0.9}
            speed={0.32}
            figureEight
            birdScale={1.25}
          />
          <BirdFlock
            position={[18, 11.8, -22]}
            count={3}
            variant="seagull"
            radiusX={9.5}
            radiusZ={7.0}
            verticalAmp={0.75}
            speed={0.36}
            figureEight={false}
            phaseOffset={2.2}
            birdScale={1.2}
          />
        </group>
      )}

      {/* 5. Volumetric Sun Rays / Light Shafts */}
      <VolumetricSunRays intensity={sunRayIntensity * (timeOfDay === 'twilight' ? 0.18 : 1)} />

      {/* 6. Distant Misty Horizon Silhouettes & Night Starfield */}
      <DistantHorizonArchipelago timeOfDay={timeOfDay} />
      <NightStarfield />
    </group>
  )
}

function DistantHorizonArchipelago() {
  const { solarPhaseRef } = useWorld()
  const peaks = useMemo(() => {
    const rng = createRng(4049)
    const list = []
    for (let i = 0; i < 14; i++) {
      const angle = (i / 14) * Math.PI * 2 + (rng() - 0.5) * 0.25
      const r = 92 + rng() * 20
      const width = 20 + rng() * 16
      const height = 10 + rng() * 11
      list.push({
        x: Math.cos(angle) * r,
        y: -15 + height * 0.32 + (rng() - 0.5) * 2.5,
        z: Math.sin(angle) * r,
        rotY: angle + Math.PI * 0.5,
        width,
        height,
      })
    }
    return list
  }, [])

  const horizonMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#B7A9D6',
        transparent: true,
        opacity: 0.34,
        fog: false,
        depthWrite: false,
      }),
    []
  )

  useFrame(() => {
    const sample = sampleSolarCycle(solarPhaseRef.current, _skySolarSample)
    horizonMat.color.copy(sample.horizonSil)
    horizonMat.opacity = sample.horizonSilOp * 0.78
  })

  return (
    <group renderOrder={-6}>
      {peaks.map((p, idx) => (
        <mesh
          key={`horizon-${idx}`}
          position={[p.x, p.y, p.z]}
          rotation={[0, p.rotY, 0]}
          scale={[p.width, p.height, p.width * 0.58]}
          material={horizonMat}
        >
          <sphereGeometry args={[1, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
        </mesh>
      ))}
    </group>
  )
}

function NightStarfield() {
  const { solarPhaseRef } = useWorld()
  const matRef = useRef(null)

  const starGeo = useMemo(() => {
    const rng = createRng(9901)
    const count = 260
    const pos = new Float32Array(count * 3)
    const cols = new Float32Array(count * 3)
    const cWarm = new THREE.Color('#FFF6D6')
    const cCool = new THREE.Color('#CBE0FF')
    const tmp = new THREE.Color()
    for (let i = 0; i < count; i++) {
      const u = rng()
      const v = rng() * 0.72 + 0.14 // Upper hemisphere above horizon
      const theta = u * Math.PI * 2
      const phi = Math.acos(v)
      const r = 142
      pos[i * 3 + 0] = r * Math.sin(phi) * Math.cos(theta)
      pos[i * 3 + 1] = r * Math.cos(phi)
      pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta)
      tmp.copy(i % 3 === 0 ? cWarm : cCool)
      cols[i * 3 + 0] = tmp.r
      cols[i * 3 + 1] = tmp.g
      cols[i * 3 + 2] = tmp.b
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3))
    return geo
  }, [])

  useFrame(({ clock }) => {
    const mat = matRef.current
    if (!mat) return
    const sample = sampleSolarCycle(solarPhaseRef.current, _skySolarSample)
    const starVis = Math.max(0, Math.min(1, (sample.nightFactor - 0.35) / 0.55))
    const twinkle = 0.86 + 0.14 * Math.sin(clock.getElapsedTime() * 1.8)
    mat.opacity = starVis * twinkle * 0.92
  })

  return (
    <points geometry={starGeo} renderOrder={-8}>
      <pointsMaterial
        ref={matRef}
        size={1.65}
        sizeAttenuation
        vertexColors
        transparent
        opacity={0}
        fog={false}
        depthWrite={false}
      />
    </points>
  )
}

export default SkyAndFloatingIslands
