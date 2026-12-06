import { useRef, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import {
  createPainterlyToonMaterial,
  getPainterlyGrassTexture,
  getPainterlyGrassBump,
  getWoodPlankTexture,
  getWoodBumpTexture,
  getMossyStoneTexture,
  getStoneBumpTexture,
  getFoliageLeafTexture,
  getCanvasFabricTexture,
} from '../utils/stylizedMaterials'

const PALETTE = {
  woodLightTint: '#FFFFFF',
  woodMidTint: '#FFFFFF',
  woodDarkTint: '#F5EDE2',
  canvasTint: '#FFFFFF',
  canvasShadeTint: '#F5EFE2',
  rope: '#B88D58',
  grassTint: '#FFFFFF',
  bushBright: '#FFFFFF',
  bushDark: '#D2ECC4',
  stoneLightTint: '#FFFFFF',
  stoneDarkTint: '#EAE7DC',
  brass: '#DDA944',
  brassDark: '#A37625',
  lensCyan: '#3FD4E6',
  iron: '#555C60',
  lanternGlow: '#FFB347',
  lanternCore: '#FFE599',
}

function useLookoutTowerMaterials() {
  return useMemo(() => {
    const grassMap = getPainterlyGrassTexture(3)
    const grassBump = getPainterlyGrassBump(3)
    const woodPlankMap = getWoodPlankTexture('plank', 1, 2)
    const woodPlankBump = getWoodBumpTexture('plank', 1, 2)
    const woodBeamMap = getWoodPlankTexture('plank', 1, 1)
    const woodBeamBump = getWoodBumpTexture('plank', 1, 1)
    const woodDarkMap = getWoodPlankTexture('dark', 1, 2)
    const woodDarkBump = getWoodBumpTexture('dark', 1, 2)
    const stoneMap = getMossyStoneTexture('mossy', 2, 2)
    const stoneBump = getStoneBumpTexture(2, 2)
    const leafMap = getFoliageLeafTexture('#549E3B')
    const leafBrightMap = getFoliageLeafTexture('#7BC24B')
    const canvasMap = getCanvasFabricTexture('#DFD2B5', '#B9A682')

    return {
      grass: createPainterlyToonMaterial({
        color: PALETTE.grassTint,
        map: grassMap,
        bumpMap: grassBump,
        bumpScale: 0.04,
      }),
      stoneLight: createPainterlyToonMaterial({
        color: PALETTE.stoneLightTint,
        map: stoneMap,
        bumpMap: stoneBump,
        bumpScale: 0.05,
      }),
      stoneDark: createPainterlyToonMaterial({
        color: PALETTE.stoneDarkTint,
        map: stoneMap,
        bumpMap: stoneBump,
        bumpScale: 0.05,
      }),
      bushBright: createPainterlyToonMaterial({
        color: PALETTE.bushBright,
        map: leafBrightMap,
      }),
      bushDark: createPainterlyToonMaterial({
        color: PALETTE.bushDark,
        map: leafMap,
      }),
      woodLight: createPainterlyToonMaterial({
        color: PALETTE.woodLightTint,
        map: woodBeamMap,
        bumpMap: woodBeamBump,
        bumpScale: 0.03,
      }),
      woodMid: createPainterlyToonMaterial({
        color: PALETTE.woodMidTint,
        map: woodPlankMap,
        bumpMap: woodPlankBump,
        bumpScale: 0.035,
      }),
      woodDark: createPainterlyToonMaterial({
        color: PALETTE.woodDarkTint,
        map: woodDarkMap,
        bumpMap: woodDarkBump,
        bumpScale: 0.035,
      }),
      canvasMain: createPainterlyToonMaterial({
        color: PALETTE.canvasTint,
        map: canvasMap,
        side: THREE.DoubleSide,
      }),
      canvasShade: createPainterlyToonMaterial({
        color: PALETTE.canvasShadeTint,
        map: canvasMap,
        side: THREE.DoubleSide,
      }),
      rope: createPainterlyToonMaterial({
        color: PALETTE.rope,
      }),
    }
  }, [])
}

function TimberBrace({ start, end, thickness = 0.1, mat }) {
  const dx = end[0] - start[0]
  const dy = end[1] - start[1]
  const dz = end[2] - start[2]
  const length = Math.hypot(dx, dy, dz)
  const cx = (start[0] + end[0]) / 2
  const cy = (start[1] + end[1]) / 2
  const cz = (start[2] + end[2]) / 2

  const horiz = Math.hypot(dx, dz)
  const yaw = Math.atan2(dx, dz)
  const tilt = Math.atan2(horiz, dy)

  return (
    <group position={[cx, cy, cz]} rotation={[0, yaw, 0]}>
      <mesh rotation={[tilt, 0, 0]} castShadow receiveShadow material={mat}>
        <boxGeometry args={[thickness, length, thickness]} />
      </mesh>
    </group>
  )
}

function SlattedDeck({ position = [0, 0, 0], width = 2.2, depth = 2.2, plankCount = 8, mats }) {
  const step = width / plankCount
  const plankWidth = step * 0.84
  const planks = useMemo(
    () =>
      Array.from({ length: plankCount }, (_, i) => -width / 2 + step * 0.5 + i * step),
    [width, plankCount, step]
  )

  return (
    <group position={position}>
      {/* Supporting cross joists */}
      {[-depth * 0.4, 0, depth * 0.4].map((jz, idx) => (
        <mesh key={idx} position={[0, -0.05, jz]} castShadow receiveShadow material={mats.woodDark}>
          <boxGeometry args={[width - 0.12, 0.085, 0.12]} />
        </mesh>
      ))}
      {/* Individual slatted planks */}
      {planks.map((px, idx) => (
        <mesh
          key={idx}
          position={[px, 0.025, 0]}
          castShadow
          receiveShadow
          material={idx % 2 === 0 ? mats.woodLight : mats.woodMid}
        >
          <boxGeometry args={[plankWidth, 0.065, depth]} />
        </mesh>
      ))}
    </group>
  )
}

function Ladder({ position, rotation = [0, 0, 0], height = 2.15, width = 0.52, rungs = 7, mats }) {
  const rungOffsets = useMemo(
    () => Array.from({ length: rungs }, (_, i) => ((i + 0.6) / rungs) * height),
    [rungs, height]
  )
  return (
    <group position={position} rotation={rotation}>
      <mesh position={[-width / 2, height / 2, 0]} castShadow receiveShadow material={mats.woodDark}>
        <boxGeometry args={[0.068, height, 0.068]} />
      </mesh>
      <mesh position={[width / 2, height / 2, 0]} castShadow receiveShadow material={mats.woodDark}>
        <boxGeometry args={[0.068, height, 0.068]} />
      </mesh>
      {rungOffsets.map((y, idx) => (
        <mesh key={idx} position={[0, y, 0]} castShadow material={mats.woodLight}>
          <boxGeometry args={[width, 0.045, 0.055]} />
        </mesh>
      ))}
    </group>
  )
}

function Barrel({ position, scale = 1, mats }) {
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.28, 0]} castShadow receiveShadow material={mats.woodMid}>
        <cylinderGeometry args={[0.2, 0.18, 0.56, 12]} />
      </mesh>
      <mesh position={[0, 0.555, 0]} receiveShadow material={mats.woodDark}>
        <cylinderGeometry args={[0.175, 0.175, 0.02, 12]} />
      </mesh>
      <mesh position={[0, 0.14, 0]}>
        <cylinderGeometry args={[0.205, 0.205, 0.04, 12]} />
        <meshStandardMaterial color={PALETTE.iron} metalness={0.58} roughness={0.44} />
      </mesh>
      <mesh position={[0, 0.42, 0]}>
        <cylinderGeometry args={[0.205, 0.205, 0.04, 12]} />
        <meshStandardMaterial color={PALETTE.iron} metalness={0.58} roughness={0.44} />
      </mesh>
    </group>
  )
}

function CargoCrate({ position, rotation = [0, 0, 0], size = 0.48, mats }) {
  return (
    <group position={position} rotation={rotation}>
      <mesh position={[0, size / 2, 0]} castShadow receiveShadow material={mats.woodLight}>
        <boxGeometry args={[size, size, size]} />
      </mesh>
      {/* Frame battens */}
      <mesh position={[0, size / 2, 0]} castShadow material={mats.woodDark}>
        <boxGeometry args={[size + 0.03, size * 0.16, size + 0.03]} />
      </mesh>
      <mesh position={[0, size / 2, 0]} rotation={[0, 0, 0.78]} castShadow material={mats.woodDark}>
        <boxGeometry args={[size * 0.14, size * 1.18, size + 0.02]} />
      </mesh>
    </group>
  )
}

function TrailSignpost({ position = [0.48, 0, 2.02], mats }) {
  const arrows = [
    { y: 0.96, rotY: 0.35, dir: 1, useLight: true },
    { y: 0.76, rotY: -0.4, dir: -1, useLight: false },
    { y: 0.56, rotY: 0.12, dir: 1, useLight: true },
  ]

  return (
    <group position={position}>
      <mesh position={[0, 0.6, 0]} castShadow receiveShadow material={mats.woodDark}>
        <cylinderGeometry args={[0.055, 0.068, 1.2, 8]} />
      </mesh>
      <mesh position={[0, 1.21, 0]} castShadow material={mats.woodDark}>
        <cylinderGeometry args={[0.038, 0.055, 0.05, 8]} />
      </mesh>
      {arrows.map((arrow, idx) => {
        const mat = arrow.useLight ? mats.woodLight : mats.woodMid
        return (
          <group key={idx} position={[0, arrow.y, 0]} rotation={[0, arrow.rotY, 0]}>
            <mesh position={[arrow.dir * 0.18, 0, 0]} castShadow material={mat}>
              <boxGeometry args={[0.48, 0.13, 0.04]} />
            </mesh>
            <mesh
              position={[arrow.dir * 0.46, 0, 0]}
              rotation={[0, 0, arrow.dir > 0 ? -Math.PI / 2 : Math.PI / 2]}
              castShadow
              material={mat}
            >
              <coneGeometry args={[0.085, 0.14, 4]} />
            </mesh>
          </group>
        )
      })}
    </group>
  )
}

export function LookoutTowerZone({ phaseOffset = 0, ...props }) {
  const lanternPivotRef = useRef()
  const telescopeHeadRef = useRef()
  const mats = useLookoutTowerMaterials()

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime() + phaseOffset
    if (lanternPivotRef.current) {
      lanternPivotRef.current.rotation.z = Math.sin(t * 1.8) * 0.07
      lanternPivotRef.current.rotation.x = Math.cos(t * 1.3) * 0.04
    }
    if (telescopeHeadRef.current) {
      telescopeHeadRef.current.rotation.y = Math.sin(t * 0.42) * 0.65
    }
  })

  const baseHalf = 1.1
  const deckHalf = 0.92
  const deckY = 3.85
  const midY = 1.95
  const roofPostTopY = 5.65

  const cornerLegs = [
    [[-baseHalf, 0, -baseHalf], [-deckHalf, deckY, -deckHalf]],
    [[baseHalf, 0, -baseHalf], [deckHalf, deckY, -deckHalf]],
    [[-baseHalf, 0, baseHalf], [-deckHalf, deckY, baseHalf]],
    [[baseHalf, 0, baseHalf], [deckHalf, deckY, baseHalf]],
  ]

  return (
    <group {...props}>
      {/* Mossy stone corner footings grounding each tower leg directly into the hillside */}
      {[
        [-baseHalf, -baseHalf],
        [baseHalf, -baseHalf],
        [-baseHalf, baseHalf],
        [baseHalf, baseHalf],
      ].map(([fx, fz], idx) => (
        <mesh
          key={`footing-${idx}`}
          position={[fx, 0.04, fz]}
          rotation={[0, idx * 0.9, 0]}
          castShadow
          receiveShadow
          material={idx % 2 === 0 ? mats.stoneDark : mats.stoneLight}
        >
          <cylinderGeometry args={[0.17, 0.23, 0.14, 7]} />
        </mesh>
      ))}
      {/* Craggy mossy rock outcrops flanking the hillock */}
      <mesh position={[-1.48, 0.44, -0.58]} rotation={[0.2, 0.5, 0.1]} castShadow receiveShadow material={mats.stoneDark}>
        <dodecahedronGeometry args={[0.74, 0]} />
      </mesh>
      <mesh position={[-1.88, 0.25, -0.25]} rotation={[0.1, -0.4, 0.2]} castShadow receiveShadow material={mats.stoneLight}>
        <dodecahedronGeometry args={[0.45, 0]} />
      </mesh>
      <mesh position={[1.52, 0.56, -0.78]} rotation={[-0.15, 0.8, 0]} castShadow receiveShadow material={mats.stoneLight}>
        <dodecahedronGeometry args={[0.88, 0]} />
      </mesh>
      <mesh position={[1.85, 0.3, -0.35]} rotation={[0.2, 0.2, -0.2]} castShadow receiveShadow material={mats.stoneDark}>
        <dodecahedronGeometry args={[0.52, 0]} />
      </mesh>
      {/* Lush hillside bush clusters */}
      <group position={[-1.68, 0.24, 0.42]}>
        <mesh castShadow receiveShadow material={mats.bushDark}>
          <sphereGeometry args={[0.42, 8, 6]} />
        </mesh>
        <mesh position={[0.2, 0.12, -0.15]} castShadow material={mats.bushBright}>
          <sphereGeometry args={[0.3, 8, 6]} />
        </mesh>
      </group>
      <group position={[1.78, 0.26, 0.38]}>
        <mesh castShadow receiveShadow material={mats.bushDark}>
          <sphereGeometry args={[0.44, 8, 6]} />
        </mesh>
        <mesh position={[-0.18, 0.14, 0.12]} castShadow material={mats.bushBright}>
          <sphereGeometry args={[0.32, 8, 6]} />
        </mesh>
      </group>

      {/* 4 Main tower corner legs */}
      {cornerLegs.map(([start, end], idx) => (
        <TimberBrace key={idx} start={start} end={end} thickness={0.14} mat={mats.woodMid} />
      ))}

      {/* Mid-level ledger beams & slatted landing deck (y = 1.95) */}
      <TimberBrace start={[-1.01, midY, -1.01]} end={[1.01, midY, -1.01]} thickness={0.1} mat={mats.woodDark} />
      <TimberBrace start={[-1.01, midY, 1.01]} end={[1.01, midY, 1.01]} thickness={0.1} mat={mats.woodDark} />
      <TimberBrace start={[-1.01, midY, -1.01]} end={[-1.01, midY, 1.01]} thickness={0.1} mat={mats.woodDark} />
      <TimberBrace start={[1.01, midY, -1.01]} end={[1.01, midY, 1.01]} thickness={0.1} mat={mats.woodDark} />
      <SlattedDeck position={[0.2, midY + 0.04, 0]} width={1.65} depth={1.95} plankCount={7} mats={mats} />

      {/* X-bracing on back, left, right (lower & upper bays) */}
      <TimberBrace start={[-baseHalf, 0.1, -baseHalf]} end={[1.01, midY, -1.01]} thickness={0.075} mat={mats.woodMid} />
      <TimberBrace start={[baseHalf, 0.1, -baseHalf]} end={[-1.01, midY, -1.01]} thickness={0.075} mat={mats.woodMid} />
      <TimberBrace start={[-1.01, midY, -1.01]} end={[deckHalf, deckY, -deckHalf]} thickness={0.075} mat={mats.woodMid} />
      <TimberBrace start={[1.01, midY, -1.01]} end={[-deckHalf, deckY, -deckHalf]} thickness={0.075} mat={mats.woodMid} />

      <TimberBrace start={[-baseHalf, 0.1, -baseHalf]} end={[-1.01, midY, 1.01]} thickness={0.075} mat={mats.woodMid} />
      <TimberBrace start={[-baseHalf, 0.1, baseHalf]} end={[-1.01, midY, -1.01]} thickness={0.075} mat={mats.woodMid} />
      <TimberBrace start={[-1.01, midY, -1.01]} end={[-deckHalf, deckY, deckHalf]} thickness={0.075} mat={mats.woodMid} />
      <TimberBrace start={[-1.01, midY, 1.01]} end={[-deckHalf, deckY, -deckHalf]} thickness={0.075} mat={mats.woodMid} />

      <TimberBrace start={[baseHalf, 0.1, -baseHalf]} end={[1.01, midY, 1.01]} thickness={0.075} mat={mats.woodMid} />
      <TimberBrace start={[baseHalf, 0.1, baseHalf]} end={[1.01, midY, -1.01]} thickness={0.075} mat={mats.woodMid} />
      <TimberBrace start={[1.01, midY, -1.01]} end={[deckHalf, deckY, deckHalf]} thickness={0.075} mat={mats.woodMid} />
      <TimberBrace start={[1.01, midY, 1.01]} end={[deckHalf, deckY, -deckHalf]} thickness={0.075} mat={mats.woodMid} />

      {/* Lower angled front ladder (y = 0 -> midY = 1.95) */}
      <Ladder position={[-0.25, 0, 1.48]} rotation={[-0.24, 0, 0]} height={2.12} rungs={7} mats={mats} />

      {/* Upper angled right-side ladder (midY = 1.95 -> deckY = 3.85) */}
      <Ladder position={[1.18, midY, 0.12]} rotation={[0, Math.PI / 2, 0.2]} height={2.05} rungs={6} mats={mats} />

      {/* Upper slatted lookout deck floor (y = 3.85) */}
      <SlattedDeck position={[0, deckY + 0.04, 0]} width={2.22} depth={2.22} plankCount={9} mats={mats} />

      {/* Upper deck corner roof posts (y = 3.9 -> 5.65) */}
      {[
        [-deckHalf, -deckHalf],
        [deckHalf, -deckHalf],
        [-deckHalf, deckHalf],
        [deckHalf, deckHalf],
      ].map(([x, z], idx) => (
        <mesh
          key={idx}
          position={[x, (deckY + roofPostTopY) / 2, z]}
          castShadow
          receiveShadow
          material={mats.woodDark}
        >
          <boxGeometry args={[0.12, roofPostTopY - deckY, 0.12]} />
        </mesh>
      ))}

      {/* Upper deck railings & mid balusters */}
      {/* Front (+Z) */}
      <mesh position={[0, deckY + 0.78, deckHalf]} castShadow material={mats.woodMid}>
        <boxGeometry args={[1.92, 0.08, 0.08]} />
      </mesh>
      <mesh position={[0, deckY + 0.44, deckHalf]} castShadow material={mats.woodLight}>
        <boxGeometry args={[1.92, 0.06, 0.06]} />
      </mesh>
      {[-0.45, 0, 0.45].map((bx, i) => (
        <mesh key={`fb-${i}`} position={[bx, deckY + 0.42, deckHalf]} castShadow material={mats.woodDark}>
          <boxGeometry args={[0.05, 0.72, 0.05]} />
        </mesh>
      ))}
      {/* Back (-Z) */}
      <mesh position={[0, deckY + 0.78, -deckHalf]} castShadow material={mats.woodMid}>
        <boxGeometry args={[1.92, 0.08, 0.08]} />
      </mesh>
      <mesh position={[0, deckY + 0.44, -deckHalf]} castShadow material={mats.woodLight}>
        <boxGeometry args={[1.92, 0.06, 0.06]} />
      </mesh>
      {[-0.45, 0, 0.45].map((bx, i) => (
        <mesh key={`bb-${i}`} position={[bx, deckY + 0.42, -deckHalf]} castShadow material={mats.woodDark}>
          <boxGeometry args={[0.05, 0.72, 0.05]} />
        </mesh>
      ))}
      {/* Left (-X) */}
      <mesh position={[-deckHalf, deckY + 0.78, 0]} castShadow material={mats.woodMid}>
        <boxGeometry args={[0.08, 0.08, 1.92]} />
      </mesh>
      <mesh position={[-deckHalf, deckY + 0.44, 0]} castShadow material={mats.woodLight}>
        <boxGeometry args={[0.06, 0.06, 1.92]} />
      </mesh>
      {[-0.45, 0, 0.45].map((bz, i) => (
        <mesh key={`lb-${i}`} position={[-deckHalf, deckY + 0.42, bz]} castShadow material={mats.woodDark}>
          <boxGeometry args={[0.05, 0.72, 0.05]} />
        </mesh>
      ))}
      {/* Right (+X) partial railing leaving ladder opening */}
      <mesh position={[deckHalf, deckY + 0.78, -0.52]} castShadow material={mats.woodMid}>
        <boxGeometry args={[0.08, 0.08, 0.86]} />
      </mesh>

      {/* Pitched stitched beige canvas canopy roof (~5.65m to 6.2m) */}
      <group position={[0, roofPostTopY, 0]}>
        {/* Horizontal eave poles & ridge pole */}
        <mesh position={[-deckHalf, 0.04, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow material={mats.woodMid}>
          <cylinderGeometry args={[0.045, 0.045, 2.28, 8]} />
        </mesh>
        <mesh position={[deckHalf, 0.04, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow material={mats.woodMid}>
          <cylinderGeometry args={[0.045, 0.045, 2.28, 8]} />
        </mesh>
        <mesh position={[0, 0.48, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow material={mats.woodDark}>
          <cylinderGeometry args={[0.055, 0.055, 2.42, 8]} />
        </mesh>
        {/* Lookout summit flagpole & amber pennant */}
        <group position={[0, 0.48, -0.75]}>
          <mesh position={[0, 0.46, 0]} castShadow material={mats.woodDark}>
            <cylinderGeometry args={[0.026, 0.032, 0.92, 6]} />
          </mesh>
          <mesh position={[0, 0.94, 0]} material={mats.iron}>
            <sphereGeometry args={[0.045, 8, 6]} />
          </mesh>
          <mesh position={[0.24, 0.78, 0]} rotation={[0, 0, -0.08]} castShadow>
            <boxGeometry args={[0.48, 0.22, 0.025]} />
            <meshStandardMaterial color="#E66445" roughness={0.68} />
          </mesh>
        </group>
        {/* Pitched canvas canopy slopes */}
        <mesh position={[-0.52, 0.25, 0]} rotation={[0, 0, 0.42]} castShadow receiveShadow material={mats.canvasMain}>
          <boxGeometry args={[1.2, 0.045, 2.26]} />
        </mesh>
        <mesh position={[0.52, 0.25, 0]} rotation={[0, 0, -0.42]} castShadow receiveShadow material={mats.canvasShade}>
          <boxGeometry args={[1.2, 0.045, 2.26]} />
        </mesh>
        {/* Corner coiled rope ties + hanging rope tails */}
        {[
          [-deckHalf, 0, deckHalf],
          [deckHalf, 0, deckHalf],
          [-deckHalf, 0, -deckHalf],
          [deckHalf, 0, -deckHalf],
        ].map(([x, y, z], idx) => (
          <group key={idx} position={[x, y - 0.04, z]}>
            <mesh rotation={[Math.PI / 2, 0, 0]} material={mats.rope}>
              <torusGeometry args={[0.075, 0.022, 6, 12]} />
            </mesh>
            <mesh position={[0, -0.05, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.rope}>
              <torusGeometry args={[0.072, 0.018, 6, 12]} />
            </mesh>
            <mesh position={[x > 0 ? 0.065 : -0.065, -0.16, 0]} material={mats.rope}>
              <cylinderGeometry args={[0.012, 0.01, 0.22, 5]} />
            </mesh>
          </group>
        ))}

        {/* Extended timber jib arm with diagonal brace + hanging warm lantern */}
        <mesh position={[deckHalf + 0.34, -0.22, 0.65]} castShadow material={mats.woodDark}>
          <boxGeometry args={[0.8, 0.09, 0.09]} />
        </mesh>
        <mesh position={[deckHalf + 0.16, -0.42, 0.65]} rotation={[0, 0, 0.72]} castShadow material={mats.woodMid}>
          <boxGeometry args={[0.07, 0.48, 0.07]} />
        </mesh>
        <group ref={lanternPivotRef} position={[deckHalf + 0.68, -0.26, 0.65]}>
          <mesh position={[0, -0.1, 0]} material={mats.rope}>
            <cylinderGeometry args={[0.012, 0.012, 0.2, 6]} />
          </mesh>
          <mesh position={[0, -0.22, 0]} castShadow>
            <coneGeometry args={[0.145, 0.1, 6]} />
            <meshStandardMaterial color={PALETTE.iron} metalness={0.58} roughness={0.44} />
          </mesh>
          <mesh position={[0, -0.34, 0]}>
            <cylinderGeometry args={[0.092, 0.076, 0.18, 6]} />
            <meshStandardMaterial
              color={PALETTE.lanternCore}
              emissive={PALETTE.lanternGlow}
              emissiveIntensity={2.15}
              roughness={0.2}
            />
          </mesh>
          {/* Lantern cage struts */}
          {[0, 1.57, 3.14, 4.71].map((ang, i) => (
            <mesh key={i} position={[Math.cos(ang) * 0.09, -0.34, Math.sin(ang) * 0.09]}>
              <cylinderGeometry args={[0.008, 0.008, 0.19, 5]} />
              <meshStandardMaterial color={PALETTE.iron} metalness={0.6} roughness={0.45} />
            </mesh>
          ))}
          <mesh position={[0, -0.44, 0]} castShadow>
            <cylinderGeometry args={[0.095, 0.07, 0.04, 6]} />
            <meshStandardMaterial color={PALETTE.iron} metalness={0.58} roughness={0.44} />
          </mesh>
          <pointLight
            position={[0, -0.34, 0]}
            color={PALETTE.lanternGlow}
            intensity={1.45}
            distance={5.2}
          />
        </group>
      </group>

      {/* Detailed brass telescope on wooden tripod on upper lookout deck */}
      <group position={[-0.12, deckY + 0.07, 0.34]}>
        {/* 3 Tripod legs + brass foot tips */}
        {[0, 2.09, 4.18].map((a, idx) => (
          <group key={idx}>
            <mesh
              position={[Math.sin(a) * 0.14, 0.32, Math.cos(a) * 0.14]}
              rotation={[0.24 * Math.cos(a), 0, -0.24 * Math.sin(a)]}
              castShadow
              material={mats.woodDark}
            >
              <cylinderGeometry args={[0.022, 0.018, 0.68, 7]} />
            </mesh>
            <mesh
              position={[Math.sin(a) * 0.21, 0.02, Math.cos(a) * 0.21]}
              castShadow
            >
              <cylinderGeometry args={[0.018, 0.012, 0.04, 6]} />
              <meshStandardMaterial color={PALETTE.brassDark} metalness={0.7} roughness={0.32} />
            </mesh>
          </group>
        ))}
        {/* Tripod brass yoke */}
        <mesh position={[0, 0.64, 0]} castShadow>
          <cylinderGeometry args={[0.048, 0.058, 0.08, 10]} />
          <meshStandardMaterial color={PALETTE.brassDark} metalness={0.72} roughness={0.3} />
        </mesh>
        {/* Rotating brass telescope optical assembly */}
        <group ref={telescopeHeadRef} position={[0, 0.72, 0]}>
          <group rotation={[0.12, 0, 0]}>
            {/* Main tapered brass barrel */}
            <mesh position={[0, 0, 0.06]} rotation={[Math.PI / 2, 0, 0]} castShadow>
              <cylinderGeometry args={[0.072, 0.046, 0.56, 14]} />
              <meshStandardMaterial color={PALETTE.brass} metalness={0.75} roughness={0.26} />
            </mesh>
            {/* Mid brass reinforcement collar */}
            <mesh position={[0, 0, 0.08]} rotation={[Math.PI / 2, 0, 0]} castShadow>
              <cylinderGeometry args={[0.066, 0.066, 0.045, 14]} />
              <meshStandardMaterial color={PALETTE.brassDark} metalness={0.75} roughness={0.3} />
            </mesh>
            {/* Small top finder scope */}
            <mesh position={[0, 0.085, 0.08]} rotation={[Math.PI / 2, 0, 0]} castShadow>
              <cylinderGeometry args={[0.018, 0.016, 0.22, 10]} />
              <meshStandardMaterial color={PALETTE.brass} metalness={0.72} roughness={0.28} />
            </mesh>
            {/* Objective dew shield & glowing cyan lens */}
            <mesh position={[0, 0, 0.36]} rotation={[Math.PI / 2, 0, 0]} castShadow>
              <cylinderGeometry args={[0.084, 0.076, 0.09, 14]} />
              <meshStandardMaterial color={PALETTE.brassDark} metalness={0.78} roughness={0.28} />
            </mesh>
            <mesh position={[0, 0, 0.405]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.064, 0.064, 0.015, 14]} />
              <meshStandardMaterial
                color={PALETTE.lensCyan}
                emissive={PALETTE.lensCyan}
                emissiveIntensity={0.55}
                roughness={0.12}
                metalness={0.25}
              />
            </mesh>
            {/* Brass eyepiece */}
            <mesh position={[0, 0, -0.26]} rotation={[Math.PI / 2, 0, 0]} castShadow>
              <cylinderGeometry args={[0.028, 0.036, 0.13, 10]} />
              <meshStandardMaterial color={PALETTE.brassDark} metalness={0.75} roughness={0.3} />
            </mesh>
          </group>
        </group>
      </group>

      {/* Barrels & cross-braced cargo crates clustered at base */}
      <Barrel position={[-1.48, 0, 0.92]} mats={mats} />
      <Barrel position={[1.18, 0, 1.38]} scale={0.95} mats={mats} />
      <CargoCrate position={[1.7, 0, 1.15]} rotation={[0, 0.28, 0]} size={0.46} mats={mats} />
      <CargoCrate position={[1.66, 0.46, 1.12]} rotation={[0, -0.18, 0]} size={0.36} mats={mats} />
      <CargoCrate position={[1.45, 0, 1.72]} rotation={[0, -0.45, 0]} size={0.42} mats={mats} />

      {/* Multi-arrow wooden trail signpost near the front */}
      <TrailSignpost position={[0.48, 0, 2.02]} mats={mats} />
    </group>
  )
}

export default LookoutTowerZone
