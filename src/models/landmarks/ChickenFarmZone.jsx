import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import { Chicken } from '../characters/CompanionsAndFauna.jsx'
import { useWorld } from '../../context/WorldContext.jsx'
import { playEggCollect, playFeedScatter } from '../../utils/soundEffects.js'
import {
  createPainterlyToonMaterial,
  getPainterlyGrassTexture,
  getPainterlyGrassBump,
  getWoodPlankTexture,
  getWoodBumpTexture,
  getTilledSoilTexture,
  getStrawHayTexture,
  getStoneBumpTexture,
} from '../utils/stylizedMaterials'

const PALETTE = {
  woodLightTint: '#FFFFFF',
  woodMidTint: '#FFFFFF',
  woodDarkTint: '#F5EDE2',
  shingleTint: '#FFFFFF',
  coopShadow: '#4A3120',
  hayTint: '#FFFFFF',
  hayShadeTint: '#FAF0D4',
  twine: '#A87D49',
  grain: '#F5BC4E',
  metal: '#9CA8B0',
  metalDark: '#6A757C',
  ceramic: '#F2EBE0',
  redEnamel: '#CC3B2E',
  water: '#3FD4E6',
  dirtTint: '#F5EAE0',
  grassTint: '#FFFFFF',
  egg: '#FAF2DF',
}

function useChickenFarmMaterials() {
  return useMemo(() => {
    const grassMap = getPainterlyGrassTexture(4)
    const grassBump = getPainterlyGrassBump(4)
    const dirtMap = getTilledSoilTexture(2, 2)
    const dirtBump = getStoneBumpTexture(2, 2)
    const woodPlankMap = getWoodPlankTexture('plank', 1, 1)
    const woodPlankBump = getWoodBumpTexture('plank', 1, 1)
    const woodWallMap = getWoodPlankTexture('plank', 2, 2)
    const woodWallBump = getWoodBumpTexture('plank', 2, 2)
    const woodDarkMap = getWoodPlankTexture('dark', 1, 1)
    const woodDarkBump = getWoodBumpTexture('dark', 1, 1)
    const shingleMap = getWoodPlankTexture('shingle', 2, 2)
    const shingleBump = getWoodBumpTexture('shingle', 2, 2)
    const hayMap = getStrawHayTexture(2, 1)
    const hayBeddingMap = getStrawHayTexture(3, 3)

    return {
      grass: createPainterlyToonMaterial({
        color: PALETTE.grassTint,
        map: grassMap,
        bumpMap: grassBump,
        bumpScale: 0.035,
      }),
      dirt: createPainterlyToonMaterial({
        color: PALETTE.dirtTint,
        map: dirtMap,
        bumpMap: dirtBump,
        bumpScale: 0.03,
      }),
      woodLight: createPainterlyToonMaterial({
        color: PALETTE.woodLightTint,
        map: woodPlankMap,
        bumpMap: woodPlankBump,
        bumpScale: 0.03,
      }),
      woodMid: createPainterlyToonMaterial({
        color: PALETTE.woodMidTint,
        map: woodPlankMap,
        bumpMap: woodPlankBump,
        bumpScale: 0.035,
      }),
      woodWall: createPainterlyToonMaterial({
        color: PALETTE.woodMidTint,
        map: woodWallMap,
        bumpMap: woodWallBump,
        bumpScale: 0.035,
      }),
      woodDark: createPainterlyToonMaterial({
        color: PALETTE.woodDarkTint,
        map: woodDarkMap,
        bumpMap: woodDarkBump,
        bumpScale: 0.035,
      }),
      shingle: createPainterlyToonMaterial({
        color: PALETTE.shingleTint,
        map: shingleMap,
        bumpMap: shingleBump,
        bumpScale: 0.045,
      }),
      coopShadow: createPainterlyToonMaterial({
        color: PALETTE.coopShadow,
      }),
      hay: createPainterlyToonMaterial({
        color: PALETTE.hayTint,
        map: hayMap,
        bumpMap: woodPlankBump,
        bumpScale: 0.03,
      }),
      hayBedding: createPainterlyToonMaterial({
        color: PALETTE.hayShadeTint,
        map: hayBeddingMap,
        bumpMap: grassBump,
        bumpScale: 0.025,
      }),
      twine: createPainterlyToonMaterial({
        color: PALETTE.twine,
      }),
      grain: createPainterlyToonMaterial({
        color: PALETTE.grain,
        map: hayMap,
      }),
      redEnamel: createPainterlyToonMaterial({
        color: PALETTE.redEnamel,
      }),
      ceramic: createPainterlyToonMaterial({
        color: PALETTE.ceramic,
      }),
      egg: createPainterlyToonMaterial({
        color: PALETTE.egg,
      }),
    }
  }, [])
}

function FencePost({ position, height = 0.76, mats }) {
  return (
    <group position={position}>
      <mesh position={[0, height / 2, 0]} castShadow receiveShadow material={mats.woodMid}>
        <boxGeometry args={[0.13, height, 0.13]} />
      </mesh>
      <mesh position={[0, height + 0.025, 0]} castShadow material={mats.woodDark}>
        <boxGeometry args={[0.155, 0.05, 0.155]} />
      </mesh>
    </group>
  )
}

function FenceRail({ start, end, mats }) {
  const dx = end[0] - start[0]
  const dz = end[2] - start[2]
  const length = Math.hypot(dx, dz)
  const angle = Math.atan2(dx, dz)
  const cx = (start[0] + end[0]) / 2
  const cz = (start[2] + end[2]) / 2

  return (
    <group position={[cx, 0, cz]} rotation={[0, angle, 0]}>
      <mesh position={[0, 0.27, 0]} castShadow receiveShadow material={mats.woodMid}>
        <boxGeometry args={[0.05, 0.085, length]} />
      </mesh>
      <mesh position={[0, 0.55, 0]} castShadow receiveShadow material={mats.woodLight}>
        <boxGeometry args={[0.05, 0.085, length]} />
      </mesh>
    </group>
  )
}

function RaisedCoop({ position = [1.05, 0, -1.05], rotation = [0, -0.24, 0], mats }) {
  const slats = [0.18, 0.36, 0.54, 0.72, 0.9, 1.06]
  return (
    <group position={position} rotation={rotation}>
      {/* 4 Timber stilts grounded at y = 0 */}
      {[
        [-0.62, -0.52],
        [0.62, -0.52],
        [-0.62, 0.52],
        [0.62, 0.52],
      ].map(([x, z], idx) => (
        <mesh key={idx} position={[x, 0.34, z]} castShadow receiveShadow material={mats.woodDark}>
          <boxGeometry args={[0.11, 0.68, 0.11]} />
        </mesh>
      ))}

      {/* Support deck frame */}
      <mesh position={[0, 0.64, 0]} castShadow receiveShadow material={mats.woodDark}>
        <boxGeometry args={[1.48, 0.09, 1.26]} />
      </mesh>

      {/* Coop main weathered plank body */}
      <mesh position={[0, 1.14, 0]} castShadow receiveShadow material={mats.woodWall}>
        <boxGeometry args={[1.34, 0.92, 1.12]} />
      </mesh>

      {/* Corner timber trim posts */}
      {[
        [-0.65, -0.54],
        [0.65, -0.54],
        [-0.65, 0.54],
        [0.65, 0.54],
      ].map(([x, z], idx) => (
        <mesh key={idx} position={[x, 1.14, z]} castShadow material={mats.woodDark}>
          <boxGeometry args={[0.085, 0.94, 0.085]} />
        </mesh>
      ))}

      {/* Side nesting box with straw & eggs visible at slightly raised lid */}
      <group position={[0.78, 0.98, 0]}>
        <mesh castShadow receiveShadow material={mats.woodLight}>
          <boxGeometry args={[0.32, 0.42, 0.76]} />
        </mesh>
        {/* Nesting box divider */}
        <mesh position={[0.02, 0.02, 0]} material={mats.woodDark}>
          <boxGeometry args={[0.3, 0.4, 0.04]} />
        </mesh>
        {/* Straw & 3 cream eggs peeking out on front ledge */}
        <mesh position={[0.08, 0.21, 0.18]} material={mats.hay}>
          <boxGeometry args={[0.2, 0.05, 0.32]} />
        </mesh>
        {[
          [0.11, 0.25, 0.14],
          [0.06, 0.25, 0.22],
          [0.12, 0.25, 0.25],
        ].map(([ex, ey, ez], i) => (
          <mesh key={i} position={[ex, ey, ez]} scale={[0.9, 1.2, 0.9]} castShadow material={mats.egg}>
            <sphereGeometry args={[0.032, 8, 7]} />
          </mesh>
        ))}
        {/* Hinged shingled nesting box lid tilted slightly */}
        <mesh position={[0.02, 0.27, 0]} rotation={[0, 0, -0.22]} castShadow material={mats.shingle}>
          <boxGeometry args={[0.42, 0.06, 0.84]} />
        </mesh>
      </group>

      {/* Front coop doorway recess & heavy timber frame */}
      <mesh position={[0, 1.04, 0.565]} material={mats.coopShadow}>
        <boxGeometry args={[0.44, 0.54, 0.03]} />
      </mesh>
      <mesh position={[-0.25, 1.04, 0.575]} castShadow material={mats.woodDark}>
        <boxGeometry args={[0.07, 0.58, 0.05]} />
      </mesh>
      <mesh position={[0.25, 1.04, 0.575]} castShadow material={mats.woodDark}>
        <boxGeometry args={[0.07, 0.58, 0.05]} />
      </mesh>
      <mesh position={[0, 1.34, 0.575]} castShadow material={mats.woodDark}>
        <boxGeometry args={[0.57, 0.07, 0.05]} />
      </mesh>

      {/* Hanging warm lantern beside the coop doorway */}
      <group position={[0.42, 1.34, 0.63]}>
        <mesh position={[0, 0.02, -0.04]} castShadow material={mats.woodDark}>
          <boxGeometry args={[0.04, 0.04, 0.14]} />
        </mesh>
        <mesh position={[0, -0.05, 0.01]} castShadow>
          <cylinderGeometry args={[0.045, 0.058, 0.035, 6]} />
          <meshStandardMaterial color="#3A3836" roughness={0.65} metalness={0.4} />
        </mesh>
        <mesh position={[0, -0.11, 0.01]}>
          <cylinderGeometry args={[0.042, 0.036, 0.10, 6]} />
          <meshStandardMaterial
            color="#FFF2BD"
            emissive="#FFB347"
            emissiveIntensity={1.65}
            roughness={0.25}
          />
        </mesh>
        <mesh position={[0, -0.17, 0.01]} castShadow>
          <cylinderGeometry args={[0.048, 0.04, 0.024, 6]} />
          <meshStandardMaterial color="#3A3836" roughness={0.65} metalness={0.4} />
        </mesh>
      </group>

      {/* Hinged coop door swung open to the left */}
      <group position={[-0.24, 1.04, 0.59]} rotation={[0, -1.15, 0]}>
        <mesh position={[0.21, 0, 0]} castShadow material={mats.woodLight}>
          <boxGeometry args={[0.42, 0.52, 0.035]} />
        </mesh>
        <mesh position={[0.21, 0.14, 0.02]} material={mats.woodDark}>
          <boxGeometry args={[0.36, 0.045, 0.015]} />
        </mesh>
        <mesh position={[0.21, -0.14, 0.02]} material={mats.woodDark}>
          <boxGeometry args={[0.36, 0.045, 0.015]} />
        </mesh>
        {/* Iron strap hinges */}
        <mesh position={[0.06, 0.14, 0.022]}>
          <boxGeometry args={[0.1, 0.025, 0.015]} />
          <meshStandardMaterial color={PALETTE.metalDark} metalness={0.65} roughness={0.38} />
        </mesh>
        <mesh position={[0.06, -0.14, 0.022]}>
          <boxGeometry args={[0.1, 0.025, 0.015]} />
          <meshStandardMaterial color={PALETTE.metalDark} metalness={0.65} roughness={0.38} />
        </mesh>
      </group>

      {/* Slatted wooden ramp from coop doorway down to y = 0 */}
      <group position={[0, 0.34, 1.04]} rotation={[0.58, 0, 0]}>
        <mesh castShadow receiveShadow material={mats.woodLight}>
          <boxGeometry args={[0.44, 0.05, 1.22]} />
        </mesh>
        {slats.map((offset, i) => (
          <mesh key={i} position={[0, 0.035, -0.6 + offset]} castShadow material={mats.woodDark}>
            <boxGeometry args={[0.4, 0.03, 0.045]} />
          </mesh>
        ))}
      </group>

      {/* Gable end triangles & front ventilation louver */}
      <mesh position={[0, 1.76, 0]} rotation={[0, Math.PI / 4, 0]} castShadow material={mats.woodWall}>
        <cylinderGeometry args={[0.01, 0.86, 0.4, 4]} />
      </mesh>
      <mesh position={[0, 1.66, 0.47]} castShadow material={mats.woodDark}>
        <boxGeometry args={[0.24, 0.14, 0.05]} />
      </mesh>

      {/* Pitched wood-shingle roof */}
      <mesh position={[-0.44, 1.85, 0]} rotation={[0, 0, 0.58]} castShadow receiveShadow material={mats.shingle}>
        <boxGeometry args={[0.98, 0.085, 1.4]} />
      </mesh>
      <mesh position={[0.44, 1.85, 0]} rotation={[0, 0, -0.58]} castShadow receiveShadow material={mats.shingle}>
        <boxGeometry args={[0.98, 0.085, 1.4]} />
      </mesh>
      {/* Roof ridge cap */}
      <mesh position={[0, 2.13, 0]} castShadow material={mats.woodDark}>
        <boxGeometry args={[0.13, 0.095, 1.46]} />
      </mesh>
    </group>
  )
}

function HayBale({ position, rotation = [0, 0, 0], scale = 1, mats }) {
  return (
    <group position={position} rotation={rotation} scale={scale}>
      <mesh position={[0, 0.22, 0]} castShadow receiveShadow material={mats.hay}>
        <boxGeometry args={[0.74, 0.44, 0.52]} />
      </mesh>
      {/* Protruding loose straw corner tufts */}
      <mesh position={[0.36, 0.14, 0.16]} rotation={[0.1, 0.3, -0.2]} material={mats.hayBedding}>
        <boxGeometry args={[0.14, 0.06, 0.12]} />
      </mesh>
      <mesh position={[-0.36, 0.28, -0.12]} rotation={[-0.1, -0.2, 0.25]} material={mats.hayBedding}>
        <boxGeometry args={[0.12, 0.05, 0.1]} />
      </mesh>
      {/* Hemp twine bands */}
      {[-0.2, 0.2].map((bx, i) => (
        <mesh key={i} position={[bx, 0.22, 0]} castShadow material={mats.twine}>
          <boxGeometry args={[0.025, 0.45, 0.535]} />
        </mesh>
      ))}
    </group>
  )
}

function LooseStrawPatch({ position, rotationY = 0, radius = 0.5, mats }) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.018, 0]} receiveShadow material={mats.hayBedding}>
        <cylinderGeometry args={[radius, radius * 1.08, 0.02, 10]} />
      </mesh>
      <mesh position={[radius * 0.35, 0.026, 0.1]} rotation={[0, 0.4, 0]} receiveShadow material={mats.hay}>
        <boxGeometry args={[radius * 0.7, 0.02, radius * 0.25]} />
      </mesh>
      <mesh position={[-radius * 0.25, 0.026, -0.15]} rotation={[0, -0.6, 0]} receiveShadow material={mats.hay}>
        <boxGeometry args={[radius * 0.65, 0.02, radius * 0.22]} />
      </mesh>
    </group>
  )
}

const YARD_HALF_W = 3.6
const YARD_HALF_D = 3.2
const GATE_HALF_W = 0.84

const STRAW_NEST_SPOTS = [
  [1.05, 0, -0.15],
  [-2.35, 0, -1.55],
  [2.35, 0, 1.35],
  [-0.35, 0, -2.05],
]

const EGG_BUCKET_POS = [0.82, 0, 2.55]
const FEED_SCATTER_POS = [-0.65, 0.55]
const GRAIN_PARTICLE_COUNT = 22

const BUCKET_EGG_OFFSETS = [
  [-0.045, 0.19, -0.025, 0.25, 0.15],
  [0.045, 0.19, 0.02, -0.2, 0.3],
  [0.0, 0.2, 0.05, 0.18, -0.25],
  [-0.03, 0.21, 0.045, -0.3, 0.1],
  [0.05, 0.21, -0.04, 0.15, -0.2],
  [-0.04, 0.23, -0.01, 0.35, 0.25],
  [0.02, 0.235, 0.015, -0.15, -0.18],
  [0.0, 0.25, -0.02, 0.2, 0.32],
]

const FEED_JITTER_OFFSETS = [
  [-0.28, -0.18],
  [0.28, -0.16],
  [-0.2, 0.24],
  [0.24, 0.22],
  [0.02, -0.3],
  [-0.36, 0.05],
  [0.36, 0.04],
]

const INITIAL_CHICKENS = [
  {
    id: 0,
    variant: 'white',
    behavior: 'nesting',
    hasEgg: true,
    home: [1.05, 0, -0.15],
    roamRadius: 0.52,
    phaseOffset: 0.3,
    nestIndex: 0,
    perched: false,
  },
  {
    id: 1,
    variant: 'brown',
    behavior: 'walking',
    hasEgg: false,
    home: [-0.15, 0, 0.1],
    roamRadius: 0.68,
    phaseOffset: 1.2,
    nestIndex: null,
    perched: false,
  },
  {
    id: 2,
    variant: 'russet',
    behavior: 'nesting',
    hasEgg: true,
    home: [-2.35, 0, -1.55],
    roamRadius: 0.52,
    phaseOffset: 2.4,
    nestIndex: 1,
    perched: false,
  },
  {
    id: 3,
    variant: 'golden',
    behavior: 'pecking',
    hasEgg: false,
    home: [1.95, 0, 1.85],
    roamRadius: 0.56,
    phaseOffset: 3.7,
    nestIndex: null,
    perched: false,
  },
  {
    id: 4,
    variant: 'white',
    behavior: 'idle',
    hasEgg: false,
    home: [2.55, 0.44, 0.65],
    roamRadius: 0.12,
    phaseOffset: 4.8,
    nestIndex: null,
    perched: true,
  },
  {
    id: 5,
    variant: 'golden',
    behavior: 'walking',
    hasEgg: false,
    home: [-1.15, 0, 1.55],
    roamRadius: 0.62,
    phaseOffset: 5.5,
    nestIndex: null,
    perched: false,
  },
  {
    id: 6,
    variant: 'russet',
    behavior: 'pecking',
    hasEgg: false,
    home: [0.35, 0, -0.95],
    roamRadius: 0.54,
    phaseOffset: 6.2,
    nestIndex: null,
    perched: false,
  },
]

function setPointerCursor(active) {
  if (typeof document !== 'undefined') {
    document.body.style.cursor = active ? 'pointer' : 'auto'
  }
}

function FeedTrough({ position = [-1.4, 0, -0.35], rotation = [0, 0.28, 0], mats, onFeedClick }) {
  return (
    <group
      position={position}
      rotation={rotation}
      onClick={(e) => {
        e.stopPropagation()
        onFeedClick?.()
      }}
      onPointerOver={(e) => {
        e.stopPropagation()
        setPointerCursor(true)
      }}
      onPointerOut={() => setPointerCursor(false)}
    >
      {/* End legs */}
      <mesh position={[-0.48, 0.14, 0]} castShadow receiveShadow material={mats.woodDark}>
        <boxGeometry args={[0.07, 0.28, 0.34]} />
      </mesh>
      <mesh position={[0.48, 0.14, 0]} castShadow receiveShadow material={mats.woodDark}>
        <boxGeometry args={[0.07, 0.28, 0.34]} />
      </mesh>
      {/* Trough bottom & sloped plank sides */}
      <mesh position={[0, 0.11, 0]} castShadow receiveShadow material={mats.woodMid}>
        <boxGeometry args={[0.98, 0.05, 0.24]} />
      </mesh>
      <mesh position={[0, 0.18, 0.12]} rotation={[0.35, 0, 0]} castShadow material={mats.woodLight}>
        <boxGeometry args={[0.98, 0.16, 0.04]} />
      </mesh>
      <mesh position={[0, 0.18, -0.12]} rotation={[-0.35, 0, 0]} castShadow material={mats.woodLight}>
        <boxGeometry args={[0.98, 0.16, 0.04]} />
      </mesh>
      {/* Heaped golden grain mound */}
      <mesh position={[0, 0.19, 0]} scale={[1, 0.55, 0.42]} receiveShadow material={mats.grain}>
        <cylinderGeometry args={[0.2, 0.22, 0.88, 8]} />
      </mesh>
      <mesh position={[0, 0.18, 0]} receiveShadow material={mats.grain}>
        <boxGeometry args={[0.88, 0.07, 0.18]} />
      </mesh>
    </group>
  )
}

function GrainSack({ position = [-1.95, 0, -0.15], rotation = [0, 0.4, 0], mats, onFeedClick }) {
  return (
    <group
      position={position}
      rotation={rotation}
      onClick={(e) => {
        e.stopPropagation()
        onFeedClick?.()
      }}
      onPointerOver={(e) => {
        e.stopPropagation()
        setPointerCursor(true)
      }}
      onPointerOut={() => setPointerCursor(false)}
    >
      {/* Plump burlap sack body */}
      <mesh position={[0, 0.18, 0]} scale={[1.05, 1.15, 0.92]} castShadow receiveShadow material={mats.hayBedding}>
        <sphereGeometry args={[0.17, 12, 10]} />
      </mesh>
      {/* Tied neck & rolled burlap cuff */}
      <mesh position={[0, 0.34, 0]} castShadow material={mats.twine}>
        <cylinderGeometry args={[0.072, 0.085, 0.045, 10]} />
      </mesh>
      <mesh position={[0, 0.39, 0]} castShadow material={mats.hayBedding}>
        <cylinderGeometry args={[0.105, 0.072, 0.075, 10]} />
      </mesh>
      {/* Golden grain peeking out of the open sack */}
      <mesh position={[0, 0.415, 0]} scale={[1, 0.65, 1]} material={mats.grain}>
        <sphereGeometry args={[0.082, 10, 8]} />
      </mesh>
    </group>
  )
}

function EggBucket({ position = EGG_BUCKET_POS, eggCount = 1, bucketRef, mats, onBucketClick }) {
  const visibleEggs = Math.min(eggCount, BUCKET_EGG_OFFSETS.length)
  return (
    <group
      ref={bucketRef}
      position={position}
      onClick={(e) => {
        e.stopPropagation()
        onBucketClick?.()
      }}
      onPointerOver={(e) => {
        e.stopPropagation()
        setPointerCursor(true)
      }}
      onPointerOut={() => setPointerCursor(false)}
    >
      {/* Wooden tapered bucket body */}
      <mesh position={[0, 0.14, 0]} castShadow receiveShadow material={mats.woodMid}>
        <cylinderGeometry args={[0.165, 0.13, 0.28, 12]} />
      </mesh>
      {/* Iron/dark wood hoop bands */}
      <mesh position={[0, 0.075, 0]} castShadow>
        <cylinderGeometry args={[0.142, 0.138, 0.028, 12]} />
        <meshStandardMaterial color={PALETTE.metalDark} metalness={0.6} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.215, 0]} castShadow>
        <cylinderGeometry args={[0.162, 0.158, 0.028, 12]} />
        <meshStandardMaterial color={PALETTE.metalDark} metalness={0.6} roughness={0.4} />
      </mesh>
      {/* Soft straw lining inside bucket */}
      <mesh position={[0, 0.175, 0]} receiveShadow material={mats.hay}>
        <cylinderGeometry args={[0.138, 0.125, 0.04, 12]} />
      </mesh>
      {/* Arched wire carrying handle */}
      <mesh position={[0, 0.27, 0]} rotation={[0, 0.35, 0]} castShadow>
        <torusGeometry args={[0.15, 0.01, 6, 14, Math.PI]} />
        <meshStandardMaterial color={PALETTE.metalDark} metalness={0.65} roughness={0.35} />
      </mesh>
      {/* Visible collected eggs nestled inside */}
      {BUCKET_EGG_OFFSETS.slice(0, visibleEggs).map(([ex, ey, ez, rx, rz], idx) => (
        <mesh
          key={idx}
          position={[ex, ey, ez]}
          rotation={[rx, 0, rz]}
          scale={[0.82, 1.12, 0.82]}
          castShadow
          material={mats.egg}
        >
          <sphereGeometry args={[0.04, 10, 8]} />
        </mesh>
      ))}
    </group>
  )
}

function PoultryWaterer({ position = [-1.55, 0, 0.72], mats }) {
  return (
    <group position={position}>
      {/* Galvanized base drinking pan */}
      <mesh position={[0, 0.04, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.24, 0.255, 0.08, 16]} />
        <meshStandardMaterial color={PALETTE.metal} metalness={0.58} roughness={0.36} />
      </mesh>
      {/* Fresh water ring */}
      <mesh position={[0, 0.076, 0]}>
        <cylinderGeometry args={[0.215, 0.215, 0.02, 16]} />
        <meshStandardMaterial color={PALETTE.water} roughness={0.2} metalness={0.12} />
      </mesh>
      {/* Cream/galvanized gravity tank cylinder */}
      <mesh position={[0, 0.25, 0]} castShadow receiveShadow material={mats.ceramic}>
        <cylinderGeometry args={[0.145, 0.145, 0.36, 14]} />
      </mesh>
      {/* Red enameled base band & conical lid */}
      <mesh position={[0, 0.11, 0]} castShadow material={mats.redEnamel}>
        <cylinderGeometry args={[0.15, 0.15, 0.05, 14]} />
      </mesh>
      <mesh position={[0, 0.47, 0]} castShadow material={mats.redEnamel}>
        <coneGeometry args={[0.165, 0.13, 14]} />
      </mesh>
      {/* Galvanized wire carrying loop */}
      <mesh position={[0, 0.55, 0]} castShadow>
        <torusGeometry args={[0.045, 0.008, 5, 10, Math.PI]} />
        <meshStandardMaterial color={PALETTE.metalDark} metalness={0.65} roughness={0.35} />
      </mesh>
    </group>
  )
}

export function ChickenFarmZone({
  phaseOffset = 0,
  includeChickens = true,
  onCollectEgg,
  onFeed,
  ...props
}) {
  const { nearbyZone } = useWorld()
  const { camera, gl } = useThree()
  const zoneGroupRef = useRef()
  const gateLeafRef = useRef()
  const eggBucketRef = useRef()
  const flyingEggRef = useRef()
  const feedScoopRef = useRef()
  const dragBucketRef = useRef()
  const grainMeshRefs = useRef([])
  const mats = useChickenFarmMaterials()

  const [chickens, setChickens] = useState(INITIAL_CHICKENS)
  const [collectedEggs, setCollectedEggs] = useState(1)
  const [feedScatter, setFeedScatter] = useState(null)
  const [toolsOpen, setToolsOpen] = useState(false)
  const [activeTool, setActiveTool] = useState(null)

  const feedTimeoutRef = useRef(null)
  const hopResetTimeoutsRef = useRef({})
  const grainCursorRef = useRef(0)
  const lastDragScatterRef = useRef(0)
  const lastFeedTargetRef = useRef({ x: 0, z: 0, set: false })
  const dragStartScreenRef = useRef({ x: 0, y: 0, moved: false })
  const dragPosRef = useRef({ active: false, x: 0, z: 0, scoopAnim: 0 })
  const chickensRef = useRef(chickens)
  chickensRef.current = chickens

  const dragMath = useMemo(
    () => ({
      raycaster: new THREE.Raycaster(),
      ndc: new THREE.Vector2(),
      plane: new THREE.Plane(new THREE.Vector3(0, 1, 0), 0),
      worldHit: new THREE.Vector3(),
      localHit: new THREE.Vector3(),
      worldOrigin: new THREE.Vector3(),
      invMatrix: new THREE.Matrix4(),
    }),
    []
  )

  const eggLiftAnimRef = useRef({
    active: false,
    progress: 0,
    duration: 0.95,
    startX: 0,
    startY: 0.08,
    startZ: 0,
    endX: EGG_BUCKET_POS[0],
    endY: EGG_BUCKET_POS[1] + 0.24,
    endZ: EGG_BUCKET_POS[2],
  })

  const grainPoolRef = useRef(
    Array.from({ length: GRAIN_PARTICLE_COUNT }, () => ({
      active: false,
      age: 0,
      maxAge: 4.0,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
    }))
  )

  const fenceSegments = useMemo(() => {
    const xMin = -YARD_HALF_W
    const xMax = YARD_HALF_W
    const zMin = -YARD_HALF_D
    const zMax = YARD_HALF_D
    const posts = [
      [xMin, 0, zMin],
      [-1.8, 0, zMin],
      [0, 0, zMin],
      [1.8, 0, zMin],
      [xMax, 0, zMin],
      [xMin, 0, -1.6],
      [xMin, 0, 0],
      [xMin, 0, 1.6],
      [xMin, 0, zMax],
      [xMax, 0, -1.6],
      [xMax, 0, 0],
      [xMax, 0, 1.6],
      [xMax, 0, zMax],
      [-2.22, 0, zMax],
      [-GATE_HALF_W, 0, zMax],
      [GATE_HALF_W, 0, zMax],
      [2.22, 0, zMax],
    ]
    const rails = [
      [[xMin, 0, zMin], [xMax, 0, zMin]],
      [[xMin, 0, zMin], [xMin, 0, zMax]],
      [[xMax, 0, zMin], [xMax, 0, zMax]],
      [[xMin, 0, zMax], [-GATE_HALF_W, 0, zMax]],
      [[GATE_HALF_W, 0, zMax], [xMax, 0, zMax]],
    ]
    return { posts, rails }
  }, [])

  const handleCollectEgg = useCallback(
    (chickenId) => {
      const target = chickensRef.current.find(
        (c) => c.id === chickenId && c.behavior === 'nesting' && c.hasEgg
      )
      if (!target) return false

      // Start smooth bucket-scoop / gentle lift animation in useFrame
      const anim = eggLiftAnimRef.current
      anim.active = true
      anim.progress = 0
      anim.startX = target.home[0]
      anim.startY = target.home[1] + 0.08
      anim.startZ = target.home[2]
      anim.endX = EGG_BUCKET_POS[0]
      anim.endY = EGG_BUCKET_POS[1] + 0.24
      anim.endZ = EGG_BUCKET_POS[2]
      if (flyingEggRef.current) {
        flyingEggRef.current.visible = true
        flyingEggRef.current.position.set(anim.startX, anim.startY, anim.startZ)
      }

      // Chicken stands back up happily
      setChickens((prev) =>
        prev.map((c) =>
          c.id === chickenId
            ? { ...c, hasEgg: false, behavior: 'hopping', nestIndex: null }
            : c
        )
      )
      setCollectedEggs((prev) => prev + 1)
      onCollectEgg?.(chickenId)
      playEggCollect()
      window.dispatchEvent(new CustomEvent('egg-collected', { detail: { chickenId } }))

      if (hopResetTimeoutsRef.current[chickenId]) {
        clearTimeout(hopResetTimeoutsRef.current[chickenId])
      }
      hopResetTimeoutsRef.current[chickenId] = setTimeout(() => {
        setChickens((prev) =>
          prev.map((c) =>
            c.id === chickenId && c.behavior === 'hopping'
              ? { ...c, behavior: chickenId % 2 === 0 ? 'pecking' : 'walking' }
              : c
          )
        )
      }, 2400)

      return true
    },
    [onCollectEgg]
  )

  const handleBucketClick = useCallback(() => {
    const ready = chickensRef.current.find((c) => c.behavior === 'nesting' && c.hasEgg)
    if (ready) {
      handleCollectEgg(ready.id)
    }
  }, [handleCollectEgg])

  const spawnGrainBurst = useCallback((targetX, targetZ, count = GRAIN_PARTICLE_COUNT, fromScoop = false) => {
    const pool = grainPoolRef.current
    for (let i = 0; i < count; i++) {
      const idx = grainCursorRef.current % pool.length
      grainCursorRef.current += 1
      const p = pool[idx]
      const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.65
      const dist = 0.06 + Math.random() * 0.45
      const endX = targetX + Math.cos(angle) * dist
      const endZ = targetZ + Math.sin(angle) * dist
      const flightTime = fromScoop ? 0.28 + Math.random() * 0.12 : 0.45 + Math.random() * 0.15
      p.active = true
      p.age = 0
      p.maxAge = 4.0
      p.x = fromScoop ? targetX + (Math.random() - 0.5) * 0.1 : -1.9 + (Math.random() - 0.5) * 0.25
      p.y = fromScoop ? 0.48 : 0.26
      p.z = fromScoop ? targetZ + (Math.random() - 0.5) * 0.1 : -0.5 + (Math.random() - 0.5) * 0.18
      p.vx = (endX - p.x) / flightTime
      p.vz = (endZ - p.z) / flightTime
      p.vy = fromScoop ? 0.4 + Math.random() * 0.35 : 1.65 + Math.random() * 0.6
    }
  }, [])

  const triggerFeedAt = useCallback(
    (x, z, burstCount = GRAIN_PARTICLE_COUNT, fromScoop = false) => {
      spawnGrainBurst(x, z, burstCount, fromScoop)

      const last = lastFeedTargetRef.current
      if (!last.set || Math.hypot(x - last.x, z - last.z) > 0.35) {
        last.x = x
        last.z = z
        last.set = true
        playFeedScatter()
        setFeedScatter({ x, z })
        onFeed?.()
      }

      if (feedTimeoutRef.current) clearTimeout(feedTimeoutRef.current)
      feedTimeoutRef.current = setTimeout(() => {
        lastFeedTargetRef.current.set = false
        setFeedScatter(null)
      }, 4000)
    },
    [onFeed, spawnGrainBurst]
  )

  const handleScatterFeed = useCallback(() => {
    lastFeedTargetRef.current.set = false
    triggerFeedAt(FEED_SCATTER_POS[0], FEED_SCATTER_POS[1], GRAIN_PARTICLE_COUNT, false)
  }, [triggerFeedAt])

  const projectPointerToLocal = useCallback(
    (clientX, clientY) => {
      const group = zoneGroupRef.current
      if (!group) return null
      const rect = gl.domElement.getBoundingClientRect()
      if (rect.width === 0 || rect.height === 0) return null

      dragMath.ndc.set(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1
      )
      group.updateMatrixWorld()
      dragMath.worldOrigin.setFromMatrixPosition(group.matrixWorld)
      dragMath.plane.constant = -dragMath.worldOrigin.y
      dragMath.raycaster.setFromCamera(dragMath.ndc, camera)

      if (!dragMath.raycaster.ray.intersectPlane(dragMath.plane, dragMath.worldHit)) {
        return null
      }

      dragMath.invMatrix.copy(group.matrixWorld).invert()
      dragMath.localHit.copy(dragMath.worldHit).applyMatrix4(dragMath.invMatrix)

      return {
        x: Math.max(-(YARD_HALF_W - 0.25), Math.min(YARD_HALF_W - 0.25, dragMath.localHit.x)),
        z: Math.max(-(YARD_HALF_D - 0.25), Math.min(YARD_HALF_D - 0.25, dragMath.localHit.z)),
      }
    },
    [camera, dragMath, gl]
  )

  const startToolDrag = useCallback(
    (tool, e) => {
      e.stopPropagation()
      e.preventDefault?.()
      e.currentTarget?.releasePointerCapture?.(e.pointerId)
      const cx = e.clientX ?? e.touches?.[0]?.clientX ?? 0
      const cy = e.clientY ?? e.touches?.[0]?.clientY ?? 0
      dragStartScreenRef.current = { x: cx, y: cy, moved: false }
      const hit = projectPointerToLocal(cx, cy)
      dragPosRef.current = {
        active: true,
        x: hit ? hit.x : 0,
        z: hit ? hit.z : 0.6,
        scoopAnim: 0,
      }
      setActiveTool(tool)
      setToolsOpen(true)
      setPointerCursor(true)
    },
    [projectPointerToLocal]
  )

  useEffect(() => {
    if (!activeTool) return undefined

    const handleToolMove = (clientX, clientY) => {
      const dx = clientX - dragStartScreenRef.current.x
      const dy = clientY - dragStartScreenRef.current.y
      if (Math.hypot(dx, dy) > 8) {
        dragStartScreenRef.current.moved = true
      }

      const hit = projectPointerToLocal(clientX, clientY)
      if (!hit) return

      dragPosRef.current.active = true
      dragPosRef.current.x = hit.x
      dragPosRef.current.z = hit.z

      if (activeTool === 'feed') {
        const now = performance.now()
        if (now - lastDragScatterRef.current > 110) {
          lastDragScatterRef.current = now
          triggerFeedAt(hit.x, hit.z, 4, true)
        }
      } else if (activeTool === 'bucket') {
        const sitting = chickensRef.current.find(
          (c) =>
            c.behavior === 'nesting' &&
            c.hasEgg &&
            Math.hypot(hit.x - c.home[0], hit.z - c.home[2]) < 0.95
        )
        if (sitting && handleCollectEgg(sitting.id)) {
          dragPosRef.current.scoopAnim = 1.0
        }
      }
    }

    const onPointerMove = (e) => {
      handleToolMove(e.clientX, e.clientY)
    }

    const onTouchMove = (e) => {
      if (e.touches && e.touches.length > 0) {
        e.preventDefault()
        handleToolMove(e.touches[0].clientX, e.touches[0].clientY)
      }
    }

    const onPointerUp = () => {
      if (!dragStartScreenRef.current.moved) {
        if (activeTool === 'feed') {
          handleScatterFeed()
        } else if (activeTool === 'bucket') {
          handleBucketClick()
        }
      }
      dragPosRef.current.active = false
      setActiveTool(null)
      setPointerCursor(false)
    }

    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('touchmove', onTouchMove, { passive: false })
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('touchend', onPointerUp)
    window.addEventListener('pointercancel', onPointerUp)
    return () => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('touchmove', onTouchMove)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('touchend', onPointerUp)
      window.removeEventListener('pointercancel', onPointerUp)
    }
  }, [
    activeTool,
    handleBucketClick,
    handleCollectEgg,
    handleScatterFeed,
    projectPointerToLocal,
    triggerFeedAt,
  ])

  // Close manual click-open when player walks into another zone or presses Escape
  useEffect(() => {
    if (nearbyZone && nearbyZone !== 'chickenfarm') {
      setToolsOpen(false)
    }
  }, [nearbyZone])

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setToolsOpen(false)
        dragPosRef.current.active = false
        setActiveTool(null)
        setPointerCursor(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  // Listen for [E] 'chicken-interact' custom events
  useEffect(() => {
    const onChickenInteract = () => {
      const ready = chickensRef.current.find((c) => c.behavior === 'nesting' && c.hasEgg)
      if (ready) {
        handleCollectEgg(ready.id)
      } else {
        handleScatterFeed()
      }
    }
    window.addEventListener('chicken-interact', onChickenInteract)
    return () => {
      window.removeEventListener('chicken-interact', onChickenInteract)
    }
  }, [handleCollectEgg, handleScatterFeed])

  // Periodic discrete state transitions: roaming/pecking <-> sitting/nesting on straw nests
  useEffect(() => {
    if (!includeChickens) return undefined
    const interval = setInterval(() => {
      setChickens((prev) => {
        const occupiedNests = new Set(
          prev.filter((c) => c.behavior === 'nesting' && c.nestIndex !== null).map((c) => c.nestIndex)
        )
        const nestingCount = prev.filter((c) => c.behavior === 'nesting' && c.hasEgg).length
        const candidates = prev.filter((c) => !c.perched && c.behavior !== 'hopping')
        if (candidates.length === 0) return prev

        const pick = candidates[Math.floor(Math.random() * candidates.length)]

        // If fewer than 2 hens are nesting with eggs and pick is roaming, settle onto a free straw nest
        if (pick.behavior !== 'nesting' && nestingCount < 2) {
          const freeNestIdx = STRAW_NEST_SPOTS.findIndex((_, idx) => !occupiedNests.has(idx))
          if (freeNestIdx !== -1) {
            const nestSpot = STRAW_NEST_SPOTS[freeNestIdx]
            return prev.map((c) =>
              c.id === pick.id
                ? {
                    ...c,
                    behavior: 'nesting',
                    hasEgg: true,
                    nestIndex: freeNestIdx,
                    home: nestSpot,
                  }
                : c
            )
          }
        }

        // Otherwise cycle roaming behaviors gently
        if (pick.behavior !== 'nesting') {
          const nextBehaviors = ['pecking', 'walking', 'hopping']
          const next = nextBehaviors[(nextBehaviors.indexOf(pick.behavior) + 1) % nextBehaviors.length]
          return prev.map((c) => (c.id === pick.id ? { ...c, behavior: next } : c))
        }

        return prev
      })
    }, 6500)

    return () => clearInterval(interval)
  }, [includeChickens])

  // Cleanup timers & pointer cursor on unmount
  useEffect(() => {
    return () => {
      if (feedTimeoutRef.current) clearTimeout(feedTimeoutRef.current)
      Object.values(hopResetTimeoutsRef.current).forEach((id) => clearTimeout(id))
      setPointerCursor(false)
    }
  }, [])

  useFrame(({ clock }, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05)
    const t = clock.getElapsedTime() + phaseOffset

    if (gateLeafRef.current) {
      gateLeafRef.current.rotation.y = 0.95 + Math.sin(t * 0.9) * 0.03
    }

    // 1. Bucket-scoop / gentle lift animation for collected egg
    const anim = eggLiftAnimRef.current
    if (anim.active && flyingEggRef.current) {
      anim.progress += dt / anim.duration
      const u = Math.min(1, anim.progress)
      const ease = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2
      const arcY = Math.sin(u * Math.PI) * 0.72
      const x = anim.startX + (anim.endX - anim.startX) * ease
      const y = anim.startY + (anim.endY - anim.startY) * ease + arcY
      const z = anim.startZ + (anim.endZ - anim.startZ) * ease
      flyingEggRef.current.position.set(x, y, z)
      flyingEggRef.current.rotation.set(u * 1.4, u * 4.2, u * 0.6)

      if (eggBucketRef.current) {
        const scoop = u < 0.35 ? Math.sin((u / 0.35) * Math.PI) * 0.12 : u > 0.78 ? Math.sin(((u - 0.78) / 0.22) * Math.PI) * 0.08 : 0
        eggBucketRef.current.position.y = EGG_BUCKET_POS[1] + scoop * 0.25
        eggBucketRef.current.rotation.z = scoop * 0.8
      }

      if (u >= 1) {
        anim.active = false
        flyingEggRef.current.visible = false
        if (eggBucketRef.current) {
          eggBucketRef.current.position.y = EGG_BUCKET_POS[1]
          eggBucketRef.current.rotation.z = 0
        }
      }
    }

    // 2. Scattered golden grain particles (zero allocations)
    const pool = grainPoolRef.current
    for (let i = 0; i < pool.length; i++) {
      const p = pool[i]
      const mesh = grainMeshRefs.current[i]
      if (!mesh) continue
      if (!p.active) {
        mesh.visible = false
        continue
      }

      p.age += dt
      if (p.age >= p.maxAge) {
        p.active = false
        mesh.visible = false
        continue
      }

      if (p.y > 0.032 || p.vy > 0) {
        p.x += p.vx * dt
        p.z += p.vz * dt
        p.vy -= 9.8 * dt
        p.y += p.vy * dt
        if (p.y <= 0.032) {
          p.y = 0.032
          p.vy = 0
          p.vx = 0
          p.vz = 0
        }
      }

      const fadeOut = p.age > p.maxAge - 0.5 ? Math.max(0.01, (p.maxAge - p.age) / 0.5) : 1
      mesh.visible = true
      mesh.position.set(p.x, p.y, p.z)
      mesh.scale.setScalar(fadeOut)
    }
    // 3. Dragged 3D feed scoop & egg bucket follow pointer with smooth tilt (zero allocations)
    const drag = dragPosRef.current
    if (drag.scoopAnim > 0) {
      drag.scoopAnim = Math.max(0, drag.scoopAnim - dt * 2.8)
    }
    if (feedScoopRef.current) {
      feedScoopRef.current.visible = activeTool === 'feed' && drag.active
      if (feedScoopRef.current.visible) {
        feedScoopRef.current.position.set(drag.x, 0.56 + Math.sin(t * 9) * 0.03, drag.z)
        feedScoopRef.current.rotation.set(0.45, Math.sin(t * 5) * 0.15, -0.35 + Math.sin(t * 11) * 0.1)
      }
    }
    if (dragBucketRef.current) {
      dragBucketRef.current.visible = activeTool === 'bucket' && drag.active
      if (dragBucketRef.current.visible) {
        const scoopDip = Math.sin(drag.scoopAnim * Math.PI)
        dragBucketRef.current.position.set(drag.x, 0.42 - scoopDip * 0.18, drag.z)
        dragBucketRef.current.rotation.set(scoopDip * 0.42, 0, scoopDip * 0.35)
      }
    }
  })

  const showTools = nearbyZone === 'chickenfarm' || toolsOpen || activeTool !== null
  const readyEggsCount = chickens.filter((c) => c.behavior === 'nesting' && c.hasEgg).length
  const roamingHensCount = chickens.filter((c) => !c.perched && c.behavior !== 'nesting').length

  return (
    <group ref={zoneGroupRef} {...props}>
      {/* Painterly grass & worn dirt yard floor grounded at y = 0 */}
      <mesh
        position={[0, 0.012, 0]}
        receiveShadow
        material={mats.grass}
        onClick={(e) => {
          e.stopPropagation()
          setToolsOpen(true)
        }}
      >
        <boxGeometry args={[7.4, 0.024, 6.6]} />
      </mesh>
      <mesh
        position={[0, 0.018, 0.2]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
        material={mats.dirt}
        onClick={(e) => {
          e.stopPropagation()
          setToolsOpen(true)
        }}
      >
        <circleGeometry args={[2.55, 18]} />
      </mesh>

      {/* Loose golden straw bedding / nesting patches */}
      {STRAW_NEST_SPOTS.map((spot, idx) => (
        <LooseStrawPatch
          key={idx}
          position={spot}
          rotationY={idx === 0 ? 0.3 : idx === 1 ? -0.4 : idx === 2 ? 0.8 : -0.7}
          radius={idx === 0 ? 0.6 : idx === 1 ? 0.54 : 0.48}
          mats={mats}
        />
      ))}

      {/* Wooden yard perimeter fence */}
      {fenceSegments.posts.map((pos, idx) => (
        <FencePost
          key={idx}
          position={pos}
          height={Math.abs(pos[0]) === GATE_HALF_W && pos[2] > 2.5 ? 0.92 : 0.76}
          mats={mats}
        />
      ))}
      {fenceSegments.rails.map(([start, end], idx) => (
        <FenceRail key={idx} start={start} end={end} mats={mats} />
      ))}

      {/* Ajar Z-braced wooden gate leaf with iron hinges (front gate open) */}
      <group ref={gateLeafRef} position={[-GATE_HALF_W, 0, YARD_HALF_D]} rotation={[0, 0.95, 0]}>
        <mesh position={[0.45, 0.42, 0]} castShadow material={mats.woodLight}>
          <boxGeometry args={[0.9, 0.52, 0.05]} />
        </mesh>
        <mesh position={[0.45, 0.56, 0.03]} castShadow material={mats.woodDark}>
          <boxGeometry args={[0.85, 0.065, 0.03]} />
        </mesh>
        <mesh position={[0.45, 0.28, 0.03]} castShadow material={mats.woodDark}>
          <boxGeometry args={[0.85, 0.065, 0.03]} />
        </mesh>
        <mesh position={[0.45, 0.42, 0.03]} rotation={[0, 0, -0.35]} castShadow material={mats.woodDark}>
          <boxGeometry args={[0.82, 0.055, 0.025]} />
        </mesh>
        <mesh position={[0.08, 0.56, 0.045]}>
          <boxGeometry args={[0.14, 0.03, 0.02]} />
          <meshStandardMaterial color={PALETTE.metalDark} metalness={0.65} roughness={0.38} />
        </mesh>
        <mesh position={[0.08, 0.28, 0.045]}>
          <boxGeometry args={[0.14, 0.03, 0.02]} />
          <meshStandardMaterial color={PALETTE.metalDark} metalness={0.65} roughness={0.38} />
        </mesh>
      </group>

      {/* Raised weathered timber chicken coop & slatted ramp in top-right corner facing the camera */}
      <RaisedCoop position={[-1.85, 0, -1.75]} rotation={[0, 1.35, 0]} mats={mats} />

      {/* Golden straw bales (front-left single + front-right stacked pair) */}
      <HayBale position={[2.55, 0, 0.85]} rotation={[0, -0.35, 0]} mats={mats} />
      <HayBale position={[2.45, 0, -1.95]} rotation={[0, 0.25, 0]} mats={mats} />
      <HayBale position={[2.42, 0.44, -1.98]} rotation={[0, -0.15, 0]} scale={0.88} mats={mats} />

      {/* Interactive grain-filled wooden trough, burlap grain sack & poultry waterer */}
      <FeedTrough
        position={[-1.95, 0, -0.55]}
        rotation={[0, 0.28, 0]}
        mats={mats}
        onFeedClick={handleScatterFeed}
      />
      <GrainSack
        position={[-2.6, 0, -0.22]}
        rotation={[0, 0.4, 0]}
        mats={mats}
        onFeedClick={handleScatterFeed}
      />
      <PoultryWaterer position={[-1.65, 0, 2.05]} mats={mats} />

      {/* Interactive wooden Egg Bucket near the coop gate */}
      <EggBucket
        position={EGG_BUCKET_POS}
        eggCount={collectedEggs}
        bucketRef={eggBucketRef}
        mats={mats}
        onBucketClick={handleBucketClick}
      />

      {/* Matching Hay-Day-style translucent blurred arc pop-up (Feed & Egg Bucket icons + counts) */}
      {showTools && (
        <Html position={[0.15, 2.35, 1.55]} center distanceFactor={10} zIndexRange={[25, 0]}>
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'relative',
              width: '168px',
              height: '92px',
              borderRadius: '84px 84px 28px 28px',
              background: 'rgba(255, 250, 236, 0.56)',
              backdropFilter: 'blur(12px)',
              WebkitBackdropFilter: 'blur(12px)',
              border: '1.5px solid rgba(217, 155, 56, 0.78)',
              boxShadow: '0 10px 28px rgba(42, 26, 8, 0.24), inset 0 1px 0 rgba(255, 255, 255, 0.7)',
              pointerEvents: 'none',
              userSelect: 'none',
            }}
          >
            {/* Feed Grain medallion */}
            <button
              type="button"
              title="Drag over chickens to scatter golden feed"
              onPointerDown={(e) => startToolDrag('feed', e)}
              style={{
                position: 'absolute',
                left: '18px',
                top: '16px',
                width: '58px',
                height: '58px',
                borderRadius: '999px',
                background:
                  activeTool === 'feed'
                    ? 'linear-gradient(180deg, #FFE69A 0%, #F5BC4E 100%)'
                    : 'linear-gradient(180deg, rgba(255, 253, 247, 0.94) 0%, rgba(246, 226, 179, 0.92) 100%)',
                border: activeTool === 'feed' ? '2px solid #B77716' : '2px solid #D99B38',
                boxShadow: '0 4px 12px rgba(62, 38, 12, 0.22)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                transform: activeTool === 'feed' ? 'rotate(-6deg) scale(1.08)' : 'rotate(-6deg)',
                cursor: 'grab',
                pointerEvents: 'auto',
                touchAction: 'none',
                padding: 0,
              }}
            >
              <svg width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden="true">
                <path d="M8.5 9.5H19.5L21.5 22C21.7 23.2 20.8 24.2 19.6 24.2H8.4C7.2 24.2 6.3 23.2 6.5 22L8.5 9.5Z" fill="#DDA954" stroke="#7E521C" strokeWidth="1.5" strokeLinejoin="round" />
                <path d="M10.5 9.5C10.5 6.8 12 4.8 14 4.8C16 4.8 17.5 6.8 17.5 9.5" stroke="#7E521C" strokeWidth="1.5" strokeLinecap="round" />
                <path d="M9.5 11.5H18.5" stroke="#9B6A28" strokeWidth="1.4" strokeLinecap="round" />
                <circle cx="11.5" cy="16" r="1.4" fill="#FFE07D" stroke="#9B6A28" strokeWidth="0.7" />
                <circle cx="16.2" cy="15" r="1.4" fill="#FFE07D" stroke="#9B6A28" strokeWidth="0.7" />
                <circle cx="14" cy="19.2" r="1.4" fill="#FFE07D" stroke="#9B6A28" strokeWidth="0.7" />
              </svg>
              <span
                style={{
                  position: 'absolute',
                  top: '-5px',
                  right: '-6px',
                  minWidth: '22px',
                  height: '19px',
                  padding: '0 5px',
                  borderRadius: '999px',
                  background: '#FFF8E6',
                  border: '1.5px solid #D99B38',
                  color: '#5C3A18',
                  fontSize: '11px',
                  fontWeight: 800,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: '0 2px 6px rgba(45, 28, 8, 0.2)',
                }}
              >
                {roamingHensCount}
              </span>
            </button>

            {/* Egg Bucket medallion (badge = available eggs ready to collect) */}
            <button
              type="button"
              title="Drag over sitting hens to collect eggs"
              onPointerDown={(e) => startToolDrag('bucket', e)}
              style={{
                position: 'absolute',
                left: '90px',
                top: '16px',
                width: '58px',
                height: '58px',
                borderRadius: '999px',
                background:
                  activeTool === 'bucket'
                    ? 'linear-gradient(180deg, #FFE69A 0%, #F5BC4E 100%)'
                    : 'linear-gradient(180deg, rgba(255, 253, 247, 0.94) 0%, rgba(246, 226, 179, 0.92) 100%)',
                border: activeTool === 'bucket' ? '2px solid #B77716' : '2px solid #D99B38',
                boxShadow: '0 4px 12px rgba(62, 38, 12, 0.22)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                transform: activeTool === 'bucket' ? 'rotate(6deg) scale(1.08)' : 'rotate(6deg)',
                cursor: 'grab',
                pointerEvents: 'auto',
                touchAction: 'none',
                padding: 0,
              }}
            >
              <svg width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden="true">
                <path d="M8.5 11.5C8.5 7.5 11 5.2 14 5.2C17 5.2 19.5 7.5 19.5 11.5" stroke="#6E7A82" strokeWidth="1.8" strokeLinecap="round" />
                <ellipse cx="11.5" cy="11.2" rx="2.3" ry="3" fill="#FFF9EA" stroke="#CBB58F" strokeWidth="1.1" />
                <ellipse cx="16.2" cy="11" rx="2.3" ry="3" fill="#FAF0D7" stroke="#CBB58F" strokeWidth="1.1" />
                <path d="M7.5 12H20.5L18.8 23.5H9.2L7.5 12Z" fill="#B57B45" stroke="#69401E" strokeWidth="1.5" strokeLinejoin="round" />
                <path d="M8.4 16H19.6" stroke="#8C592D" strokeWidth="1.3" />
              </svg>
              <span
                style={{
                  position: 'absolute',
                  top: '-5px',
                  right: '-6px',
                  minWidth: '22px',
                  height: '19px',
                  padding: '0 5px',
                  borderRadius: '999px',
                  background: readyEggsCount > 0 ? '#FFE799' : '#FFF8E6',
                  border: readyEggsCount > 0 ? '1.5px solid #C98722' : '1.5px solid #D99B38',
                  color: '#5C3A18',
                  fontSize: '11px',
                  fontWeight: 800,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: '0 2px 6px rgba(45, 28, 8, 0.2)',
                }}
              >
                {readyEggsCount}
              </span>
            </button>
          </div>
        </Html>
      )}

      {/* Dragged 3D golden feed scoop */}
      <group ref={feedScoopRef} visible={false}>
        <mesh position={[0, 0, 0]} rotation={[0.2, 0, 0]} castShadow material={mats.woodLight}>
          <cylinderGeometry args={[0.11, 0.08, 0.18, 10]} />
        </mesh>
        <mesh position={[0, 0.07, 0]} scale={[1, 0.6, 1]} material={mats.grain}>
          <sphereGeometry args={[0.095, 8, 6]} />
        </mesh>
        <mesh position={[0, -0.02, -0.14]} rotation={[Math.PI / 2, 0, 0]} castShadow material={mats.woodDark}>
          <cylinderGeometry args={[0.022, 0.025, 0.16, 8]} />
        </mesh>
      </group>

      {/* Dragged 3D egg collection bucket */}
      <group ref={dragBucketRef} visible={false}>
        <mesh position={[0, 0, 0]} castShadow material={mats.woodMid}>
          <cylinderGeometry args={[0.15, 0.115, 0.24, 12]} />
        </mesh>
        <mesh position={[0, 0.05, 0]} material={mats.hay}>
          <cylinderGeometry args={[0.125, 0.11, 0.03, 10]} />
        </mesh>
        <mesh position={[0, 0.12, 0]} rotation={[0, 0.25, 0]} castShadow>
          <torusGeometry args={[0.135, 0.01, 6, 12, Math.PI]} />
          <meshStandardMaterial color={PALETTE.metalDark} metalness={0.65} roughness={0.35} />
        </mesh>
      </group>

      {/* Flying egg mesh for smooth bucket-scoop lift animation */}
      <mesh
        ref={flyingEggRef}
        visible={false}
        scale={[0.82, 1.12, 0.82]}
        castShadow
        material={mats.egg}
      >
        <sphereGeometry args={[0.044, 12, 10]} />
      </mesh>

      {/* Pre-allocated golden grain scatter particle meshes */}
      <group>
        {Array.from({ length: GRAIN_PARTICLE_COUNT }, (_, idx) => (
          <mesh
            key={idx}
            ref={(el) => {
              grainMeshRefs.current[idx] = el
            }}
            visible={false}
            material={mats.grain}
          >
            <sphereGeometry args={[0.022, 6, 5]} />
          </mesh>
        ))}
      </group>

      {/* Stateful animated chickens & hens inside the fenced yard */}
      {includeChickens && (
        <group>
          {chickens.map((c, idx) => {
            const jitter = FEED_JITTER_OFFSETS[idx % FEED_JITTER_OFFSETS.length]
            const targetSpot =
              feedScatter && !c.perched && c.behavior !== 'nesting'
                ? [feedScatter.x + jitter[0] - c.home[0], feedScatter.z + jitter[1] - c.home[2]]
                : null
            const canCollect = c.behavior === 'nesting' && c.hasEgg

            return (
              <group
                key={c.id}
                onClick={
                  canCollect
                    ? (e) => {
                        e.stopPropagation()
                        handleCollectEgg(c.id)
                      }
                    : undefined
                }
                onPointerOver={
                  canCollect
                    ? (e) => {
                        e.stopPropagation()
                        setPointerCursor(true)
                      }
                    : undefined
                }
                onPointerOut={canCollect ? () => setPointerCursor(false) : undefined}
              >
                <Chicken
                  variant={c.variant}
                  behavior={c.behavior}
                  hasEgg={c.hasEgg}
                  targetSpot={targetSpot}
                  roamRadius={c.roamRadius}
                  phaseOffset={phaseOffset + c.phaseOffset}
                  position={c.home}
                />
              </group>
            )
          })}
        </group>
      )}
    </group>
  )
}

export default ChickenFarmZone
