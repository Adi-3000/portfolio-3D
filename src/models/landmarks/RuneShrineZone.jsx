import { useRef, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  createPainterlyToonMaterial,
  getPainterlyGrassTexture,
  getPainterlyGrassBump,
  getMossyStoneTexture,
  getStoneBumpTexture,
  getFoliageLeafTexture,
} from '../utils/stylizedMaterials'

const PALETTE = {
  stoneLightTint: '#FFFFFF',
  stoneMidTint: '#F5F3EB',
  stoneDarkTint: '#EAE7DC',
  mossBright: '#FFFFFF',
  mossMid: '#FFFFFF',
  mossDark: '#D2ECC4',
  runeCyan: '#2EE8FF',
  crystalLight: '#A8FAFF',
  lanternGlow: '#6DF0FF',
  lanternCore: '#D9FBFF',
}

function useRuneShrineMaterials() {
  return useMemo(() => {
    const grassMap = getPainterlyGrassTexture(3)
    const grassBump = getPainterlyGrassBump(3)
    const mossyStoneMap = getMossyStoneTexture('mossy', 2, 2)
    const carvedStoneMap = getMossyStoneTexture('carved', 1, 1)
    const stoneBump = getStoneBumpTexture(2, 2)
    const carvedBump = getStoneBumpTexture(1, 1)
    const leafMap = getFoliageLeafTexture('#549E3B')
    const leafBrightMap = getFoliageLeafTexture('#7BC24B')

    return {
      turf: createPainterlyToonMaterial({
        color: '#FFFFFF',
        map: grassMap,
        bumpMap: grassBump,
        bumpScale: 0.035,
      }),
      stoneLight: createPainterlyToonMaterial({
        color: PALETTE.stoneLightTint,
        map: mossyStoneMap,
        bumpMap: stoneBump,
        bumpScale: 0.045,
      }),
      stoneMid: createPainterlyToonMaterial({
        color: PALETTE.stoneMidTint,
        map: mossyStoneMap,
        bumpMap: stoneBump,
        bumpScale: 0.045,
      }),
      stoneDark: createPainterlyToonMaterial({
        color: PALETTE.stoneDarkTint,
        map: mossyStoneMap,
        bumpMap: stoneBump,
        bumpScale: 0.05,
      }),
      carvedLight: createPainterlyToonMaterial({
        color: PALETTE.stoneLightTint,
        map: carvedStoneMap,
        bumpMap: carvedBump,
        bumpScale: 0.05,
      }),
      carvedMid: createPainterlyToonMaterial({
        color: PALETTE.stoneMidTint,
        map: carvedStoneMap,
        bumpMap: carvedBump,
        bumpScale: 0.05,
      }),
      mossBright: createPainterlyToonMaterial({
        color: PALETTE.mossBright,
        map: leafBrightMap,
        bumpMap: grassBump,
        bumpScale: 0.03,
      }),
      mossMid: createPainterlyToonMaterial({
        color: PALETTE.mossMid,
        map: leafMap,
        bumpMap: grassBump,
        bumpScale: 0.03,
      }),
      mossDark: createPainterlyToonMaterial({
        color: PALETTE.mossDark,
        map: leafMap,
      }),
    }
  }, [])
}

// Reusable angular rune glyph built from thin glowing cyan bars
function RuneGlyph({ position, rotation = [0, 0, 0], variant = 0, scale = 1 }) {
  const shapes = [
    // Diamond + vertical stem
    [
      { pos: [0, 0.08, 0], rot: [0, 0, Math.PI / 4], len: 0.14 },
      { pos: [0, -0.08, 0], rot: [0, 0, Math.PI / 4], len: 0.14 },
      { pos: [0, 0, 0], rot: [0, 0, 0], len: 0.26 },
    ],
    // Chevron + crossbar
    [
      { pos: [-0.045, 0.05, 0], rot: [0, 0, 0.45], len: 0.18 },
      { pos: [0.045, 0.05, 0], rot: [0, 0, -0.45], len: 0.18 },
      { pos: [0, -0.05, 0], rot: [0, 0, Math.PI / 2], len: 0.18 },
    ],
    // Zigzag sigil
    [
      { pos: [0, 0.09, 0], rot: [0, 0, 0.85], len: 0.16 },
      { pos: [0, 0, 0], rot: [0, 0, -0.85], len: 0.18 },
      { pos: [0, -0.09, 0], rot: [0, 0, 0.85], len: 0.16 },
    ],
    // Forked Ansuz-style rune
    [
      { pos: [-0.045, 0, 0], rot: [0, 0, 0], len: 0.26 },
      { pos: [0.035, 0.075, 0], rot: [0, 0, -0.82], len: 0.14 },
      { pos: [0.035, -0.005, 0], rot: [0, 0, -0.82], len: 0.14 },
    ],
  ]
  const bars = shapes[variant % shapes.length]

  return (
    <group position={position} rotation={rotation} scale={scale}>
      {bars.map((bar, idx) => (
        <mesh key={idx} position={bar.pos} rotation={bar.rot}>
          <boxGeometry args={[0.032, bar.len, 0.022]} />
          <meshStandardMaterial
            color={PALETTE.crystalLight}
            emissive={PALETTE.runeCyan}
            emissiveIntensity={2.3}
            roughness={0.18}
          />
        </mesh>
      ))}
    </group>
  )
}

function StoneLantern({ position, mats }) {
  return (
    <group position={position}>
      {/* Plinth */}
      <mesh position={[0, 0.07, 0]} castShadow receiveShadow material={mats.stoneDark}>
        <boxGeometry args={[0.38, 0.14, 0.38]} />
      </mesh>
      {/* Fluted pedestal column */}
      <mesh position={[0, 0.28, 0]} castShadow receiveShadow material={mats.stoneLight}>
        <cylinderGeometry args={[0.11, 0.145, 0.3, 6]} />
      </mesh>
      {/* Lantern tray */}
      <mesh position={[0, 0.46, 0]} castShadow material={mats.stoneMid}>
        <boxGeometry args={[0.34, 0.07, 0.34]} />
      </mesh>
      {/* Glowing cyan-warm core + local pointLight */}
      <mesh position={[0, 0.57, 0]}>
        <boxGeometry args={[0.15, 0.16, 0.15]} />
        <meshStandardMaterial
          color={PALETTE.lanternCore}
          emissive={PALETTE.lanternGlow}
          emissiveIntensity={1.9}
          roughness={0.2}
        />
      </mesh>
      <pointLight
        position={[0, 0.58, 0]}
        color={PALETTE.lanternGlow}
        intensity={0.75}
        distance={3.4}
      />
      {/* Corner lantern struts */}
      {[
        [-0.1, -0.1],
        [0.1, -0.1],
        [-0.1, 0.1],
        [0.1, 0.1],
      ].map(([x, z], idx) => (
        <mesh key={idx} position={[x, 0.57, z]} castShadow material={mats.stoneDark}>
          <boxGeometry args={[0.045, 0.18, 0.045]} />
        </mesh>
      ))}
      {/* Pagoda roof cap & mossy finial */}
      <mesh position={[0, 0.72, 0]} rotation={[0, Math.PI / 4, 0]} castShadow material={mats.stoneLight}>
        <coneGeometry args={[0.29, 0.18, 4]} />
      </mesh>
      <mesh position={[0, 0.81, 0]} castShadow material={mats.mossMid}>
        <sphereGeometry args={[0.055, 7, 6]} />
      </mesh>
    </group>
  )
}

const FERN_FRONDS = [0, 1.047, 2.094, 3.141, 4.188, 5.235]

function FernCluster({ position, rotation = [0, 0, 0], scale = 1, mats }) {
  return (
    <group position={position} rotation={rotation} scale={scale}>
      {FERN_FRONDS.map((a, i) => (
        <group key={i} rotation={[0, a, 0]}>
          <mesh
            position={[0, 0.1, 0.16]}
            rotation={[0.58, 0, 0]}
            scale={[0.42, 0.16, 1.28]}
            castShadow
            material={i % 2 === 0 ? mats.mossBright : mats.mossDark}
          >
            <sphereGeometry args={[0.2, 6, 5]} />
          </mesh>
          <mesh
            position={[0, 0.06, 0.28]}
            rotation={[0.92, 0, 0]}
            scale={[0.3, 0.12, 0.85]}
            castShadow
            material={mats.mossMid}
          >
            <sphereGeometry args={[0.14, 5, 4]} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

function HangingVine({ position, length = 0.85, mats }) {
  const leafCount = Math.max(3, Math.floor(length / 0.18))
  return (
    <group position={position}>
      <mesh castShadow material={mats.mossDark}>
        <cylinderGeometry args={[0.025, 0.015, length, 5]} />
      </mesh>
      {Array.from({ length: leafCount }, (_, i) => {
        const y = length * 0.42 - i * (length / leafCount)
        const side = i % 2 === 0 ? 1 : -1
        return (
          <mesh
            key={i}
            position={[side * 0.045, y, 0.02]}
            rotation={[0.3, side * 0.4, side * 0.5]}
            scale={[0.9, 0.35, 1.25]}
            castShadow
            material={i % 3 === 0 ? mats.mossBright : mats.mossMid}
          >
            <sphereGeometry args={[0.055, 6, 5]} />
          </mesh>
        )
      })}
    </group>
  )
}

const ORBIT_CRYSTALS = [
  { radius: 0.56, speed: 0.65, height: 2.05, size: [0.09, 0.24], phase: 0 },
  { radius: 0.72, speed: -0.5, height: 2.38, size: [0.08, 0.21], phase: 1.4 },
  { radius: 0.48, speed: 0.78, height: 2.55, size: [0.075, 0.19], phase: 2.8 },
  { radius: 0.66, speed: 0.55, height: 1.92, size: [0.085, 0.22], phase: 4.1 },
  { radius: 0.35, speed: -0.7, height: 2.78, size: [0.06, 0.16], phase: 5.2 },
]

const RISING_MOTES = [
  { angle: 0.2, radius: 0.34, speed: 0.42, phase: 0.0, size: 0.028 },
  { angle: 1.1, radius: 0.48, speed: 0.36, phase: 0.22, size: 0.022 },
  { angle: 2.0, radius: 0.28, speed: 0.5, phase: 0.44, size: 0.03 },
  { angle: 2.9, radius: 0.55, speed: 0.32, phase: 0.66, size: 0.02 },
  { angle: 3.7, radius: 0.4, speed: 0.46, phase: 0.15, size: 0.025 },
  { angle: 4.5, radius: 0.62, speed: 0.38, phase: 0.52, size: 0.022 },
  { angle: 5.3, radius: 0.32, speed: 0.48, phase: 0.81, size: 0.028 },
  { angle: 0.7, radius: 0.52, speed: 0.34, phase: 0.9, size: 0.02 },
  { angle: 1.7, radius: 0.42, speed: 0.44, phase: 0.35, size: 0.024 },
  { angle: 2.5, radius: 0.66, speed: 0.3, phase: 0.73, size: 0.019 },
  { angle: 3.3, radius: 0.24, speed: 0.52, phase: 0.58, size: 0.026 },
  { angle: 4.9, radius: 0.46, speed: 0.4, phase: 0.12, size: 0.023 },
]

export function RuneShrineZone({ phaseOffset = 0, ...props }) {
  const mainCrystalRef = useRef()
  const crystalLightRef = useRef()
  const shardRefs = useRef([])
  const moteRefs = useRef([])
  const mats = useRuneShrineMaterials()

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime() + phaseOffset
    if (mainCrystalRef.current) {
      mainCrystalRef.current.position.y = 2.28 + Math.sin(t * 1.6) * 0.1
      mainCrystalRef.current.rotation.y = t * 0.45
    }
    if (crystalLightRef.current) {
      crystalLightRef.current.intensity = 1.65 + Math.sin(t * 2.8) * 0.25
    }
    for (let i = 0; i < ORBIT_CRYSTALS.length; i++) {
      const mesh = shardRefs.current[i]
      if (!mesh) continue
      const cfg = ORBIT_CRYSTALS[i]
      const angle = t * cfg.speed + cfg.phase
      mesh.position.x = Math.cos(angle) * cfg.radius
      mesh.position.z = Math.sin(angle) * cfg.radius
      mesh.position.y = cfg.height + Math.sin(t * 2.1 + cfg.phase) * 0.08
      mesh.rotation.y = -angle + t * 0.6
      mesh.rotation.z = Math.sin(t * 1.3 + cfg.phase) * 0.18
    }
    for (let i = 0; i < RISING_MOTES.length; i++) {
      const mote = moteRefs.current[i]
      if (!mote) continue
      const cfg = RISING_MOTES[i]
      const cycle = (t * cfg.speed + cfg.phase) % 1
      const swirl = cfg.angle + t * 0.35 + cycle * 0.8
      const r = cfg.radius * (1 - cycle * 0.25)
      mote.position.x = Math.cos(swirl) * r
      mote.position.z = Math.sin(swirl) * r + 0.05
      mote.position.y = 1.55 + cycle * 1.65
      const fade = Math.sin(cycle * Math.PI)
      mote.scale.setScalar(cfg.size * (0.4 + fade * 0.9))
    }
  })

  return (
    <group {...props}>
      {/* Grounded mossy turf skirt */}
      <mesh position={[0, 0.015, 0]} receiveShadow material={mats.turf}>
        <cylinderGeometry args={[2.55, 2.7, 0.03, 14]} />
      </mesh>

      {/* Stepped mossy stone temple platform (3 tiers grounded at y = 0) */}
      <mesh position={[0, 0.11, -0.05]} castShadow receiveShadow material={mats.stoneDark}>
        <boxGeometry args={[3.72, 0.22, 3.62]} />
      </mesh>
      <mesh position={[0, 0.33, -0.18]} castShadow receiveShadow material={mats.stoneMid}>
        <boxGeometry args={[3.12, 0.22, 3.06]} />
      </mesh>
      <mesh position={[0, 0.55, -0.3]} castShadow receiveShadow material={mats.stoneLight}>
        <boxGeometry args={[2.52, 0.22, 2.46]} />
      </mesh>

      {/* Front stone step slabs & stepping stones */}
      <mesh position={[0, 0.11, 1.92]} castShadow receiveShadow material={mats.stoneMid}>
        <boxGeometry args={[1.65, 0.22, 0.42]} />
      </mesh>
      <mesh position={[0, 0.33, 1.48]} castShadow receiveShadow material={mats.stoneLight}>
        <boxGeometry args={[1.35, 0.22, 0.32]} />
      </mesh>
      <mesh position={[-0.45, 0.025, 2.35]} rotation={[0, 0.2, 0]} receiveShadow material={mats.stoneLight}>
        <cylinderGeometry args={[0.24, 0.26, 0.05, 7]} />
      </mesh>
      <mesh position={[0.25, 0.025, 2.48]} rotation={[0, -0.3, 0]} receiveShadow material={mats.stoneMid}>
        <cylinderGeometry args={[0.2, 0.22, 0.05, 7]} />
      </mesh>

      {/* Lush moss cushions across dais steps */}
      <mesh position={[-0.95, 0.67, 0.55]} receiveShadow material={mats.mossBright}>
        <boxGeometry args={[0.58, 0.045, 0.46]} />
      </mesh>
      <mesh position={[0.88, 0.45, 1.08]} receiveShadow material={mats.mossMid}>
        <boxGeometry args={[0.64, 0.045, 0.38]} />
      </mesh>
      <mesh position={[-1.45, 0.23, 1.25]} receiveShadow material={mats.mossBright}>
        <boxGeometry args={[0.45, 0.04, 0.36]} />
      </mesh>

      {/* Back-left stacked carved stone monolith blocks with glowing cyan runes */}
      <group position={[-1.08, 0.66, -0.78]} rotation={[0, 0.38, 0]}>
        <mesh position={[-0.38, 0.36, 0]} castShadow receiveShadow material={mats.carvedMid}>
          <boxGeometry args={[0.68, 0.72, 0.52]} />
        </mesh>
        <mesh position={[-0.38, 0.74, 0]} receiveShadow material={mats.mossBright}>
          <boxGeometry args={[0.64, 0.06, 0.48]} />
        </mesh>
        <RuneGlyph position={[-0.38, 0.36, 0.27]} variant={0} />

        <mesh position={[0.36, 0.48, -0.04]} castShadow receiveShadow material={mats.carvedLight}>
          <boxGeometry args={[0.68, 0.96, 0.54]} />
        </mesh>
        <RuneGlyph position={[0.36, 0.56, 0.24]} variant={1} />

        <mesh position={[-0.36, 1.08, -0.02]} castShadow receiveShadow material={mats.carvedLight}>
          <boxGeometry args={[0.62, 0.68, 0.48]} />
        </mesh>
        <mesh position={[-0.36, 1.44, -0.02]} receiveShadow material={mats.mossMid}>
          <boxGeometry args={[0.58, 0.07, 0.44]} />
        </mesh>
        <RuneGlyph position={[-0.36, 1.08, 0.23]} variant={2} />

        <mesh position={[0.36, 1.32, -0.06]} castShadow receiveShadow material={mats.carvedMid}>
          <boxGeometry args={[0.58, 0.72, 0.46]} />
        </mesh>
        <mesh position={[0.36, 1.7, -0.06]} receiveShadow material={mats.mossBright}>
          <boxGeometry args={[0.52, 0.07, 0.4]} />
        </mesh>
        <RuneGlyph position={[0.36, 1.32, 0.18]} variant={3} />
      </group>

      {/* Curved mossy weathered stone ruin arch framing back-right */}
      <group position={[0.68, 0.66, -0.82]} rotation={[0, -0.32, 0]}>
        {/* Left arch pier */}
        <mesh position={[-0.78, 0.9, 0]} castShadow receiveShadow material={mats.carvedLight}>
          <boxGeometry args={[0.52, 1.8, 0.48]} />
        </mesh>
        <RuneGlyph position={[-0.78, 1.25, 0.25]} variant={2} />

        {/* Right arch pier */}
        <mesh position={[0.78, 0.9, 0]} castShadow receiveShadow material={mats.carvedMid}>
          <boxGeometry args={[0.52, 1.8, 0.48]} />
        </mesh>
        <RuneGlyph position={[0.78, 1.0, 0.25]} variant={1} />

        {/* Curved voussoir arch stones */}
        {[
          { x: -0.68, y: 1.98, rotZ: -0.35 },
          { x: -0.38, y: 2.38, rotZ: -0.78 },
          { x: 0, y: 2.55, rotZ: 0 },
          { x: 0.38, y: 2.38, rotZ: 0.78 },
          { x: 0.68, y: 1.98, rotZ: 0.35 },
        ].map((stone, idx) => (
          <group key={idx} position={[stone.x, stone.y, 0]} rotation={[0, 0, stone.rotZ]}>
            <mesh
              castShadow
              receiveShadow
              material={idx % 2 === 0 ? mats.carvedLight : mats.carvedMid}
            >
              <boxGeometry args={[0.46, 0.44, 0.46]} />
            </mesh>
            <mesh position={[0, 0.24, 0]} receiveShadow material={mats.mossBright}>
              <boxGeometry args={[0.42, 0.06, 0.42]} />
            </mesh>
          </group>
        ))}
        <RuneGlyph position={[0, 2.55, 0.24]} variant={0} />

        {/* Hanging lush leafy vines draping down the arch */}
        <HangingVine position={[0.92, 1.55, 0.22]} length={0.92} mats={mats} />
        <HangingVine position={[0.72, 1.78, 0.26]} length={0.75} mats={mats} />
        <HangingVine position={[0.98, 1.15, -0.08]} length={0.95} mats={mats} />
        <HangingVine position={[0.48, 2.18, 0.24]} length={0.58} mats={mats} />
        <HangingVine position={[-0.65, 2.02, 0.24]} length={0.52} mats={mats} />
      </group>

      {/* Low mossy rune stone on right edge */}
      <group position={[1.55, 0.22, 0.28]} rotation={[0, -0.45, 0]}>
        <mesh position={[0, 0.4, 0]} castShadow receiveShadow material={mats.carvedMid}>
          <boxGeometry args={[0.52, 0.8, 0.46]} />
        </mesh>
        <mesh position={[0, 0.83, 0]} receiveShadow material={mats.mossBright}>
          <boxGeometry args={[0.48, 0.07, 0.42]} />
        </mesh>
        <RuneGlyph position={[0, 0.42, 0.24]} variant={3} scale={0.85} />
      </group>

      {/* Central stepped altar pedestal */}
      <group position={[0, 0.66, 0.05]}>
        <mesh position={[0, 0.1, 0]} castShadow receiveShadow material={mats.stoneDark}>
          <boxGeometry args={[0.94, 0.2, 0.94]} />
        </mesh>
        <mesh position={[0, 0.42, 0]} castShadow receiveShadow material={mats.carvedLight}>
          <boxGeometry args={[0.56, 0.44, 0.56]} />
        </mesh>
        <mesh position={[0, 0.71, 0]} castShadow receiveShadow material={mats.carvedMid}>
          <boxGeometry args={[0.76, 0.14, 0.76]} />
        </mesh>
        {/* Glowing cyan altar top rune slab */}
        <mesh position={[0, 0.795, 0]}>
          <boxGeometry args={[0.54, 0.03, 0.54]} />
          <meshStandardMaterial
            color={PALETTE.crystalLight}
            emissive={PALETTE.runeCyan}
            emissiveIntensity={1.75}
            roughness={0.22}
          />
        </mesh>
      </group>

      {/* Faceted floating cyan crystal cluster + orbiting shards + rising light motes */}
      <pointLight
        ref={crystalLightRef}
        position={[0, 2.3, 0.05]}
        color={PALETTE.runeCyan}
        intensity={1.65}
        distance={5.8}
      />
      <group ref={mainCrystalRef} position={[0, 2.28, 0.05]}>
        {/* Main central faceted crystal spire */}
        <mesh scale={[0.56, 1.2, 0.56]}>
          <octahedronGeometry args={[0.45, 0]} />
          <meshStandardMaterial
            color={PALETTE.crystalLight}
            emissive={PALETTE.runeCyan}
            emissiveIntensity={1.65}
            roughness={0.14}
            metalness={0.15}
            transparent
            opacity={0.92}
          />
        </mesh>
        {/* Side fused crystal facets */}
        <mesh position={[-0.16, -0.14, 0.08]} rotation={[0.15, 0.3, 0.35]} scale={[0.3, 0.68, 0.3]}>
          <octahedronGeometry args={[0.36, 0]} />
          <meshStandardMaterial
            color={PALETTE.crystalLight}
            emissive={PALETTE.runeCyan}
            emissiveIntensity={1.75}
            roughness={0.16}
            transparent
            opacity={0.9}
          />
        </mesh>
        <mesh position={[0.17, -0.1, -0.06]} rotation={[-0.18, -0.2, -0.32]} scale={[0.28, 0.6, 0.28]}>
          <octahedronGeometry args={[0.34, 0]} />
          <meshStandardMaterial
            color={PALETTE.crystalLight}
            emissive={PALETTE.runeCyan}
            emissiveIntensity={1.75}
            roughness={0.16}
            transparent
            opacity={0.9}
          />
        </mesh>
      </group>

      {ORBIT_CRYSTALS.map((cfg, idx) => (
        <mesh
          key={`shard-${idx}`}
          ref={(el) => {
            shardRefs.current[idx] = el
          }}
          position={[cfg.radius, cfg.height, 0]}
          scale={[cfg.size[0] * 10, cfg.size[1] * 10, cfg.size[0] * 10]}
        >
          <octahedronGeometry args={[0.1, 0]} />
          <meshStandardMaterial
            color={PALETTE.crystalLight}
            emissive={PALETTE.runeCyan}
            emissiveIntensity={1.95}
            roughness={0.16}
            transparent
            opacity={0.9}
          />
        </mesh>
      ))}

      {/* Rising cyan light motes */}
      {RISING_MOTES.map((cfg, idx) => (
        <mesh
          key={`mote-${idx}`}
          ref={(el) => {
            moteRefs.current[idx] = el
          }}
          position={[Math.cos(cfg.angle) * cfg.radius, 1.7, Math.sin(cfg.angle) * cfg.radius + 0.05]}
          scale={cfg.size}
        >
          <octahedronGeometry args={[1, 0]} />
          <meshBasicMaterial color={PALETTE.crystalLight} transparent opacity={0.85} />
        </mesh>
      ))}

      {/* Twin stone lanterns flanking front steps */}
      <StoneLantern position={[-1.58, 0, 1.55]} mats={mats} />
      <StoneLantern position={[1.58, 0, 1.55]} mats={mats} />

      {/* Lush ferns & mossy perimeter boulders */}
      <FernCluster position={[-1.95, 0, 0.85]} scale={1.12} mats={mats} />
      <FernCluster position={[1.95, 0, 0.95]} scale={1.18} mats={mats} />
      <FernCluster position={[1.38, 0.22, -0.78]} scale={0.98} mats={mats} />
      <FernCluster position={[0.25, 0.66, -1.1]} scale={0.82} mats={mats} />
      <mesh position={[-2.05, 0.24, -0.15]} castShadow receiveShadow material={mats.stoneDark}>
        <dodecahedronGeometry args={[0.38, 0]} />
      </mesh>
      <mesh position={[2.05, 0.22, -0.35]} castShadow receiveShadow material={mats.stoneMid}>
        <dodecahedronGeometry args={[0.34, 0]} />
      </mesh>
    </group>
  )
}

export default RuneShrineZone
