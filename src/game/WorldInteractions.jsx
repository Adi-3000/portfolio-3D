import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import * as THREE from 'three'
import { useWorld } from '../context/WorldContext.jsx'
import { PUPPY_WORLD_POS } from '../models/characters/CompanionsAndFauna.jsx'
import { playPuppyPet } from '../utils/soundEffects.js'

/**
 * Landmark definitions matching the island coordinate contract.
 * `anchor` is used for the floating world-space `<Html>` badge;
 * `bounds` (optional) handles rectangular pier proximity for `fishing`.
 */
const LANDMARKS = [
  {
    id: 'puppy',
    x: 0,
    y: 0,
    z: 0.5,
    radius: 2.4,
    badgePos: [0, 1.35, 0.5],
    primaryLabel: '[E] Pet Puppy',
  },
  {
    id: 'campfire',
    x: 0,
    y: 0,
    z: 0.5,
    radius: 2.5,
    badgePos: [0, 1.75, 0.5],
    primaryLabel: '[E] Sit by Campfire (About Me)',
  },
  {
    id: 'postbox',
    x: 3.4,
    y: 0,
    z: -1.6,
    radius: 2.0,
    badgePos: [3.4, 1.75, -1.6],
    primaryLabel: '[E] Messenger Postbox (Contact)',
  },
  {
    id: 'shrine',
    x: -13.0,
    y: 0.7,
    z: -12.5,
    radius: 3.5,
    badgePos: [-13.0, 3.7, -12.5],
    primaryLabel: '[E] Inspect Rune Shrine (Skills)',
  },
  {
    id: 'tower',
    x: 13.2,
    y: 2.6,
    z: -13.0,
    radius: 3.6,
    badgePos: [13.2, 5.8, -13.0],
    primaryLabel: '[E] Lookout Telescope (Experience)',
  },
  {
    id: 'cropfarm',
    x: -14.2,
    y: 0,
    z: 3.2,
    radius: 4.8,
    badgePos: [-14.2, 1.9, 3.2],
    primaryLabel: '[E] Tend / Plant / Water / Harvest Crops',
  },
  {
    id: 'chickenfarm',
    x: 13.8,
    y: 0,
    z: 1.4,
    radius: 4.4,
    badgePos: [13.8, 1.8, 1.4],
    primaryLabel: '[E] Collect Eggs',
  },
  {
    id: 'fishing',
    x: 7.5,
    y: 0,
    z: 13.6,
    radius: 3.0,
    bounds: { minX: 6.0, maxX: 9.6, minZ: 10.2, maxZ: 15.4 },
    badgePos: [7.5, 1.85, 13.6],
    primaryLabel: '[E] Cast Line (Fish Projects)',
    secondaryLabel: '[F] Dive Explore',
  },
]

const LANDMARK_BY_ID = Object.fromEntries(LANDMARKS.map((lm) => [lm.id, lm]))

function createHeartGeometry() {
  const shape = new THREE.Shape()
  shape.moveTo(0, 0.04)
  shape.bezierCurveTo(0, 0.1, -0.09, 0.1, -0.09, 0.03)
  shape.bezierCurveTo(-0.09, -0.03, 0, -0.07, 0, -0.11)
  shape.bezierCurveTo(0, -0.07, 0.09, -0.03, 0.09, 0.03)
  shape.bezierCurveTo(0.09, 0.1, 0, 0.1, 0, 0.04)
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: 0.035,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.01,
    bevelSegments: 2,
  })
  geom.center()
  return geom
}

function createParticlePool(count) {
  const pool = []
  for (let i = 0; i < count; i++) {
    pool.push({
      active: false,
      age: 0,
      maxAge: 1,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      rotSpeed: 0,
      baseScale: 1,
    })
  }
  return pool
}

/**
 * Handles proximity detection for all island landmarks, floating world-space
 * interaction prompts, keyboard/HUD triggers, and zero-allocation 3D particle bursts.
 */
export function WorldInteractions({ onPettingChange }) {
  const {
    playerPosRef,
    nearbyZone,
    setNearbyZone,
    activePanel,
    openPanel,
    playerMode,
    setPlayerMode,
    incrementPets,
    incrementCrops,
    setDiveDepth,
    diveDepthRef,
    interactCallbackRef,
  } = useWorld()

  const lastZoneRef = useRef(null)
  const petTimeoutRef = useRef(null)
  const badgeGroupRef = useRef(null)

  // Pre-allocated particle pools & mesh refs (zero allocations in useFrame)
  const heartPool = useMemo(() => createParticlePool(10), [])
  const cropPool = useMemo(() => createParticlePool(14), [])
  const eggPool = useMemo(() => createParticlePool(14), [])
  const splashPool = useMemo(() => createParticlePool(12), [])
  const splashRingState = useRef({ active: false, age: 0, maxAge: 1.0 })

  const heartMeshRefs = useRef([])
  const cropMeshRefs = useRef([])
  const eggMeshRefs = useRef([])
  const splashDropRefs = useRef([])
  const splashRingRef = useRef(null)
  const splashRingMatRef = useRef(null)

  const heartGeom = useMemo(() => createHeartGeometry(), [])
  const sparkleGeom = useMemo(() => new THREE.OctahedronGeometry(0.08, 0), [])
  const featherGeom = useMemo(() => new THREE.BoxGeometry(0.06, 0.02, 0.12), [])
  const dropGeom = useMemo(() => new THREE.SphereGeometry(0.055, 8, 6), [])

  useEffect(() => {
    return () => {
      if (petTimeoutRef.current) clearTimeout(petTimeoutRef.current)
      heartGeom.dispose()
      sparkleGeom.dispose()
      featherGeom.dispose()
      dropGeom.dispose()
    }
  }, [heartGeom, sparkleGeom, featherGeom, dropGeom])

  const triggerBurst = useCallback((pool, originX, originY, originZ, speedY, spreadXZ, maxAge) => {
    for (let i = 0; i < pool.length; i++) {
      const p = pool[i]
      const angle = (i / pool.length) * Math.PI * 2 + (Math.random() - 0.5) * 0.4
      const radial = (0.35 + Math.random() * 0.65) * spreadXZ
      p.active = true
      p.age = 0
      p.maxAge = maxAge * (0.8 + Math.random() * 0.35)
      p.x = originX + Math.cos(angle) * 0.25
      p.y = originY + Math.random() * 0.25
      p.z = originZ + Math.sin(angle) * 0.25
      p.vx = Math.cos(angle) * radial
      p.vy = speedY * (0.75 + Math.random() * 0.55)
      p.vz = Math.sin(angle) * radial
      p.rotSpeed = (Math.random() - 0.5) * 6.0
      p.baseScale = 0.75 + Math.random() * 0.5
    }
  }, [])

  const enterDiveMode = useCallback(() => {
    diveDepthRef.current = 0
    setDiveDepth(0)
    setPlayerMode('diving')
  }, [diveDepthRef, setDiveDepth, setPlayerMode])

  const handlePrimaryInteract = useCallback(() => {
    if (activePanel || playerMode === 'diving') return
    const zoneId = lastZoneRef.current
    if (!zoneId) return

    switch (zoneId) {
      case 'puppy': {
        onPettingChange?.(true)
        if (petTimeoutRef.current) clearTimeout(petTimeoutRef.current)
        petTimeoutRef.current = setTimeout(() => {
          onPettingChange?.(false)
        }, 1600)
        triggerBurst(
          heartPool,
          PUPPY_WORLD_POS.x,
          PUPPY_WORLD_POS.y + 0.55,
          PUPPY_WORLD_POS.z,
          1.25,
          0.65,
          1.35
        )
        incrementPets()
        playPuppyPet()
        break
      }
      case 'campfire': {
        setPlayerMode('sitting')
        openPanel('about')
        break
      }
      case 'postbox': {
        openPanel('contact')
        break
      }
      case 'shrine': {
        openPanel('skills')
        break
      }
      case 'tower': {
        openPanel('experience')
        break
      }
      case 'cropfarm': {
        triggerBurst(cropPool, -14.2, 0.35, 3.2, 1.9, 1.4, 1.05)
        const pos = playerPosRef.current
        window.dispatchEvent(
          new CustomEvent('farm-interact', {
            detail: { playerPos: { x: pos.x, y: pos.y, z: pos.z } },
          })
        )
        break
      }
      case 'chickenfarm': {
        triggerBurst(eggPool, 13.8, 0.35, 1.4, 1.8, 1.35, 1.05)
        window.dispatchEvent(new CustomEvent('chicken-interact'))
        break
      }
      case 'fishing': {
        window.dispatchEvent(new CustomEvent('start-fishing'))
        break
      }
      default:
        break
    }
  }, [
    activePanel,
    playerMode,
    onPettingChange,
    triggerBurst,
    heartPool,
    cropPool,
    eggPool,
    incrementPets,
    setPlayerMode,
    openPanel,
    playerPosRef,
  ])

  // Increment crop counter & burst sparkles when CropFarmZone harvests a crop
  useEffect(() => {
    const onCropHarvested = () => {
      triggerBurst(cropPool, -14.2, 0.35, 3.2, 1.9, 1.4, 1.05)
      incrementCrops()
    }
    window.addEventListener('crop-harvested', onCropHarvested)
    return () => window.removeEventListener('crop-harvested', onCropHarvested)
  }, [cropPool, triggerBurst, incrementCrops])

  // Burst feathers when ChickenFarmZone collects an egg (incrementEggs handled via onCollectEgg prop)
  useEffect(() => {
    const onEggCollected = () => {
      triggerBurst(eggPool, 14.2, 0.35, 2.8, 1.8, 1.35, 1.05)
    }
    window.addEventListener('egg-collected', onEggCollected)
    return () => window.removeEventListener('egg-collected', onEggCollected)
  }, [eggPool, triggerBurst])

  // Register HUD action callback
  useEffect(() => {
    interactCallbackRef.current = handlePrimaryInteract
    return () => {
      interactCallbackRef.current = null
    }
  }, [interactCallbackRef, handlePrimaryInteract])

  // Bind E and F keys when no modal/panel is open
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.repeat) return
      const tag = e.target?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if (activePanel || playerMode === 'diving') return

      const key = e.key.toLowerCase()
      if (key === 'e') {
        handlePrimaryInteract()
      } else if (key === 'f' && lastZoneRef.current === 'fishing') {
        enterDiveMode()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [activePanel, playerMode, handlePrimaryInteract, enterDiveMode])

  // Per-frame proximity check & zero-allocation particle updates
  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05)
    const pos = playerPosRef.current

    // 1. Landmark proximity check (never call setNearbyZone unless ID actually changed)
    let nextZone = null
    if (playerMode !== 'diving') {
      let bestScore = Infinity
      for (let i = 0; i < LANDMARKS.length; i++) {
        const lm = LANDMARKS[i]
        let dist
        if (lm.id === 'puppy') {
          dist = Math.hypot(pos.x - PUPPY_WORLD_POS.x, pos.z - PUPPY_WORLD_POS.z)
        } else if (lm.bounds) {
          const cx = THREE.MathUtils.clamp(pos.x, lm.bounds.minX, lm.bounds.maxX)
          const cz = THREE.MathUtils.clamp(pos.z, lm.bounds.minZ, lm.bounds.maxZ)
          const boxDist = Math.hypot(pos.x - cx, pos.z - cz)
          const centerDist = Math.hypot(pos.x - lm.x, pos.z - lm.z)
          dist = Math.min(boxDist, centerDist)
        } else {
          dist = Math.hypot(pos.x - lm.x, pos.z - lm.z)
        }

        if (dist <= lm.radius) {
          const score = dist / lm.radius
          if (score < bestScore) {
            bestScore = score
            nextZone = lm.id
          }
        }
      }
    }

    if (nextZone !== lastZoneRef.current) {
      lastZoneRef.current = nextZone
      setNearbyZone(nextZone)
    }

    // Keep floating interaction badge anchored to live puppy world position when active
    if (badgeGroupRef.current && lastZoneRef.current) {
      if (lastZoneRef.current === 'puppy') {
        badgeGroupRef.current.position.set(
          PUPPY_WORLD_POS.x,
          PUPPY_WORLD_POS.y + 1.15,
          PUPPY_WORLD_POS.z
        )
      } else {
        const lm = LANDMARK_BY_ID[lastZoneRef.current]
        if (lm) {
          badgeGroupRef.current.position.set(lm.badgePos[0], lm.badgePos[1], lm.badgePos[2])
        }
      }
    }

    // 2. Update 3D particle bursts (zero allocations)
    updateParticlePool(heartPool, heartMeshRefs.current, dt, -0.35)
    updateParticlePool(cropPool, cropMeshRefs.current, dt, -3.2)
    updateParticlePool(eggPool, eggMeshRefs.current, dt, -3.0)
    updateParticlePool(splashPool, splashDropRefs.current, dt, -5.2)

    // 3. Update fishing splash ring
    const ringState = splashRingState.current
    if (ringState.active && splashRingRef.current && splashRingMatRef.current) {
      ringState.age += dt
      const progress = ringState.age / ringState.maxAge
      if (progress >= 1) {
        ringState.active = false
        splashRingRef.current.visible = false
      } else {
        splashRingRef.current.visible = true
        const scale = 0.4 + progress * 2.2
        splashRingRef.current.scale.set(scale, scale, 1)
        splashRingMatRef.current.opacity = (1 - progress) * 0.85
      }
    }
  })

  const activeLandmark = nearbyZone ? LANDMARK_BY_ID[nearbyZone] : null

  return (
    <group>
      {/* Floating world-space interaction prompt */}
      {activeLandmark && !activePanel && playerMode !== 'diving' && (
        <group
          ref={badgeGroupRef}
          position={
            activeLandmark.id === 'puppy'
              ? [PUPPY_WORLD_POS.x, PUPPY_WORLD_POS.y + 1.15, PUPPY_WORLD_POS.z]
              : activeLandmark.badgePos
          }
        >
          <Html center distanceFactor={11} zIndexRange={[20, 0]}>
            <div
              style={{
                pointerEvents: 'none',
                userSelect: 'none',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '6px',
                whiteSpace: 'nowrap',
              }}
            >
              <div
                style={{
                  backgroundColor: 'rgba(251, 244, 228, 0.88)',
                  backdropFilter: 'blur(8px)',
                  WebkitBackdropFilter: 'blur(8px)',
                  border: '1.5px solid #E8B84B',
                  borderRadius: '999px',
                  padding: '6px 14px',
                  color: '#223038',
                  fontSize: '12px',
                  fontWeight: 700,
                  letterSpacing: '0.02em',
                  boxShadow: '0 6px 18px rgba(34, 48, 56, 0.24)',
                  whiteSpace: 'nowrap',
                }}
              >
                {activeLandmark.primaryLabel}
              </div>
              {activeLandmark.secondaryLabel && (
                <div
                  style={{
                    backgroundColor: 'rgba(34, 48, 56, 0.88)',
                    backdropFilter: 'blur(8px)',
                    WebkitBackdropFilter: 'blur(8px)',
                    border: '1.5px solid #2CC8DB',
                    borderRadius: '999px',
                    padding: '4px 12px',
                    color: '#FBF4E4',
                    fontSize: '11px',
                    fontWeight: 700,
                    boxShadow: '0 4px 14px rgba(10, 20, 26, 0.28)',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {activeLandmark.secondaryLabel}
                </div>
              )}
            </div>
          </Html>
        </group>
      )}

      {/* Puppy heart particles */}
      {heartPool.map((_, idx) => (
        <mesh
          key={`heart-${idx}`}
          ref={(el) => {
            heartMeshRefs.current[idx] = el
          }}
          geometry={heartGeom}
          visible={false}
        >
          <meshStandardMaterial color="#FF6B8B" emissive="#FF476F" emissiveIntensity={0.65} roughness={0.35} />
        </mesh>
      ))}

      {/* Crop farm sparkle particles */}
      {cropPool.map((_, idx) => (
        <mesh
          key={`crop-${idx}`}
          ref={(el) => {
            cropMeshRefs.current[idx] = el
          }}
          geometry={sparkleGeom}
          visible={false}
        >
          <meshStandardMaterial
            color={idx % 2 === 0 ? '#FFE066' : '#7BC24B'}
            emissive={idx % 2 === 0 ? '#F59E0B' : '#4ADE80'}
            emissiveIntensity={0.85}
            roughness={0.25}
          />
        </mesh>
      ))}

      {/* Chicken farm feather/feed particles */}
      {eggPool.map((_, idx) => (
        <mesh
          key={`egg-${idx}`}
          ref={(el) => {
            eggMeshRefs.current[idx] = el
          }}
          geometry={featherGeom}
          visible={false}
        >
          <meshStandardMaterial
            color={idx % 2 === 0 ? '#FBF4E4' : '#F3B749'}
            emissive="#E8B84B"
            emissiveIntensity={0.35}
            roughness={0.45}
          />
        </mesh>
      ))}

      {/* Fishing splash ring & water droplets */}
      <mesh
        ref={splashRingRef}
        position={[8.4, -0.32, 16.5]}
        rotation={[-Math.PI / 2, 0, 0]}
        visible={false}
      >
        <ringGeometry args={[0.35, 0.5, 28]} />
        <meshBasicMaterial
          ref={splashRingMatRef}
          color="#CFFBFF"
          transparent
          opacity={0.8}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
      {splashPool.map((_, idx) => (
        <mesh
          key={`splash-${idx}`}
          ref={(el) => {
            splashDropRefs.current[idx] = el
          }}
          geometry={dropGeom}
          visible={false}
        >
          <meshStandardMaterial color="#9FF8FF" emissive="#2CC8DB" emissiveIntensity={0.5} roughness={0.15} />
        </mesh>
      ))}
    </group>
  )
}

function updateParticlePool(pool, meshRefs, dt, gravity) {
  for (let i = 0; i < pool.length; i++) {
    const p = pool[i]
    const mesh = meshRefs[i]
    if (!mesh) continue
    if (!p.active) {
      if (mesh.visible) mesh.visible = false
      continue
    }

    p.age += dt
    if (p.age >= p.maxAge) {
      p.active = false
      mesh.visible = false
      continue
    }

    p.vy += gravity * dt
    p.x += p.vx * dt
    p.y += p.vy * dt
    p.z += p.vz * dt

    const life = p.age / p.maxAge
    const scale = p.baseScale * Math.sin(Math.min(1, life) * Math.PI)

    mesh.visible = true
    mesh.position.set(p.x, p.y, p.z)
    mesh.rotation.y += p.rotSpeed * dt
    mesh.scale.setScalar(Math.max(0.01, scale))
  }
}

export default WorldInteractions
