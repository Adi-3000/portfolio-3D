import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import * as THREE from 'three'
import { playPlant, playWater, playHarvest } from '../../utils/soundEffects.js'
import {
  createPainterlyToonMaterial,
  getPainterlyGrassTexture,
  getPainterlyGrassBump,
  getWoodPlankTexture,
  getWoodBumpTexture,
  getMossyStoneTexture,
  getStoneBumpTexture,
  getTilledSoilTexture,
  getFoliageLeafTexture,
  getStrawHayTexture,
} from '../utils/stylizedMaterials'

const PALETTE = {
  woodLightTint: '#FFFFFF',
  woodMidTint: '#FFFFFF',
  woodDarkTint: '#F5EDE2',
  shingleTint: '#FFFFFF',
  soilTint: '#FFFFFF',
  soilDarkTint: '#F2E7DC',
  soilWetTint: '#8F755C',
  soilWetFurrowTint: '#755E48',
  grassTint: '#FFFFFF',
  leafBright: '#FFFFFF',
  leafMid: '#FFFFFF',
  leafDark: '#DFF2CF',
  pumpkin: '#EB7D24',
  pumpkinShade: '#CF6216',
  wheatGold: '#E8B84B',
  wheatAmber: '#D49A2A',
  wheatStem: '#C9B15B',
  stem: '#668736',
  metal: '#9CA8B0',
  metalDark: '#6A757C',
  brass: '#D9A744',
  basketTint: '#FFFFFF',
  basketRimTint: '#F2E1C4',
  carrot: '#F07524',
  flowerPink: '#F58FA8',
  flowerYellow: '#F8DF6B',
  waterDrop: '#7CE8FF',
}

const CROP_TYPES = ['wheat', 'pumpkin', 'carrot']

const CROP_META = {
  wheat: { label: 'Wheat', color: '#E8B84B' },
  pumpkin: { label: 'Pumpkin', color: '#EB7D24' },
  carrot: { label: 'Carrot', color: '#F07524' },
}

// 3x4 neat rows of 12 interactive soil plots inside the ~8.0m x 7.4m fenced yard
const PLOT_COORDS = (() => {
  const cols = [-1.05, 0.15, 1.35, 2.55]
  const rows = [-1.35, 0.15, 1.65]
  const coords = []
  let id = 0
  for (let r = 0; r < rows.length; r++) {
    for (let c = 0; c < cols.length; c++) {
      coords.push({ id, row: r, col: c, x: cols[c], z: rows[r] })
      id += 1
    }
  }
  return coords
})()

const INITIAL_PLOTS = [
  { stage: 'grown', cropType: 'wheat', watered: true, growthProgress: 1 },
  { stage: 'planted', cropType: 'wheat', watered: false, growthProgress: 0.35 },
  { stage: 'grown', cropType: 'carrot', watered: true, growthProgress: 1 },
  { stage: 'blank', cropType: 'wheat', watered: false, growthProgress: 0 },
  { stage: 'planted', cropType: 'pumpkin', watered: true, growthProgress: 0.5 },
  { stage: 'grown', cropType: 'pumpkin', watered: true, growthProgress: 1 },
  { stage: 'blank', cropType: 'carrot', watered: false, growthProgress: 0 },
  { stage: 'planted', cropType: 'carrot', watered: false, growthProgress: 0.25 },
  { stage: 'grown', cropType: 'wheat', watered: true, growthProgress: 1 },
  { stage: 'blank', cropType: 'wheat', watered: false, growthProgress: 0 },
  { stage: 'planted', cropType: 'wheat', watered: true, growthProgress: 0.6 },
  { stage: 'blank', cropType: 'pumpkin', watered: false, growthProgress: 0 },
]

const HARVEST_BASKET_POS = [2.85, 0, 2.55]
const WATERING_CAN_HOME = [1.75, 0, 2.85]
const SEED_RACK_POS = [-2.85, 0, 0.55]

const OUTER_ROSETTE = [0, 1.047, 2.094, 3.141, 4.188, 5.235]
const INNER_ROSETTE = [0.52, 1.78, 3.04, 4.3, 5.56]
const PUMPKIN_RIBS = [0, Math.PI / 5, (2 * Math.PI) / 5, (3 * Math.PI) / 5, (4 * Math.PI) / 5]
const WHEAT_OFFSETS = [
  [-0.14, -0.1, 0.08],
  [0.02, -0.14, -0.06],
  [0.15, -0.08, 0.05],
  [-0.1, 0.04, -0.07],
  [0.05, 0.02, 0.04],
  [0.16, 0.06, -0.05],
  [-0.13, 0.14, 0.06],
  [0.0, 0.15, -0.04],
  [0.13, 0.14, 0.07],
]
const CARROT_OFFSETS = [
  [-0.14, -0.1, 0.12],
  [0.12, -0.08, -0.1],
  [0.0, 0.02, 0.05],
  [-0.12, 0.14, -0.08],
  [0.13, 0.13, 0.1],
]
const PUFF_OFFSETS = [
  [-0.24, -0.22],
  [0.24, -0.22],
  [-0.26, 0.0],
  [0.26, 0.0],
  [-0.22, 0.24],
  [0.22, 0.24],
]

const SPARKLE_DIRS = [
  [0.22, 0.28, 0.14],
  [-0.24, 0.22, 0.16],
  [0.16, 0.34, -0.2],
  [-0.18, 0.26, -0.22],
  [0.04, 0.4, 0.24],
  [-0.06, 0.18, -0.26],
]

// Pre-allocated scratch math objects (zero allocations inside useFrame)
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
const _planeNormal = new THREE.Vector3(0, 1, 0)
const _planePoint = new THREE.Vector3()
const _hitWorld = new THREE.Vector3()
const _hitLocal = new THREE.Vector3()

function setPointerCursor(active) {
  if (typeof document !== 'undefined') {
    document.body.style.cursor = active ? 'pointer' : 'auto'
  }
}

function useCropFarmMaterials() {
  return useMemo(() => {
    const grassMap = getPainterlyGrassTexture(5)
    const grassBump = getPainterlyGrassBump(5)
    const woodPlankMap = getWoodPlankTexture('plank', 1, 1)
    const woodPlankBump = getWoodBumpTexture('plank', 1, 1)
    const woodWallMap = getWoodPlankTexture('plank', 2, 2)
    const woodWallBump = getWoodBumpTexture('plank', 2, 2)
    const woodDarkMap = getWoodPlankTexture('dark', 1, 1)
    const woodDarkBump = getWoodBumpTexture('dark', 1, 1)
    const shingleMap = getWoodPlankTexture('shingle', 2, 2)
    const shingleBump = getWoodBumpTexture('shingle', 2, 2)
    const stoneMap = getMossyStoneTexture('mossy', 2, 1)
    const stoneBump = getStoneBumpTexture(2, 1)
    const soilMap = getTilledSoilTexture(1, 2)
    const soilBump = getStoneBumpTexture(1, 2)
    const leafMap = getFoliageLeafTexture('#549E3B')
    const leafBrightMap = getFoliageLeafTexture('#7BC24B')
    const basketMap = getStrawHayTexture(2, 1)

    return {
      grass: createPainterlyToonMaterial({
        color: PALETTE.grassTint,
        map: grassMap,
        bumpMap: grassBump,
        bumpScale: 0.035,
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
      stone: createPainterlyToonMaterial({
        color: '#EAECE6',
        map: stoneMap,
        bumpMap: stoneBump,
        bumpScale: 0.04,
      }),
      soil: createPainterlyToonMaterial({
        color: PALETTE.soilTint,
        map: soilMap,
        bumpMap: soilBump,
        bumpScale: 0.04,
      }),
      soilFurrow: createPainterlyToonMaterial({
        color: PALETTE.soilDarkTint,
        map: soilMap,
        bumpMap: soilBump,
        bumpScale: 0.045,
      }),
      soilWet: createPainterlyToonMaterial({
        color: PALETTE.soilWetTint,
        map: soilMap,
        bumpMap: soilBump,
        bumpScale: 0.045,
      }),
      soilWetFurrow: createPainterlyToonMaterial({
        color: PALETTE.soilWetFurrowTint,
        map: soilMap,
        bumpMap: soilBump,
        bumpScale: 0.05,
      }),
      soilPuff: createPainterlyToonMaterial({
        color: '#8B6D52',
      }),
      leafBright: createPainterlyToonMaterial({
        color: PALETTE.leafBright,
        map: leafBrightMap,
      }),
      leafMid: createPainterlyToonMaterial({
        color: PALETTE.leafMid,
        map: leafMap,
      }),
      leafDark: createPainterlyToonMaterial({
        color: '#3C7A2B',
        map: leafMap,
      }),
      pumpkinMain: createPainterlyToonMaterial({
        color: PALETTE.pumpkin,
      }),
      pumpkinShade: createPainterlyToonMaterial({
        color: PALETTE.pumpkinShade,
      }),
      wheatGold: createPainterlyToonMaterial({
        color: PALETTE.wheatGold,
      }),
      wheatAmber: createPainterlyToonMaterial({
        color: PALETTE.wheatAmber,
      }),
      wheatStem: createPainterlyToonMaterial({
        color: PALETTE.wheatStem,
      }),
      stem: createPainterlyToonMaterial({
        color: PALETTE.stem,
        map: woodDarkMap,
      }),
      basket: createPainterlyToonMaterial({
        color: PALETTE.basketTint,
        map: basketMap,
        bumpMap: woodPlankBump,
        bumpScale: 0.03,
      }),
      basketRim: createPainterlyToonMaterial({
        color: PALETTE.basketRimTint,
        map: basketMap,
      }),
      carrot: createPainterlyToonMaterial({
        color: PALETTE.carrot,
      }),
      flowerPink: createPainterlyToonMaterial({
        color: PALETTE.flowerPink,
      }),
      flowerYellow: createPainterlyToonMaterial({
        color: PALETTE.flowerYellow,
      }),
      waterDrop: createPainterlyToonMaterial({
        color: PALETTE.waterDrop,
        emissive: '#2CC8DB',
        emissiveIntensity: 0.35,
      }),
      windowGlow: createPainterlyToonMaterial({
        color: '#FFE49E',
        emissive: '#FFB347',
        emissiveIntensity: 0.55,
      }),
      signSelected: createPainterlyToonMaterial({
        color: '#FFE680',
        emissive: '#F59E0B',
        emissiveIntensity: 0.28,
      }),
      selectionGold: new THREE.MeshBasicMaterial({
        color: '#FFD55A',
        transparent: true,
        opacity: 0.92,
      }),
      selectionWhite: new THREE.MeshBasicMaterial({
        color: '#FFFDF7',
        transparent: true,
        opacity: 0.98,
      }),
    }
  }, [])
}

function FencePost({ position, height = 0.82, mats }) {
  return (
    <group position={position}>
      <mesh position={[0, height / 2, 0]} castShadow receiveShadow material={mats.woodMid}>
        <boxGeometry args={[0.15, height, 0.15]} />
      </mesh>
      <mesh position={[0, height + 0.03, 0]} castShadow material={mats.woodDark}>
        <boxGeometry args={[0.18, 0.06, 0.18]} />
      </mesh>
      <mesh position={[0, height + 0.07, 0]} castShadow material={mats.woodLight}>
        <boxGeometry args={[0.12, 0.03, 0.12]} />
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
      <mesh position={[0, 0.3, 0]} castShadow receiveShadow material={mats.woodMid}>
        <boxGeometry args={[0.06, 0.1, length]} />
      </mesh>
      <mesh position={[0, 0.58, 0]} castShadow receiveShadow material={mats.woodLight}>
        <boxGeometry args={[0.06, 0.1, length]} />
      </mesh>
    </group>
  )
}

function CabbagePlant({ position, scale = 1, mats }) {
  return (
    <group position={position} scale={scale}>
      {OUTER_ROSETTE.map((a, i) => (
        <mesh
          key={`o-${i}`}
          position={[Math.sin(a) * 0.13, 0.075, Math.cos(a) * 0.13]}
          rotation={[0.62 * Math.cos(a), a, -0.62 * Math.sin(a)]}
          scale={[1.05, 0.42, 1.32]}
          castShadow
          receiveShadow
          material={i % 2 === 0 ? mats.leafMid : mats.leafDark}
        >
          <sphereGeometry args={[0.105, 8, 6]} />
        </mesh>
      ))}
      {INNER_ROSETTE.map((a, i) => (
        <mesh
          key={`i-${i}`}
          position={[Math.sin(a) * 0.075, 0.125, Math.cos(a) * 0.075]}
          rotation={[0.34 * Math.cos(a), a, -0.34 * Math.sin(a)]}
          scale={[0.92, 0.58, 1.1]}
          castShadow
          receiveShadow
          material={mats.leafBright}
        >
          <sphereGeometry args={[0.088, 7, 6]} />
        </mesh>
      ))}
      <mesh position={[0, 0.135, 0]} scale={[1, 0.9, 1]} castShadow receiveShadow material={mats.leafBright}>
        <sphereGeometry args={[0.085, 9, 8]} />
      </mesh>
    </group>
  )
}

function SproutPlant({ position = [0, 0, 0], scale = 1, mats }) {
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.04, 0]} castShadow material={mats.leafDark}>
        <cylinderGeometry args={[0.014, 0.02, 0.08, 5]} />
      </mesh>
      <mesh
        position={[-0.048, 0.078, 0.01]}
        rotation={[0.15, 0, 0.55]}
        scale={[1.25, 0.45, 0.85]}
        castShadow
        material={mats.leafBright}
      >
        <sphereGeometry args={[0.055, 7, 6]} />
      </mesh>
      <mesh
        position={[0.048, 0.08, -0.01]}
        rotation={[-0.15, 0, -0.55]}
        scale={[1.25, 0.45, 0.85]}
        castShadow
        material={mats.leafMid}
      >
        <sphereGeometry args={[0.052, 7, 6]} />
      </mesh>
      <mesh
        position={[0, 0.086, 0.044]}
        rotation={[0.5, 0, 0]}
        scale={[0.85, 0.42, 1.15]}
        castShadow
        material={mats.leafBright}
      >
        <sphereGeometry args={[0.044, 6, 5]} />
      </mesh>
    </group>
  )
}

function Pumpkin({ position = [0, 0, 0], scale = 1, rotationY = 0, mats }) {
  return (
    <group position={position} scale={scale} rotation={[0, rotationY, 0]}>
      {PUMPKIN_RIBS.map((rot, idx) => (
        <mesh
          key={idx}
          position={[0, 0.135, 0]}
          rotation={[0, rot, 0]}
          scale={[1.18, 0.84, 0.52]}
          castShadow
          receiveShadow
          material={idx % 2 === 0 ? mats.pumpkinMain : mats.pumpkinShade}
        >
          <sphereGeometry args={[0.16, 10, 8]} />
        </mesh>
      ))}
      <mesh position={[0, 0.255, 0]} castShadow material={mats.stem}>
        <cylinderGeometry args={[0.025, 0.045, 0.055, 7]} />
      </mesh>
      <mesh position={[0.012, 0.305, -0.012]} rotation={[0.25, 0, -0.22]} castShadow material={mats.stem}>
        <cylinderGeometry args={[0.014, 0.024, 0.075, 6]} />
      </mesh>
      <mesh
        position={[-0.17, 0.04, 0.12]}
        rotation={[0.22, 0.5, -0.15]}
        scale={[1.1, 0.32, 0.9]}
        castShadow
        receiveShadow
        material={mats.leafDark}
      >
        <sphereGeometry args={[0.09, 7, 5]} />
      </mesh>
      <mesh
        position={[0.16, 0.025, 0.1]}
        rotation={[Math.PI / 2, 0, 0.45]}
        receiveShadow
        material={mats.leafDark}
      >
        <torusGeometry args={[0.095, 0.013, 5, 12, Math.PI * 1.25]} />
      </mesh>
      <mesh
        position={[0.26, 0.032, 0.15]}
        rotation={[Math.PI / 2 + 0.18, 0.2, 0]}
        material={mats.leafMid}
      >
        <torusGeometry args={[0.036, 0.008, 5, 12, Math.PI * 1.7]} />
      </mesh>
    </group>
  )
}

function WheatCrop({ mats }) {
  return (
    <group>
      {WHEAT_OFFSETS.map(([wx, wz, tilt], idx) => (
        <group key={idx} position={[wx, 0, wz]} rotation={[tilt, idx * 0.7, -tilt * 0.8]}>
          {/* Slender stalk */}
          <mesh position={[0, 0.19, 0]} castShadow material={mats.wheatStem}>
            <cylinderGeometry args={[0.011, 0.016, 0.38, 5]} />
          </mesh>
          {/* Plump golden grain head */}
          <mesh
            position={[0.01, 0.41, 0]}
            rotation={[0, 0, -0.12]}
            scale={[0.85, 1.7, 0.85]}
            castShadow
            material={idx % 2 === 0 ? mats.wheatGold : mats.wheatAmber}
          >
            <sphereGeometry args={[0.036, 7, 6]} />
          </mesh>
          {/* Awn bristle tip */}
          <mesh position={[0.02, 0.49, 0]} rotation={[0, 0, -0.15]} material={mats.wheatGold}>
            <coneGeometry args={[0.016, 0.07, 4]} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

function CarrotCrop({ mats }) {
  return (
    <group>
      {CARROT_OFFSETS.map(([cx, cz, tilt], idx) => (
        <group key={idx} position={[cx, 0, cz]} rotation={[tilt * 0.4, idx * 1.1, -tilt * 0.3]}>
          {/* Plump orange carrot shoulder protruding from soil */}
          <mesh position={[0, 0.04, 0]} rotation={[Math.PI, 0, 0]} castShadow material={mats.carrot}>
            <coneGeometry args={[0.046, 0.14, 7]} />
          </mesh>
          {/* Feathery green carrot tops */}
          <mesh position={[0, 0.14, 0]} rotation={[0.18, 0, 0.2]} scale={[0.9, 1.35, 0.9]} castShadow material={mats.leafBright}>
            <sphereGeometry args={[0.044, 6, 5]} />
          </mesh>
          <mesh position={[-0.03, 0.13, 0.02]} rotation={[0.3, 0.4, 0.45]} scale={[0.75, 1.25, 0.75]} castShadow material={mats.leafMid}>
            <sphereGeometry args={[0.036, 6, 5]} />
          </mesh>
          <mesh position={[0.03, 0.135, -0.02]} rotation={[-0.25, -0.3, -0.4]} scale={[0.75, 1.25, 0.75]} castShadow material={mats.leafDark}>
            <sphereGeometry args={[0.035, 6, 5]} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

function ToolShed({ position = [-2.85, 0, -2.45], rotation = [0, 0.22, 0], mats }) {
  return (
    <group position={position} rotation={rotation}>
      <mesh position={[0, 0.045, 0]} receiveShadow castShadow material={mats.stone}>
        <boxGeometry args={[1.46, 0.09, 1.28]} />
      </mesh>
      <mesh position={[0, 0.72, 0]} castShadow receiveShadow material={mats.woodWall}>
        <boxGeometry args={[1.28, 1.26, 1.1]} />
      </mesh>
      {[
        [-0.62, -0.53],
        [0.62, -0.53],
        [-0.62, 0.53],
        [0.62, 0.53],
      ].map(([x, z], i) => (
        <mesh key={i} position={[x, 0.72, z]} castShadow material={mats.woodDark}>
          <boxGeometry args={[0.11, 1.3, 0.11]} />
        </mesh>
      ))}
      <mesh position={[0, 0.58, 0.56]} castShadow receiveShadow material={mats.woodDark}>
        <boxGeometry args={[0.58, 1.02, 0.04]} />
      </mesh>
      <mesh position={[0, 0.58, 0.585]} castShadow material={mats.woodLight}>
        <boxGeometry args={[0.46, 0.94, 0.03]} />
      </mesh>
      <mesh position={[0, 0.85, 0.605]} material={mats.woodDark}>
        <boxGeometry args={[0.42, 0.06, 0.015]} />
      </mesh>
      <mesh position={[0, 0.32, 0.605]} material={mats.woodDark}>
        <boxGeometry args={[0.42, 0.06, 0.015]} />
      </mesh>
      <mesh position={[0, 0.58, 0.605]} rotation={[0, 0, 0.62]} material={mats.woodDark}>
        <boxGeometry args={[0.055, 0.62, 0.015]} />
      </mesh>
      <mesh position={[-0.19, 0.85, 0.61]}>
        <boxGeometry args={[0.09, 0.03, 0.02]} />
        <meshStandardMaterial color={PALETTE.metalDark} metalness={0.65} roughness={0.38} />
      </mesh>
      <mesh position={[-0.19, 0.32, 0.61]}>
        <boxGeometry args={[0.09, 0.03, 0.02]} />
        <meshStandardMaterial color={PALETTE.metalDark} metalness={0.65} roughness={0.38} />
      </mesh>
      <mesh position={[0.16, 0.58, 0.615]}>
        <sphereGeometry args={[0.026, 7, 6]} />
        <meshStandardMaterial color={PALETTE.brass} metalness={0.65} roughness={0.32} />
      </mesh>
      <group position={[0.65, 0.82, 0]}>
        <mesh castShadow material={mats.woodDark}>
          <boxGeometry args={[0.04, 0.36, 0.38]} />
        </mesh>
        <mesh position={[0.01, 0, 0]} material={mats.windowGlow}>
          <boxGeometry args={[0.03, 0.26, 0.28]} />
        </mesh>
        <mesh position={[0.025, 0, 0]} material={mats.woodDark}>
          <boxGeometry args={[0.02, 0.28, 0.03]} />
        </mesh>
        <mesh position={[0.025, 0, 0]} material={mats.woodDark}>
          <boxGeometry args={[0.02, 0.03, 0.28]} />
        </mesh>
        <mesh position={[0.045, -0.2, 0]} castShadow material={mats.woodMid}>
          <boxGeometry args={[0.1, 0.04, 0.42]} />
        </mesh>
      </group>
      <mesh position={[0, 1.56, 0]} rotation={[0, Math.PI / 4, 0]} castShadow receiveShadow material={mats.woodWall}>
        <cylinderGeometry args={[0.01, 0.88, 0.46, 4]} />
      </mesh>
      <mesh position={[-0.41, 1.63, 0]} rotation={[0, 0, 0.54]} castShadow receiveShadow material={mats.shingle}>
        <boxGeometry args={[0.96, 0.09, 1.42]} />
      </mesh>
      <mesh position={[0.41, 1.63, 0]} rotation={[0, 0, -0.54]} castShadow receiveShadow material={mats.shingle}>
        <boxGeometry args={[0.96, 0.09, 1.42]} />
      </mesh>
      <mesh position={[0, 1.88, 0]} castShadow material={mats.woodDark}>
        <boxGeometry args={[0.13, 0.1, 1.48]} />
      </mesh>
    </group>
  )
}

function CropPickerIcon({ type, size = 28 }) {
  if (type === 'wheat') {
    return (
      <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
        <path d="M14 25V6.5" stroke="#8F6318" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M14 19.5C10.8 19.5 8.5 17 8.5 13.8C11.7 13.8 14 16.3 14 19.5Z" fill="#F2C14E" stroke="#8F6318" strokeWidth="1.2" />
        <path d="M14 19.5C17.2 19.5 19.5 17 19.5 13.8C16.3 13.8 14 16.3 14 19.5Z" fill="#E3A634" stroke="#8F6318" strokeWidth="1.2" />
        <path d="M14 14.5C11 14.5 8.8 12.2 8.8 9.2C11.8 9.2 14 11.5 14 14.5Z" fill="#F6CF65" stroke="#8F6318" strokeWidth="1.2" />
        <path d="M14 14.5C17 14.5 19.2 12.2 19.2 9.2C16.2 9.2 14 11.5 14 14.5Z" fill="#E8B040" stroke="#8F6318" strokeWidth="1.2" />
        <path d="M14 9.5C11.8 9.5 10.2 7.8 10.2 5.4C12.6 5.4 14 7.1 14 9.5Z" fill="#FAD97F" stroke="#8F6318" strokeWidth="1.1" />
        <path d="M14 9.5C16.2 9.5 17.8 7.8 17.8 5.4C15.4 5.4 14 7.1 14 9.5Z" fill="#EEC04D" stroke="#8F6318" strokeWidth="1.1" />
      </svg>
    )
  }
  if (type === 'pumpkin') {
    return (
      <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
        <path d="M14 8.5V5.2C14 4.3 14.8 3.6 15.8 3.4" stroke="#5A8F32" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M14 7.5C12.2 6.5 10.6 7 10 8.2" stroke="#6FA83E" strokeWidth="1.6" strokeLinecap="round" />
        <ellipse cx="14" cy="16" rx="9.2" ry="7.2" fill="#EE7F22" stroke="#8C3B0B" strokeWidth="1.4" />
        <ellipse cx="14" cy="16" rx="5.2" ry="7.2" fill="#F59234" stroke="#8C3B0B" strokeWidth="1.2" />
        <ellipse cx="14" cy="16" rx="2.2" ry="7.2" fill="#FA9F42" stroke="#8C3B0B" strokeWidth="1" />
        <path d="M10.5 12.5C11.2 11.5 12.4 11 13.5 11" stroke="#FFD6A1" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
    )
  }
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
      <path d="M17.5 4.2L15.2 9M22.2 6.8L17.4 9.2M20.8 10.8L16.8 11" stroke="#5E9E35" strokeWidth="2.2" strokeLinecap="round" />
      <path
        d="M17.2 9.6L7.6 22.6C6.9 23.5 5.4 22.2 6.3 21.3L14.5 8.5C15.5 7.4 18 8.6 17.2 9.6Z"
        fill="#F47A24"
        stroke="#8E3B0A"
        strokeWidth="1.35"
      />
      <path d="M12.6 12.8L14.6 14M10.4 16L12.1 17" stroke="#FFD1A3" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  )
}

function WoodenWateringCan({ canRef, dropletRefs, onPointerDown, mats }) {
  return (
    <group
      ref={canRef}
      position={WATERING_CAN_HOME}
      rotation={[0, -0.55, 0]}
      onPointerDown={(e) => {
        e.stopPropagation()
        onPointerDown?.(e)
      }}
      onPointerOver={(e) => {
        e.stopPropagation()
        setPointerCursor(true)
      }}
      onPointerOut={() => setPointerCursor(false)}
    >
      {/* Coopered wooden barrel body */}
      <mesh position={[0, 0.15, 0]} castShadow receiveShadow material={mats.woodMid}>
        <cylinderGeometry args={[0.13, 0.15, 0.3, 12]} />
      </mesh>
      {/* Brass barrel hoops */}
      <mesh position={[0, 0.25, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <torusGeometry args={[0.134, 0.012, 6, 14]} />
        <meshStandardMaterial color={PALETTE.brass} metalness={0.72} roughness={0.28} />
      </mesh>
      <mesh position={[0, 0.05, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <torusGeometry args={[0.147, 0.012, 6, 14]} />
        <meshStandardMaterial color={PALETTE.brass} metalness={0.72} roughness={0.28} />
      </mesh>
      {/* Wooden spout + brass sprinkler rose */}
      <mesh position={[0.18, 0.19, 0]} rotation={[0, 0, -0.78]} castShadow material={mats.woodDark}>
        <cylinderGeometry args={[0.02, 0.036, 0.32, 8]} />
      </mesh>
      <mesh position={[0.3, 0.3, 0]} rotation={[0, 0, -0.78]} castShadow>
        <cylinderGeometry args={[0.05, 0.022, 0.045, 10]} />
        <meshStandardMaterial color={PALETTE.brass} metalness={0.74} roughness={0.26} />
      </mesh>
      {/* Wooden carry handle & rear grip */}
      <mesh position={[0, 0.29, 0]} rotation={[0, 0, 0.12]} castShadow material={mats.woodDark}>
        <torusGeometry args={[0.125, 0.016, 6, 12, Math.PI]} />
      </mesh>
      <mesh position={[-0.135, 0.16, 0]} rotation={[0, 0, Math.PI * 0.5]} castShadow material={mats.woodDark}>
        <torusGeometry args={[0.075, 0.014, 6, 10, Math.PI]} />
      </mesh>
      {/* Pre-allocated falling water droplets */}
      {[0, 1, 2, 3, 4, 5, 6, 7].map((idx) => (
        <mesh
          key={idx}
          ref={(el) => {
            dropletRefs.current[idx] = el
          }}
          visible={false}
          material={mats.waterDrop}
        >
          <sphereGeometry args={[0.024, 6, 5]} />
        </mesh>
      ))}
    </group>
  )
}

function SeedSelectionRack({ selectedSeed, onSelectSeed, mats }) {
  return (
    <group position={SEED_RACK_POS} rotation={[0, 0.42, 0]}>
      {/* Two upright wooden sign posts */}
      <mesh position={[-0.42, 0.52, 0]} castShadow receiveShadow material={mats.woodDark}>
        <boxGeometry args={[0.09, 1.04, 0.09]} />
      </mesh>
      <mesh position={[0.42, 0.52, 0]} castShadow receiveShadow material={mats.woodDark}>
        <boxGeometry args={[0.09, 1.04, 0.09]} />
      </mesh>
      {/* Crossbar & pitched shingle cap */}
      <mesh position={[0, 0.95, 0]} castShadow material={mats.woodMid}>
        <boxGeometry args={[1.05, 0.08, 0.12]} />
      </mesh>
      <mesh position={[0, 1.04, 0]} castShadow material={mats.shingle}>
        <boxGeometry args={[1.12, 0.06, 0.22]} />
      </mesh>
      {/* Backing board */}
      <mesh position={[0, 0.58, -0.02]} castShadow receiveShadow material={mats.woodLight}>
        <boxGeometry args={[0.82, 0.62, 0.04]} />
      </mesh>

      {/* 3 clickable 3D seed plaques */}
      {CROP_TYPES.map((type, idx) => {
        const px = (idx - 1) * 0.26
        const isSelected = selectedSeed === type
        return (
          <group
            key={type}
            position={[px, 0.58, 0.025]}
            onClick={(e) => {
              e.stopPropagation()
              onSelectSeed(type)
            }}
            onPointerOver={(e) => {
              e.stopPropagation()
              setPointerCursor(true)
            }}
            onPointerOut={() => setPointerCursor(false)}
          >
            <mesh castShadow material={isSelected ? mats.signSelected : mats.woodMid}>
              <boxGeometry args={[0.21, 0.44, 0.04]} />
            </mesh>
            {/* 3D Seed Icon */}
            {type === 'wheat' && (
              <mesh position={[0, 0.06, 0.04]} scale={[0.8, 1.5, 0.8]} material={mats.wheatGold}>
                <sphereGeometry args={[0.048, 7, 6]} />
              </mesh>
            )}
            {type === 'pumpkin' && (
              <mesh position={[0, 0.06, 0.04]} scale={[1.15, 0.85, 0.85]} material={mats.pumpkinMain}>
                <sphereGeometry args={[0.055, 8, 6]} />
              </mesh>
            )}
            {type === 'carrot' && (
              <mesh position={[0, 0.05, 0.04]} rotation={[Math.PI, 0, 0.2]} material={mats.carrot}>
                <coneGeometry args={[0.038, 0.12, 7]} />
              </mesh>
            )}
            {/* Active indicator dot */}
            <mesh position={[0, -0.14, 0.03]} material={isSelected ? mats.leafBright : mats.woodDark}>
              <sphereGeometry args={[0.022, 6, 5]} />
            </mesh>
          </group>
        )
      })}

      {/* Floating seed rack selector label */}
      <Html position={[0, 1.32, 0]} center distanceFactor={10} zIndexRange={[15, 0]}>
        <div
          style={{
            pointerEvents: 'auto',
            userSelect: 'none',
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            padding: '4px 8px',
            borderRadius: '999px',
            backgroundColor: 'rgba(34, 48, 56, 0.86)',
            backdropFilter: 'blur(8px)',
            WebkitBackdropFilter: 'blur(8px)',
            border: '1.5px solid rgba(232, 184, 75, 0.72)',
            boxShadow: '0 6px 16px rgba(15, 22, 28, 0.28)',
            whiteSpace: 'nowrap',
          }}
        >
          {CROP_TYPES.map((type) => {
            const active = selectedSeed === type
            return (
              <button
                key={type}
                type="button"
                title={CROP_META[type].label}
                onClick={(e) => {
                  e.stopPropagation()
                  onSelectSeed(type)
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: '28px',
                  height: '28px',
                  borderRadius: '999px',
                  border: 'none',
                  cursor: 'pointer',
                  backgroundColor: active ? CROP_META[type].color : 'transparent',
                  transition: 'background-color 0.15s ease',
                }}
              >
                <CropPickerIcon type={type} size={20} />
              </button>
            )
          })}
        </div>
      </Html>
    </group>
  )
}

function GardenTools({ position = [-2.45, 0, 3.25], mats }) {
  return (
    <group position={position}>
      <group position={[-0.18, 0, 0.08]} rotation={[-0.24, 0.12, -0.18]}>
        <mesh position={[0, 0.56, 0]} castShadow material={mats.woodLight}>
          <cylinderGeometry args={[0.02, 0.022, 0.92, 7]} />
        </mesh>
        <mesh position={[0, 0.21, 0]} castShadow>
          <cylinderGeometry args={[0.026, 0.024, 0.08, 7]} />
          <meshStandardMaterial color={PALETTE.metalDark} metalness={0.62} roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.11, 0]} castShadow>
          <boxGeometry args={[0.16, 0.18, 0.022]} />
          <meshStandardMaterial color={PALETTE.metal} metalness={0.65} roughness={0.35} />
        </mesh>
        <mesh position={[0, 0.01, 0]} rotation={[0, Math.PI / 4, Math.PI]} castShadow>
          <coneGeometry args={[0.11, 0.09, 4]} />
          <meshStandardMaterial color={PALETTE.metal} metalness={0.65} roughness={0.35} />
        </mesh>
        <mesh position={[0, 1.03, 0]} rotation={[0, 0, Math.PI / 2]} castShadow material={mats.woodDark}>
          <cylinderGeometry args={[0.018, 0.018, 0.15, 7]} />
        </mesh>
      </group>
      <group position={[0.16, 0, 0.06]} rotation={[-0.22, -0.1, 0.14]}>
        <mesh position={[0, 0.54, 0]} castShadow material={mats.woodMid}>
          <cylinderGeometry args={[0.018, 0.02, 0.98, 7]} />
        </mesh>
        <mesh position={[0, 0.06, 0]} castShadow>
          <boxGeometry args={[0.36, 0.036, 0.036]} />
          <meshStandardMaterial color={PALETTE.metalDark} metalness={0.6} roughness={0.42} />
        </mesh>
        {[-0.15, -0.1, -0.05, 0, 0.05, 0.1, 0.15].map((tx, idx) => (
          <mesh key={idx} position={[tx, 0.018, 0.025]} rotation={[0.45, 0, 0]} castShadow>
            <boxGeometry args={[0.013, 0.085, 0.013]} />
            <meshStandardMaterial color={PALETTE.metal} metalness={0.6} roughness={0.4} />
          </mesh>
        ))}
      </group>
    </group>
  )
}

function HarvestBasket({ position = HARVEST_BASKET_POS, mats }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.16, 0]} castShadow receiveShadow material={mats.basket}>
        <cylinderGeometry args={[0.3, 0.21, 0.32, 14]} />
      </mesh>
      <mesh position={[0, 0.32, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow material={mats.basketRim}>
        <torusGeometry args={[0.3, 0.034, 7, 16]} />
      </mesh>
      <mesh position={[0.3, 0.3, 0]} rotation={[0, Math.PI / 2, 0]} castShadow material={mats.basketRim}>
        <torusGeometry args={[0.06, 0.016, 5, 10, Math.PI]} />
      </mesh>
      <mesh position={[-0.3, 0.3, 0]} rotation={[0, Math.PI / 2, 0]} castShadow material={mats.basketRim}>
        <torusGeometry args={[0.06, 0.016, 5, 10, Math.PI]} />
      </mesh>
      <CabbagePlant position={[-0.09, 0.24, 0.04]} scale={0.58} mats={mats} />
      <CabbagePlant position={[0.1, 0.24, -0.06]} scale={0.52} mats={mats} />
      <Pumpkin position={[0.03, 0.28, 0.08]} scale={0.62} rotationY={0.7} mats={mats} />
      <group position={[-0.12, 0.36, -0.08]} rotation={[0.6, 0.3, 0.4]}>
        <mesh castShadow material={mats.carrot}>
          <coneGeometry args={[0.028, 0.13, 7]} />
        </mesh>
        <mesh position={[0, 0.085, 0]} material={mats.leafBright}>
          <sphereGeometry args={[0.032, 6, 5]} />
        </mesh>
      </group>
    </group>
  )
}

export function CropFarmZone({
  phaseOffset = 0,
  selectedSeed: controlledSeed,
  onSelectSeed,
  onPlant,
  onWater,
  onHarvest,
  ...props
}) {
  const rootRef = useRef()
  const wateringCanRef = useRef()
  const dropletRefs = useRef([])
  const sproutRefs = useRef([])
  const grownCropRefs = useRef([])
  const puffGroupRefs = useRef([])
  const harvestArcRefs = useRef([])
  const sparkleRefs = useRef(Array.from({ length: 4 }, () => []))

  const mats = useCropFarmMaterials()
  const { camera, gl } = useThree()
  const dragMath = useMemo(
    () => ({
      raycaster: new THREE.Raycaster(),
      plane: new THREE.Plane(new THREE.Vector3(0, 1, 0), 0),
      ndc: new THREE.Vector2(),
      worldHit: new THREE.Vector3(),
      localHit: new THREE.Vector3(),
    }),
    []
  )

  const projectPointerToLocal = useCallback(
    (clientX, clientY) => {
      const rect = gl.domElement?.getBoundingClientRect?.()
      if (!rect || rect.width <= 0 || rect.height <= 0 || !rootRef.current) return null
      dragMath.ndc.set(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1
      )
      dragMath.raycaster.setFromCamera(dragMath.ndc, camera)
      const hit = dragMath.raycaster.ray.intersectPlane(dragMath.plane, dragMath.worldHit)
      if (!hit) return null
      dragMath.localHit.copy(dragMath.worldHit)
      rootRef.current.worldToLocal(dragMath.localHit)
      return { x: dragMath.localHit.x, z: dragMath.localHit.z }
    },
    [camera, dragMath, gl]
  )

  const [internalSeed, setInternalSeed] = useState('wheat')
  const activeSeed = controlledSeed ?? internalSeed

  const [pickerPlotIdx, setPickerPlotIdx] = useState(null)
  const [isCarryingJug, setIsCarryingJug] = useState(false)
  const isCarryingJugRef = useRef(false)
  isCarryingJugRef.current = isCarryingJug

  // Drag-to-plant & jug-drag refs (zero allocations in useFrame)
  const isDragPlantingRef = useRef(false)
  const dragSeedRef = useRef(activeSeed)
  const pointerDownBlankRef = useRef(null)
  const didDragPlantRef = useRef(false)
  const jugPointerDownRef = useRef(null)
  const jugTargetLocalRef = useRef({ x: WATERING_CAN_HOME[0], z: WATERING_CAN_HOME[2], hasHit: false })

  const handleSelectSeed = useCallback(
    (seed) => {
      if (!CROP_TYPES.includes(seed)) return
      if (controlledSeed === undefined) {
        setInternalSeed(seed)
      }
      onSelectSeed?.(seed)
    },
    [controlledSeed, onSelectSeed]
  )

  const [plots, setPlots] = useState(() => INITIAL_PLOTS.map((p) => ({ ...p })))
  const [harvestedCounts, setHarvestedCounts] = useState({ wheat: 0, pumpkin: 0, carrot: 0 })
  const plotsRef = useRef(plots)
  plotsRef.current = plots

  const cropCounts = useMemo(() => {
    const counts = {
      wheat: { planted: 0, ready: 0, harvested: harvestedCounts.wheat },
      pumpkin: { planted: 0, ready: 0, harvested: harvestedCounts.pumpkin },
      carrot: { planted: 0, ready: 0, harvested: harvestedCounts.carrot },
    }
    for (let i = 0; i < plots.length; i++) {
      const p = plots[i]
      const entry = counts[p.cropType]
      if (!entry) continue
      if (p.stage === 'planted') entry.planted += 1
      else if (p.stage === 'grown') entry.ready += 1
    }
    return counts
  }, [plots, harvestedCounts])

  // Per-plot mutable runtime animation state (zero allocations in useFrame)
  const runtimeRef = useRef(
    INITIAL_PLOTS.map((p) => ({
      growthProgress: p.growthProgress,
      plantAnim: 0,
      matureAnim: 0,
    }))
  )

  // Watering-can pour animation state
  const waterAnimRef = useRef({
    active: false,
    age: 0,
    duration: 1.05,
    targetX: WATERING_CAN_HOME[0],
    targetZ: WATERING_CAN_HOME[2],
  })

  // Harvest pop-out arc pool (4 reusable slots)
  const harvestArcsRef = useRef(
    Array.from({ length: 4 }, () => ({
      active: false,
      age: 0,
      duration: 0.55,
      startX: 0,
      startZ: 0,
      cropType: 'wheat',
    }))
  )
  const [arcTypes, setArcTypes] = useState(['wheat', 'wheat', 'wheat', 'wheat'])

  const fenceSegments = useMemo(() => {
    const xMin = -4.0
    const xMax = 4.0
    const zMin = -3.7
    const zMax = 3.7
    const posts = [
      [xMin, 0, zMin],
      [-2.0, 0, zMin],
      [0, 0, zMin],
      [2.0, 0, zMin],
      [xMax, 0, zMin],
      [xMin, 0, -1.85],
      [xMin, 0, 0],
      [xMin, 0, 1.85],
      [xMin, 0, zMax],
      [xMax, 0, -1.85],
      [xMax, 0, 0],
      [xMax, 0, 1.85],
      [xMax, 0, zMax],
      [-2.5, 0, zMax],
      [-1.0, 0, zMax],
      [1.0, 0, zMax],
      [2.5, 0, zMax],
    ]
    const rails = [
      [[xMin, 0, zMin], [xMax, 0, zMin]],
      [[xMin, 0, zMin], [xMin, 0, zMax]],
      [[xMax, 0, zMin], [xMax, 0, zMax]],
      [[xMin, 0, zMax], [-1.0, 0, zMax]],
      [[1.0, 0, zMax], [xMax, 0, zMax]],
    ]
    return { posts, rails }
  }, [])

  const triggerWaterCanAnimation = useCallback((targetX, targetZ) => {
    waterAnimRef.current.active = true
    waterAnimRef.current.age = 0
    waterAnimRef.current.targetX = targetX
    waterAnimRef.current.targetZ = targetZ
  }, [])

  const triggerHarvestArc = useCallback((startX, startZ, cropType) => {
    const arcs = harvestArcsRef.current
    let slot = arcs.findIndex((a) => !a.active)
    if (slot === -1) slot = 0
    arcs[slot].active = true
    arcs[slot].age = 0
    arcs[slot].startX = startX
    arcs[slot].startZ = startZ
    arcs[slot].cropType = cropType
    setArcTypes((prev) => {
      if (prev[slot] === cropType) return prev
      const next = [...prev]
      next[slot] = cropType
      return next
    })
  }, [])

  const plantPlot = useCallback(
    (idx, seedType = activeSeed) => {
      const current = plotsRef.current[idx]
      if (!current || current.stage !== 'blank') return false
      const chosenSeed = CROP_TYPES.includes(seedType) ? seedType : activeSeed
      runtimeRef.current[idx].growthProgress = 0
      runtimeRef.current[idx].plantAnim = 1.0
      const plantedPlot = {
        stage: 'planted',
        cropType: chosenSeed,
        watered: false,
        growthProgress: 0,
      }
      // Update ref synchronously so drag-planting in the same frame never double-plants
      const nextSync = [...plotsRef.current]
      nextSync[idx] = plantedPlot
      plotsRef.current = nextSync

      setPlots((prev) => {
        if (prev[idx]?.stage !== 'blank') return prev
        const next = [...prev]
        next[idx] = plantedPlot
        return next
      })
      onPlant?.(chosenSeed, idx)
      playPlant()
      return true
    },
    [activeSeed, onPlant]
  )

  const waterPlot = useCallback(
    (idx, triggerCanAnim = false) => {
      const current = plotsRef.current[idx]
      if (!current || current.stage !== 'planted' || current.watered) return false
      const coord = PLOT_COORDS[idx]
      if (triggerCanAnim) {
        triggerWaterCanAnimation(coord.x, coord.z)
      }
      const wateredPlot = { ...current, watered: true }
      // Update ref synchronously so pouring jug over a plot never double-fires in useFrame
      const nextSync = [...plotsRef.current]
      nextSync[idx] = wateredPlot
      plotsRef.current = nextSync

      setPlots((prev) => {
        if (prev[idx]?.stage !== 'planted' || prev[idx]?.watered) return prev
        const next = [...prev]
        next[idx] = { ...next[idx], watered: true }
        return next
      })
      onWater?.(idx, current.cropType)
      playWater()
      return true
    },
    [onWater, triggerWaterCanAnimation]
  )

  const harvestPlot = useCallback(
    (idx) => {
      const current = plotsRef.current[idx]
      if (!current || current.stage !== 'grown') return false
      const coord = PLOT_COORDS[idx]
      const harvestedType = current.cropType
      triggerHarvestArc(coord.x, coord.z, harvestedType)
      playHarvest()
      runtimeRef.current[idx].growthProgress = 0
      runtimeRef.current[idx].plantAnim = 0
      runtimeRef.current[idx].matureAnim = 0
      const blankPlot = {
        stage: 'blank',
        cropType: harvestedType,
        watered: false,
        growthProgress: 0,
      }
      const nextSync = [...plotsRef.current]
      nextSync[idx] = blankPlot
      plotsRef.current = nextSync

      setPlots((prev) => {
        if (prev[idx]?.stage !== 'grown') return prev
        const next = [...prev]
        next[idx] = blankPlot
        return next
      })
      setHarvestedCounts((prev) => ({
        ...prev,
        [harvestedType]: (prev[harvestedType] || 0) + 1,
      }))
      onHarvest?.(harvestedType, idx)
      window.dispatchEvent(
        new CustomEvent('crop-harvested', {
          detail: { cropType: harvestedType, plotIndex: idx },
        })
      )
      return true
    },
    [onHarvest, triggerHarvestArc]
  )

  const interactPlot = useCallback(
    (idx, { isKeyboardFallback = false } = {}) => {
      const current = plotsRef.current[idx]
      if (!current) return

      if (current.stage === 'blank') {
        if (isKeyboardFallback) {
          plantPlot(idx, activeSeed)
        } else {
          setPickerPlotIdx((prev) => (prev === idx ? null : idx))
        }
      } else if (current.stage === 'planted' && !current.watered) {
        waterPlot(idx, true)
      } else if (current.stage === 'grown') {
        harvestPlot(idx)
      }
    },
    [activeSeed, plantPlot, waterPlot, harvestPlot]
  )

  const startDragPlantFromPicker = useCallback(
    (seedType, idx, e) => {
      e?.currentTarget?.releasePointerCapture?.(e.pointerId)
      handleSelectSeed(seedType)
      dragSeedRef.current = seedType
      isDragPlantingRef.current = true
      didDragPlantRef.current = true
      plantPlot(idx, seedType)
      setPickerPlotIdx(null)
    },
    [handleSelectSeed, plantPlot]
  )

  const handleWateringCanPointerDown = useCallback((e) => {
    setPickerPlotIdx(null)
    const wasCarrying = isCarryingJugRef.current
    jugPointerDownRef.current = {
      x: e.clientX,
      y: e.clientY,
      wasCarrying,
    }
    if (!wasCarrying) {
      waterAnimRef.current.active = false
      jugTargetLocalRef.current.hasHit = false
      setIsCarryingJug(true)
    }
  }, [])

  // Global pointermove/touchmove/pointerup/Escape for mobile & desktop drag-plant + jug drag
  useEffect(() => {
    const handleMoveClient = (clientX, clientY) => {
      if (!isDragPlantingRef.current && !isCarryingJugRef.current && !pointerDownBlankRef.current) {
        return
      }
      const hit = projectPointerToLocal(clientX, clientY)
      if (!hit) return

      if (pointerDownBlankRef.current && !isDragPlantingRef.current) {
        const down = pointerDownBlankRef.current
        if (Math.hypot(clientX - down.x, clientY - down.y) > 8) {
          isDragPlantingRef.current = true
          didDragPlantRef.current = true
          dragSeedRef.current = activeSeed
          plantPlot(down.idx, activeSeed)
          setPickerPlotIdx(null)
        }
      }

      if (isDragPlantingRef.current) {
        const currentPlots = plotsRef.current
        for (let i = 0; i < currentPlots.length; i++) {
          const p = currentPlots[i]
          if (p.stage === 'blank' && Math.abs(hit.x - p.x) < 0.68 && Math.abs(hit.z - p.z) < 0.72) {
            plantPlot(i, dragSeedRef.current)
          }
        }
      }

      if (isCarryingJugRef.current) {
        jugTargetLocalRef.current.x = hit.x
        jugTargetLocalRef.current.z = hit.z
        jugTargetLocalRef.current.hasHit = true
        const currentPlots = plotsRef.current
        for (let i = 0; i < currentPlots.length; i++) {
          const p = currentPlots[i]
          if (
            p.stage === 'planted' &&
            !p.watered &&
            Math.abs(hit.x - p.x) < 0.68 &&
            Math.abs(hit.z - p.z) < 0.72
          ) {
            waterPlot(i, false)
          }
        }
      }
    }

    const onPointerMove = (e) => {
      handleMoveClient(e.clientX, e.clientY)
    }

    const onTouchMove = (e) => {
      if (!isDragPlantingRef.current && !isCarryingJugRef.current) return
      if (e.touches && e.touches.length > 0) {
        e.preventDefault()
        handleMoveClient(e.touches[0].clientX, e.touches[0].clientY)
      }
    }

    const onPointerUp = (e) => {
      isDragPlantingRef.current = false
      pointerDownBlankRef.current = null

      const jugDown = jugPointerDownRef.current
      if (jugDown) {
        const cx = e.clientX ?? e.changedTouches?.[0]?.clientX ?? jugDown.x
        const cy = e.clientY ?? e.changedTouches?.[0]?.clientY ?? jugDown.y
        const dist = Math.hypot(cx - jugDown.x, cy - jugDown.y)
        if (jugDown.wasCarrying || dist > 8) {
          setIsCarryingJug(false)
        }
        jugPointerDownRef.current = null
      }
    }

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setPickerPlotIdx(null)
        setIsCarryingJug(false)
        isDragPlantingRef.current = false
        pointerDownBlankRef.current = null
        jugPointerDownRef.current = null
      }
    }

    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('touchmove', onTouchMove, { passive: false })
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('touchend', onPointerUp)
    window.addEventListener('pointercancel', onPointerUp)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('touchmove', onTouchMove)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('touchend', onPointerUp)
      window.removeEventListener('pointercancel', onPointerUp)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [activeSeed, plantPlot, projectPointerToLocal, waterPlot])

  // Listen for `[E]` farm-interact event dispatched by WorldInteractions
  useEffect(() => {
    const onFarmInteract = (e) => {
      const playerPos = e?.detail?.playerPos
      const currentPlots = plotsRef.current

      // Convert world playerPos to approximate local coords if rootRef is available
      let localX = 0
      let localZ = 1.65
      if (playerPos && rootRef.current) {
        localX = playerPos.x - rootRef.current.position.x
        localZ = playerPos.z - rootRef.current.position.z
      }

      // Find nearest actionable plot (grown, unwatered planted, or blank)
      let bestIdx = -1
      let bestDist = Infinity
      for (let i = 0; i < currentPlots.length; i++) {
        const p = currentPlots[i]
        const actionable = p.stage === 'grown' || p.stage === 'blank' || (p.stage === 'planted' && !p.watered)
        if (!actionable) continue
        const c = PLOT_COORDS[i]
        const d = Math.hypot(c.x - localX, c.z - localZ)
        if (d < bestDist) {
          bestDist = d
          bestIdx = i
        }
      }

      if (bestIdx !== -1) {
        interactPlot(bestIdx, { isKeyboardFallback: true })
      }
    }

    window.addEventListener('farm-interact', onFarmInteract)
    return () => window.removeEventListener('farm-interact', onFarmInteract)
  }, [interactPlot])

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05)
    const t = state.clock.getElapsedTime() + phaseOffset

    // 0. Ground-plane raycast for lifted watering jug & drag-to-plant (zero allocations)
    if ((isCarryingJugRef.current || isDragPlantingRef.current) && rootRef.current) {
      _planeNormal.set(0, 1, 0).transformDirection(rootRef.current.matrixWorld)
      _planePoint.setFromMatrixPosition(rootRef.current.matrixWorld)
      _groundPlane.setFromNormalAndCoplanarPoint(_planeNormal, _planePoint)
      state.raycaster.setFromCamera(state.pointer, state.camera)
      if (state.raycaster.ray.intersectPlane(_groundPlane, _hitWorld)) {
        _hitLocal.copy(_hitWorld)
        rootRef.current.worldToLocal(_hitLocal)
        const hx = Math.max(-3.8, Math.min(3.8, _hitLocal.x))
        const hz = Math.max(-3.5, Math.min(3.5, _hitLocal.z))

        if (isCarryingJugRef.current) {
          jugTargetLocalRef.current.x = hx
          jugTargetLocalRef.current.z = hz
          jugTargetLocalRef.current.hasHit = true
          for (let i = 0; i < PLOT_COORDS.length; i++) {
            const c = PLOT_COORDS[i]
            if (Math.abs(hx - c.x) < 0.52 && Math.abs(hz - c.z) < 0.6) {
              const p = plotsRef.current[i]
              if (p && p.stage === 'planted' && !p.watered) {
                waterPlot(i, false)
              }
            }
          }
        }

        if (isDragPlantingRef.current) {
          for (let i = 0; i < PLOT_COORDS.length; i++) {
            const c = PLOT_COORDS[i]
            if (Math.abs(hx - c.x) < 0.5 && Math.abs(hz - c.z) < 0.6) {
              const p = plotsRef.current[i]
              if (p && p.stage === 'blank') {
                plantPlot(i, dragSeedRef.current)
              }
            }
          }
        }
      }
    }

    // 1. Growth progression (5.0s total when watered) & sprout/puff/crop animations
    const currentPlots = plotsRef.current
    let maturedIndices = null

    for (let i = 0; i < currentPlots.length; i++) {
      const plot = currentPlots[i]
      const rt = runtimeRef.current[i]

      if (plot.stage === 'planted') {
        const speed = plot.watered ? 0.2 : 0.08 // 5.0s total when watered
        rt.growthProgress = Math.min(1, rt.growthProgress + speed * dt)

        if (rt.plantAnim > 0) {
          rt.plantAnim = Math.max(0, rt.plantAnim - dt * 2.2)
        }

        const sproutEl = sproutRefs.current[i]
        if (sproutEl) {
          const baseScale = 0.55 + rt.growthProgress * 0.6
          const popBonus = rt.plantAnim > 0 ? Math.sin(rt.plantAnim * Math.PI) * 0.28 : 0
          sproutEl.scale.setScalar(baseScale + popBonus)
        }

        const puffEl = puffGroupRefs.current[i]
        if (puffEl) {
          if (rt.plantAnim > 0) {
            puffEl.visible = true
            const spread = 1 + (1 - rt.plantAnim) * 0.85
            puffEl.position.y = 0.14 + (1 - rt.plantAnim) * 0.12
            puffEl.scale.set(spread, Math.sin(rt.plantAnim * Math.PI), spread)
          } else {
            puffEl.visible = false
          }
        }

        if (rt.growthProgress >= 1) {
          if (!maturedIndices) maturedIndices = []
          maturedIndices.push(i)
          rt.matureAnim = 1.0
        }
      } else {
        const puffEl = puffGroupRefs.current[i]
        if (puffEl && puffEl.visible) puffEl.visible = false

        // Subtle local breeze sway on grown crops ONLY (soil beds stay static at y = 0)
        if (plot.stage === 'grown') {
          const grownEl = grownCropRefs.current[i]
          if (grownEl) {
            grownEl.rotation.z = Math.sin(t * 1.45 + i * 0.6) * 0.022
          }
        }
      }
    }

    if (maturedIndices) {
      setPlots((prev) => {
        const next = [...prev]
        for (let k = 0; k < maturedIndices.length; k++) {
          const idx = maturedIndices[k]
          if (next[idx].stage === 'planted') {
            next[idx] = { ...next[idx], stage: 'grown', growthProgress: 1 }
          }
        }
        return next
      })
    }

    // 2. Wooden Watering Jug lift/drag/pour animation + falling droplets (zero allocations)
    const wa = waterAnimRef.current
    const canEl = wateringCanRef.current
    if (canEl) {
      if (isCarryingJugRef.current) {
        const jt = jugTargetLocalRef.current
        const tx = jt.hasHit ? jt.x - 0.35 : WATERING_CAN_HOME[0]
        const tz = jt.hasHit ? jt.z : WATERING_CAN_HOME[2]
        const alpha = 1 - Math.exp(-16 * dt)
        canEl.position.x += (tx - canEl.position.x) * alpha
        canEl.position.y += (0.68 - canEl.position.y) * alpha
        canEl.position.z += (tz - canEl.position.z) * alpha
        canEl.rotation.x += (0 - canEl.rotation.x) * alpha
        canEl.rotation.y += (0 - canEl.rotation.y) * alpha
        canEl.rotation.z += (-0.62 - canEl.rotation.z) * alpha

        for (let d = 0; d < 8; d++) {
          const drop = dropletRefs.current[d]
          if (!drop) continue
          const phase = (t * 2.2 + d * 0.125) % 1
          drop.visible = true
          drop.position.set(0.32 + phase * 0.18, 0.28 - phase * 0.45, ((d % 3) - 1) * 0.04)
          drop.scale.setScalar(1 - phase * 0.45)
        }
      } else if (wa.active) {
        wa.age += dt
        const p = Math.min(1, wa.age / wa.duration)
        const arcLift = Math.sin(p * Math.PI)
        const moveMix = Math.sin(Math.min(1, p * 1.15) * Math.PI)
        canEl.position.set(
          WATERING_CAN_HOME[0] + (wa.targetX - 0.38 - WATERING_CAN_HOME[0]) * moveMix,
          arcLift * 0.65,
          WATERING_CAN_HOME[2] + (wa.targetZ - WATERING_CAN_HOME[2]) * moveMix
        )
        canEl.rotation.set(0, -0.35 * (1 - moveMix), -0.62 * arcLift)

        // Animate 8 water droplets pouring from spout
        for (let d = 0; d < 8; d++) {
          const drop = dropletRefs.current[d]
          if (!drop) continue
          const phase = (p * 2.5 + d * 0.125) % 1
          drop.visible = p > 0.15 && p < 0.85
          drop.position.set(0.32 + phase * 0.18, 0.28 - phase * 0.42, ((d % 3) - 1) * 0.04)
          drop.scale.setScalar(1 - phase * 0.45)
        }

        if (wa.age >= wa.duration) {
          wa.active = false
        }
      } else {
        const alpha = 1 - Math.exp(-12 * dt)
        canEl.position.x += (WATERING_CAN_HOME[0] - canEl.position.x) * alpha
        canEl.position.y += (WATERING_CAN_HOME[1] - canEl.position.y) * alpha
        canEl.position.z += (WATERING_CAN_HOME[2] - canEl.position.z) * alpha
        canEl.rotation.x += (0 - canEl.rotation.x) * alpha
        canEl.rotation.y += (-0.55 - canEl.rotation.y) * alpha
        canEl.rotation.z += (0 - canEl.rotation.z) * alpha
        for (let d = 0; d < 8; d++) {
          const drop = dropletRefs.current[d]
          if (drop && drop.visible) drop.visible = false
        }
      }
    }

    // 3. Harvest pop-out arcs toward basket + sparkle particles (zero allocations)
    const arcs = harvestArcsRef.current
    for (let i = 0; i < arcs.length; i++) {
      const arc = arcs[i]
      const mesh = harvestArcRefs.current[i]
      if (!mesh) continue
      if (!arc.active) {
        if (mesh.visible) mesh.visible = false
        continue
      }
      arc.age += dt
      const p = Math.min(1, arc.age / arc.duration)
      mesh.visible = true
      const x = arc.startX + (HARVEST_BASKET_POS[0] - arc.startX) * p
      const z = arc.startZ + (HARVEST_BASKET_POS[2] - arc.startZ) * p
      const y = 0.25 + Math.sin(p * Math.PI) * 1.15 + p * 0.18
      mesh.position.set(x, y, z)
      mesh.rotation.y += dt * 7.5
      mesh.scale.setScalar(0.85 * (1 - p * 0.45))

      const sparkles = sparkleRefs.current[i]
      if (sparkles) {
        const burst = Math.sin(p * Math.PI)
        for (let s = 0; s < SPARKLE_DIRS.length; s++) {
          const sp = sparkles[s]
          if (!sp) continue
          const dir = SPARKLE_DIRS[s]
          sp.position.set(dir[0] * p * 1.5, dir[1] * p * 1.5, dir[2] * p * 1.5)
          sp.scale.setScalar(Math.max(0.001, burst * 1.1))
          sp.rotation.y += dt * 9
          sp.rotation.x += dt * 6
        }
      }

      if (arc.age >= arc.duration) {
        arc.active = false
        mesh.visible = false
      }
    }
  })

  return (
    <group ref={rootRef} {...props}>
      {/* Enlarged ~8.0m x 7.4m meadow turf pad */}
      <mesh
        position={[0, 0.015, 0]}
        receiveShadow
        material={mats.grass}
        onClick={(e) => {
          if (pickerPlotIdx !== null) {
            e.stopPropagation()
            setPickerPlotIdx(null)
          }
          if (isCarryingJugRef.current) {
            e.stopPropagation()
            setIsCarryingJug(false)
          }
        }}
      >
        <boxGeometry args={[8.4, 0.03, 7.8]} />
      </mesh>

      {/* Wildflower accents along front border */}
      {[
        [-3.25, 3.85, true],
        [-2.95, 3.78, false],
        [1.45, 3.82, true],
        [3.35, 3.76, false],
        [3.65, 3.45, true],
      ].map(([fx, fz, isYellow], idx) => (
        <mesh
          key={idx}
          position={[fx, 0.05, fz]}
          material={isYellow ? mats.flowerYellow : mats.flowerPink}
        >
          <sphereGeometry args={[0.045, 6, 5]} />
        </mesh>
      ))}

      {/* Wooden perimeter fence with open front gate & rustic archway */}
      {fenceSegments.posts.map((pos, idx) => (
        <FencePost
          key={idx}
          position={pos}
          height={Math.abs(pos[0]) === 1.0 && pos[2] > 3 ? 2.15 : 0.82}
          mats={mats}
        />
      ))}
      <group position={[0, 2.08, 3.8]}>
        <mesh castShadow receiveShadow material={mats.woodMid}>
          <boxGeometry args={[2.32, 0.11, 0.13]} />
        </mesh>
        <mesh position={[0, -0.14, 0.02]} castShadow material={mats.woodLight}>
          <boxGeometry args={[0.88, 0.2, 0.05]} />
        </mesh>
      </group>
      {fenceSegments.rails.map(([start, end], idx) => (
        <FenceRail key={idx} start={start} end={end} mats={mats} />
      ))}

      {/* 12 static, grounded interactive soil plots (3x4 neat rows, y = 0) */}
      <group>
        {PLOT_COORDS.map((coord, idx) => {
          const plot = plots[idx]
          const soilMat = plot.watered ? mats.soilWet : mats.soil
          const furrowMat = plot.watered ? mats.soilWetFurrow : mats.soilFurrow
          const showPicker = pickerPlotIdx === idx && plot.stage === 'blank'

          return (
            <group
              key={coord.id}
              position={[coord.x, 0, coord.z]}
              onPointerDown={(e) => {
                e.stopPropagation()
                if (isCarryingJugRef.current) return
                if (plot.stage === 'blank') {
                  pointerDownBlankRef.current = { idx, x: e.clientX, y: e.clientY }
                  didDragPlantRef.current = false
                }
              }}
              onPointerEnter={(e) => {
                e.stopPropagation()
                if (isCarryingJugRef.current) {
                  if (plot.stage === 'planted' && !plot.watered) {
                    waterPlot(idx, false)
                  }
                  return
                }
                if (isDragPlantingRef.current && plot.stage === 'blank') {
                  plantPlot(idx, dragSeedRef.current)
                  return
                }
                const down = pointerDownBlankRef.current
                if (down && down.idx !== idx && plot.stage === 'blank') {
                  isDragPlantingRef.current = true
                  didDragPlantRef.current = true
                  dragSeedRef.current = activeSeed
                  setPickerPlotIdx(null)
                  plantPlot(down.idx, activeSeed)
                  plantPlot(idx, activeSeed)
                }
              }}
              onPointerMove={(e) => {
                if (isCarryingJugRef.current || isDragPlantingRef.current) return
                const down = pointerDownBlankRef.current
                if (down && plot.stage === 'blank') {
                  const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y)
                  if (moved > 6) {
                    isDragPlantingRef.current = true
                    didDragPlantRef.current = true
                    dragSeedRef.current = activeSeed
                    setPickerPlotIdx(null)
                    plantPlot(down.idx, activeSeed)
                    plantPlot(idx, activeSeed)
                  }
                }
              }}
              onClick={(e) => {
                e.stopPropagation()
                if (isCarryingJugRef.current) {
                  setIsCarryingJug(false)
                  return
                }
                if (didDragPlantRef.current) {
                  didDragPlantRef.current = false
                  return
                }
                interactPlot(idx)
              }}
              onPointerOver={(e) => {
                e.stopPropagation()
                setPointerCursor(true)
              }}
              onPointerOut={() => setPointerCursor(false)}
            >
              {/* Timber edging frame */}
              <mesh position={[0, 0.045, 0]} receiveShadow castShadow material={mats.woodDark}>
                <boxGeometry args={[0.96, 0.08, 1.16]} />
              </mesh>
              {/* Main tilled soil bed */}
              <mesh position={[0, 0.065, 0]} receiveShadow castShadow material={soilMat}>
                <boxGeometry args={[0.86, 0.08, 1.06]} />
              </mesh>
              {/* 3 rounded furrow ridges */}
              {[-0.24, 0, 0.24].map((rx, rIdx) => (
                <mesh
                  key={rIdx}
                  position={[rx, 0.1, 0]}
                  rotation={[Math.PI / 2, 0, 0]}
                  scale={[1, 1, 0.48]}
                  receiveShadow
                  material={rIdx === 1 ? soilMat : furrowMat}
                >
                  <cylinderGeometry args={[0.085, 0.095, 0.92, 8]} />
                </mesh>
              ))}

              {/* Crisp glowing white/gold selection border outline around clicked blank plot */}
              {showPicker && (
                <group position={[0, 0.094, 0]}>
                  {/* Outer warm gold glow frame */}
                  <mesh position={[0, 0, -0.61]} material={mats.selectionGold}>
                    <boxGeometry args={[1.08, 0.022, 0.036]} />
                  </mesh>
                  <mesh position={[0, 0, 0.61]} material={mats.selectionGold}>
                    <boxGeometry args={[1.08, 0.022, 0.036]} />
                  </mesh>
                  <mesh position={[-0.52, 0, 0]} material={mats.selectionGold}>
                    <boxGeometry args={[0.036, 0.022, 1.25]} />
                  </mesh>
                  <mesh position={[0.52, 0, 0]} material={mats.selectionGold}>
                    <boxGeometry args={[0.036, 0.022, 1.25]} />
                  </mesh>

                  {/* Inner crisp white highlight frame */}
                  <mesh position={[0, 0.008, -0.58]} material={mats.selectionWhite}>
                    <boxGeometry args={[1.01, 0.016, 0.018]} />
                  </mesh>
                  <mesh position={[0, 0.008, 0.58]} material={mats.selectionWhite}>
                    <boxGeometry args={[1.01, 0.016, 0.018]} />
                  </mesh>
                  <mesh position={[-0.495, 0.008, 0]} material={mats.selectionWhite}>
                    <boxGeometry args={[0.018, 0.016, 1.18]} />
                  </mesh>
                  <mesh position={[0.495, 0.008, 0]} material={mats.selectionWhite}>
                    <boxGeometry args={[0.018, 0.016, 1.18]} />
                  </mesh>
                </group>
              )}

              {/* Hay-Day style translucent blurred arc pop-up (icon + storage count only) */}
              {showPicker && (
                <Html position={[0, 0.85, 0]} center distanceFactor={9} zIndexRange={[30, 0]}>
                  <div
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => e.stopPropagation()}
                    style={{
                      position: 'relative',
                      width: '212px',
                      height: '108px',
                      borderRadius: '106px 106px 34px 34px',
                      background: 'rgba(255, 250, 236, 0.56)',
                      backdropFilter: 'blur(12px)',
                      WebkitBackdropFilter: 'blur(12px)',
                      border: '1.5px solid rgba(217, 155, 56, 0.78)',
                      boxShadow: '0 10px 28px rgba(42, 26, 8, 0.24), inset 0 1px 0 rgba(255, 255, 255, 0.7)',
                      pointerEvents: 'none',
                      userSelect: 'none',
                    }}
                  >
                    {CROP_TYPES.map((type, cIdx) => {
                      const arcPos =
                        cIdx === 0
                          ? { left: '16px', top: '34px', rotate: '-8deg' }
                          : cIdx === 1
                            ? { left: '78px', top: '10px', rotate: '0deg' }
                            : { left: '140px', top: '34px', rotate: '8deg' }
                      const storageCount = cropCounts[type].harvested

                      return (
                        <button
                          key={type}
                          type="button"
                          title={`Plant ${CROP_META[type].label}`}
                          onPointerDown={(e) => {
                            e.stopPropagation()
                            startDragPlantFromPicker(type, idx, e)
                          }}
                          onClick={(e) => {
                            e.stopPropagation()
                            handleSelectSeed(type)
                            plantPlot(idx, type)
                            setPickerPlotIdx(null)
                          }}
                          style={{
                            position: 'absolute',
                            left: arcPos.left,
                            top: arcPos.top,
                            width: '56px',
                            height: '56px',
                            borderRadius: '999px',
                            background: 'linear-gradient(180deg, rgba(255, 253, 247, 0.94) 0%, rgba(246, 226, 179, 0.92) 100%)',
                            border: '2px solid #D99B38',
                            boxShadow: '0 4px 12px rgba(62, 38, 12, 0.22)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            transform: `rotate(${arcPos.rotate})`,
                            cursor: 'grab',
                            pointerEvents: 'auto',
                            touchAction: 'none',
                            padding: 0,
                          }}
                        >
                          <CropPickerIcon type={type} size={30} />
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
                            {storageCount}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </Html>
              )}

              {/* Planting soil puff */}
              <group
                ref={(el) => {
                  puffGroupRefs.current[idx] = el
                }}
                position={[0, 0.14, 0]}
                visible={false}
              >
                {PUFF_OFFSETS.map(([px, pz], pIdx) => (
                  <mesh key={pIdx} position={[px, 0, pz]} material={mats.soilPuff}>
                    <sphereGeometry args={[0.048, 5, 4]} />
                  </mesh>
                ))}
              </group>

              {/* Stage 1: planted sprout */}
              {plot.stage === 'planted' && (
                <group
                  ref={(el) => {
                    sproutRefs.current[idx] = el
                  }}
                  position={[0, 0.11, 0]}
                >
                  <SproutPlant position={[-0.12, 0, -0.14]} scale={0.95} mats={mats} />
                  <SproutPlant position={[0.12, 0, 0.14]} scale={0.9} mats={mats} />
                  <SproutPlant position={[0, 0, 0]} scale={1.05} mats={mats} />
                </group>
              )}

              {/* Stage 2: grown crop */}
              {plot.stage === 'grown' && (
                <group
                  ref={(el) => {
                    grownCropRefs.current[idx] = el
                  }}
                  position={[0, 0.11, 0]}
                >
                  {plot.cropType === 'wheat' && <WheatCrop mats={mats} />}
                  {plot.cropType === 'pumpkin' && (
                    <Pumpkin position={[0, 0, 0]} scale={1.15} rotationY={idx * 0.55} mats={mats} />
                  )}
                  {plot.cropType === 'carrot' && <CarrotCrop mats={mats} />}
                </group>
              )}
            </group>
          )
        })}
      </group>

      {/* Pre-allocated harvest pop-out arc meshes + sparkle particles */}
      {arcTypes.map((type, idx) => (
        <group
          key={`arc-${idx}`}
          ref={(el) => {
            harvestArcRefs.current[idx] = el
          }}
          visible={false}
        >
          {type === 'wheat' && (
            <mesh scale={[0.9, 1.5, 0.9]} material={mats.wheatGold}>
              <sphereGeometry args={[0.1, 7, 6]} />
            </mesh>
          )}
          {type === 'pumpkin' && <Pumpkin scale={0.7} mats={mats} />}
          {type === 'carrot' && (
            <mesh rotation={[Math.PI * 0.75, 0, 0]} material={mats.carrot}>
              <coneGeometry args={[0.065, 0.22, 7]} />
            </mesh>
          )}
          {SPARKLE_DIRS.map((_, sIdx) => (
            <mesh
              key={`sp-${sIdx}`}
              ref={(el) => {
                if (!sparkleRefs.current[idx]) sparkleRefs.current[idx] = []
                sparkleRefs.current[idx][sIdx] = el
              }}
              material={sIdx % 2 === 0 ? mats.flowerYellow : mats.waterDrop}
            >
              <octahedronGeometry args={[0.042, 0]} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Rustic tool shed facing the isometric camera */}
      <ToolShed position={[-2.75, 0, -2.45]} rotation={[0, -1.15, 0]} mats={mats} />

      {/* Interactive Seed Selection Rack */}
      <SeedSelectionRack selectedSeed={activeSeed} onSelectSeed={handleSelectSeed} mats={mats} />

      {/* Garden props: rake, shovel, animated wooden watering can, and harvest basket */}
      <GardenTools position={[-2.45, 0, 3.25]} mats={mats} />
      <WoodenWateringCan
        canRef={wateringCanRef}
        dropletRefs={dropletRefs}
        onPointerDown={handleWateringCanPointerDown}
        mats={mats}
      />
      <HarvestBasket position={HARVEST_BASKET_POS} mats={mats} />
    </group>
  )
}

export default CropFarmZone
