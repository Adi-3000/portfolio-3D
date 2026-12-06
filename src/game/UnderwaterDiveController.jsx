import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import * as THREE from 'three'
import { useWorld } from '../context/WorldContext.jsx'
import { PROJECTS } from '../data/portfolioData.js'
import { ExplorerHero } from '../models/characters/ExplorerHero.jsx'

const DIVE_MIN_X = 5.4
const DIVE_MAX_X = 11.6
const DIVE_MIN_Z = 12.8
const DIVE_MAX_Z = 18.6
const DIVE_START_X = 8.2
const DIVE_START_Z = 15.5
const SURFACE_Y = -1.1
const ABYSS_Y = -11.35

const PROJECT_SWIM_COORDS = [
  { dx: -1.8, dz: -0.6 },
  { dx: 2.4, dz: 0.4 },
  { dx: -2.4, dz: 1.5 },
  { dx: 2.8, dz: -1.4 },
  { dx: 0.4, dz: 0.8 },
]

function getProjectPos(project, index) {
  const offset = PROJECT_SWIM_COORDS[index % PROJECT_SWIM_COORDS.length]
  const y = THREE.MathUtils.lerp(SURFACE_Y - 0.6, ABYSS_Y + 0.5, project.depthLayer ?? 0.5)
  return [DIVE_START_X + offset.dx, y, DIVE_START_Z + offset.dz]
}

function findClosestProject3D(x, y, z) {
  let best = PROJECTS[0]
  let bestDist2 = Infinity
  for (let i = 0; i < PROJECTS.length; i++) {
    const [px, py, pz] = getProjectPos(PROJECTS[i], i)
    const d2 = (x - px) * (x - px) + (y - py) * (y - py) + (z - pz) * (z - pz)
    if (d2 < bestDist2) {
      bestDist2 = d2
      best = PROJECTS[i]
    }
  }
  return { project: best, dist: Math.sqrt(bestDist2) }
}

function JellyfishGuide({ color, accentColor, index }) {
  const jellyRef = useRef(null)
  const bellRef = useRef(null)
  const tentacleRefs = useRef([])

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime() + index * 1.7
    if (jellyRef.current) {
      jellyRef.current.position.y = 0.72 + Math.sin(t * 1.9) * 0.14
      jellyRef.current.position.x = 0.42 + Math.cos(t * 0.9) * 0.08
      jellyRef.current.rotation.z = Math.sin(t * 1.1) * 0.08
    }
    if (bellRef.current) {
      const pulse = Math.sin(t * 2.6)
      bellRef.current.scale.set(1 + pulse * 0.1, 1 - pulse * 0.12, 1 + pulse * 0.1)
    }
    for (let i = 0; i < 4; i++) {
      const tn = tentacleRefs.current[i]
      if (!tn) continue
      tn.rotation.x = Math.sin(t * 2.6 + i * 1.1) * 0.22
      tn.rotation.z = Math.cos(t * 2.2 + i * 1.4) * 0.18
    }
  })

  return (
    <group ref={jellyRef} position={[0.42, 0.72, -0.15]}>
      {/* Translucent pulsing bell */}
      <group ref={bellRef}>
        <mesh>
          <sphereGeometry args={[0.24, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56]} />
          <meshStandardMaterial
            color={accentColor}
            emissive={color}
            emissiveIntensity={1.25}
            transparent
            opacity={0.58}
            roughness={0.15}
            side={THREE.DoubleSide}
          />
        </mesh>
        {/* Glowing bioluminescent core */}
        <mesh position={[0, 0.06, 0]}>
          <sphereGeometry args={[0.11, 10, 8]} />
          <meshBasicMaterial color="#FFFFFF" transparent opacity={0.82} />
        </mesh>
      </group>
      {/* 4 swaying tentacles */}
      {[
        [-0.08, -0.06],
        [0.08, -0.06],
        [-0.06, 0.08],
        [0.06, 0.08],
      ].map(([tx, tz], i) => (
        <mesh
          key={`tent-${i}`}
          ref={(el) => {
            tentacleRefs.current[i] = el
          }}
          position={[tx, -0.18, tz]}
        >
          <cylinderGeometry args={[0.014, 0.004, 0.42, 6]} />
          <meshBasicMaterial color={accentColor} transparent opacity={0.65} />
        </mesh>
      ))}
    </group>
  )
}

function ProjectArtifact({ projectId, color, accentColor, emissiveBoost }) {
  if (projectId === 'ams-dashboard') {
    return (
      <group>
        {/* Analytics monitor frame */}
        <mesh castShadow>
          <boxGeometry args={[0.62, 0.42, 0.05]} />
          <meshStandardMaterial color="#182C3A" emissive={color} emissiveIntensity={0.25 * emissiveBoost} roughness={0.35} />
        </mesh>
        {/* Glowing bar-chart columns */}
        {[
          [-0.16, -0.05, 0.14],
          [0.0, 0.01, 0.26],
          [0.16, -0.02, 0.20],
        ].map(([bx, by, bh], i) => (
          <mesh key={i} position={[bx, by, 0.04]}>
            <boxGeometry args={[0.09, bh, 0.04]} />
            <meshStandardMaterial color="#FFFFFF" emissive={i === 1 ? accentColor : color} emissiveIntensity={1.5 * emissiveBoost} />
          </mesh>
        ))}
      </group>
    )
  }
  if (projectId === 'sp-tracker') {
    return (
      <group>
        {/* Sleek floating browser/tracker prism + compass ring */}
        <mesh rotation={[0.35, 0.4, 0]}>
          <octahedronGeometry args={[0.24, 0]} />
          <meshStandardMaterial color="#FFFFFF" emissive={color} emissiveIntensity={1.4 * emissiveBoost} roughness={0.2} />
        </mesh>
        <mesh rotation={[Math.PI * 0.35, 0.2, 0]}>
          <torusGeometry args={[0.36, 0.026, 8, 24]} />
          <meshStandardMaterial color={accentColor} emissive={accentColor} emissiveIntensity={1.3 * emissiveBoost} />
        </mesh>
      </group>
    )
  }
  if (projectId === 'neon-vanguard') {
    return (
      <group rotation={[0.25, 0.4, -0.15]}>
        {/* Arcade starfighter fuselage */}
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <coneGeometry args={[0.12, 0.62, 6]} />
          <meshStandardMaterial color="#FFFFFF" emissive={color} emissiveIntensity={1.35 * emissiveBoost} roughness={0.25} />
        </mesh>
        {/* Swept delta wings */}
        <mesh position={[0, 0, -0.08]} scale={[1.0, 0.12, 0.42]}>
          <boxGeometry args={[0.68, 0.18, 0.56]} />
          <meshStandardMaterial color={accentColor} emissive={accentColor} emissiveIntensity={1.4 * emissiveBoost} />
        </mesh>
        {/* Twin thruster glow */}
        {[-0.08, 0.08].map((tx, i) => (
          <mesh key={i} position={[tx, 0, -0.30]}>
            <sphereGeometry args={[0.048, 8, 6]} />
            <meshBasicMaterial color="#FFF3B0" />
          </mesh>
        ))}
      </group>
    )
  }
  if (projectId === 'gossip-chats') {
    return (
      <group>
        {/* Dual floating speech-bubble holos */}
        <group position={[-0.10, 0.06, 0.03]}>
          <mesh>
            <boxGeometry args={[0.36, 0.24, 0.06]} />
            <meshStandardMaterial color="#FFFFFF" emissive={color} emissiveIntensity={1.2 * emissiveBoost} roughness={0.22} />
          </mesh>
          <mesh position={[-0.10, -0.15, 0]} rotation={[0, 0, 0.4]}>
            <coneGeometry args={[0.055, 0.11, 4]} />
            <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.2 * emissiveBoost} />
          </mesh>
        </group>
        <group position={[0.14, -0.06, -0.04]}>
          <mesh>
            <boxGeometry args={[0.32, 0.20, 0.05]} />
            <meshStandardMaterial color={accentColor} emissive={accentColor} emissiveIntensity={1.4 * emissiveBoost} roughness={0.22} />
          </mesh>
        </group>
      </group>
    )
  }
  // medibuddy: glowing medical cross crystal
  return (
    <group>
      <mesh>
        <boxGeometry args={[0.15, 0.46, 0.11]} />
        <meshStandardMaterial color="#FFFFFF" emissive={color} emissiveIntensity={1.45 * emissiveBoost} roughness={0.2} />
      </mesh>
      <mesh>
        <boxGeometry args={[0.46, 0.15, 0.11]} />
        <meshStandardMaterial color="#FFFFFF" emissive={accentColor} emissiveIntensity={1.45 * emissiveBoost} roughness={0.2} />
      </mesh>
    </group>
  )
}

function DiveProjectBeacon({ project, index, isFocused, onSelect }) {
  const groupRef = useRef(null)
  const artifactRef = useRef(null)
  const [hovered, setHovered] = useState(false)

  const [posX, baseY, posZ] = useMemo(() => getProjectPos(project, index), [project, index])
  const hasPedestal = (project.depthLayer ?? 0.5) >= 0.65

  useEffect(() => {
    return () => {
      if (hovered) document.body.style.cursor = 'auto'
    }
  }, [hovered])

  useFrame(({ clock }, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05)
    const t = clock.getElapsedTime()
    const targetScale = isFocused || hovered ? 1.24 : 1.0

    if (groupRef.current) {
      const s = THREE.MathUtils.lerp(groupRef.current.scale.x, targetScale, 1 - Math.exp(-8 * dt))
      groupRef.current.scale.setScalar(s)
    }
    if (artifactRef.current) {
      artifactRef.current.position.y = Math.sin(t * 1.7 + index * 1.2) * 0.09
      artifactRef.current.rotation.y = t * 0.75 + index
    }
  })

  const emissiveBoost = isFocused || hovered ? 1.5 : 1.0

  return (
    <group
      ref={groupRef}
      position={[posX, baseY, posZ]}
      onClick={(e) => {
        e.stopPropagation()
        onSelect(project)
      }}
      onPointerOver={(e) => {
        e.stopPropagation()
        setHovered(true)
        document.body.style.cursor = 'pointer'
      }}
      onPointerOut={() => {
        setHovered(false)
        document.body.style.cursor = 'auto'
      }}
    >
      {/* Unique themed 3D artifact */}
      <group ref={artifactRef}>
        <ProjectArtifact
          projectId={project.id}
          color={project.fishColor}
          accentColor={project.accentColor}
          emissiveBoost={emissiveBoost}
        />
      </group>

      {/* Deep-water projects rest on a carved mossy stone ruin pedestal; mid-water ones have a jellyfish guide */}
      {hasPedestal ? (
        <group position={[0, -0.52, 0]}>
          <mesh position={[0, 0.14, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.24, 0.30, 0.14, 8]} />
            <meshStandardMaterial color="#375B66" roughness={0.88} />
          </mesh>
          <mesh position={[0, -0.18, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.18, 0.24, 0.56, 8]} />
            <meshStandardMaterial color="#27444E" roughness={0.92} />
          </mesh>
          <mesh position={[0, 0.22, 0]}>
            <cylinderGeometry args={[0.20, 0.23, 0.04, 8]} />
            <meshStandardMaterial color="#2D7856" roughness={0.86} />
          </mesh>
        </group>
      ) : (
        <JellyfishGuide color={project.fishColor} accentColor={project.accentColor} index={index} />
      )}

      {/* Subtle point light illuminating the artifact in the dark abyss */}
      <pointLight color={project.accentColor} intensity={isFocused || hovered ? 2.2 : 1.1} distance={3.5} />

      {/* Focused or hovered HTML prompt */}
      {(isFocused || hovered) && (
        <Html position={[0, 0.92, 0]} center distanceFactor={10} zIndexRange={[20, 0]}>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onSelect(project)
            }}
            className="px-3 py-1.5 rounded-full border shadow-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-transform hover:scale-105"
            style={{
              backgroundColor: 'rgba(24, 34, 42, 0.94)',
              borderColor: project.accentColor,
              color: '#FBF4E4',
              boxShadow: '0 4px 16px rgba(0, 0, 0, 0.45)',
            }}
          >
            [E] {project.title}
          </button>
        </Html>
      )}
    </group>
  )
}

export function UnderwaterDiveController() {
  const {
    playerPosRef,
    touchInputRef,
    playerMode,
    setPlayerMode,
    diveDepth,
    setDiveDepth,
    diveDepthRef,
    openPanel,
    activePanel,
  } = useWorld()

  const diverRef = useRef(null)
  const keysRef = useRef({ up: false, down: false, left: false, right: false, fwd: false, back: false })
  const swimPosRef = useRef({ x: DIVE_START_X, y: SURFACE_Y, z: DIVE_START_Z, rotY: 0.25 })
  const isDiving = playerMode === 'diving'

  // Reset swim start position cleanly whenever entering diving mode
  useEffect(() => {
    if (isDiving) {
      const startY = THREE.MathUtils.lerp(SURFACE_Y, ABYSS_Y, diveDepthRef.current || 0)
      swimPosRef.current = { x: DIVE_START_X, y: startY, z: DIVE_START_Z, rotY: 0.25 }
      playerPosRef.current.x = DIVE_START_X
      playerPosRef.current.y = startY
      playerPosRef.current.z = DIVE_START_Z
      if (diverRef.current) {
        diverRef.current.position.set(DIVE_START_X, startY, DIVE_START_Z)
      }
    }
  }, [isDiving, diveDepthRef, playerPosRef])

  const surfaceToPier = useCallback(() => {
    diveDepthRef.current = 0
    setDiveDepth(0)
    playerPosRef.current.x = 7.5
    playerPosRef.current.y = 0
    playerPosRef.current.z = 12.0
    setPlayerMode('exploring')
  }, [diveDepthRef, setDiveDepth, playerPosRef, setPlayerMode])

  const selectProject = useCallback(
    (project) => {
      diveDepthRef.current = project.depthLayer
      lastSyncedDepthRef.current = project.depthLayer
      setDiveDepth(project.depthLayer)
      openPanel('project', project.id)
    },
    [diveDepthRef, setDiveDepth, openPanel]
  )

  // Wheel, keyboard & touch swipe listeners active only while diving
  useEffect(() => {
    if (!isDiving) {
      const k = keysRef.current
      k.up = false
      k.down = false
      k.left = false
      k.right = false
      k.fwd = false
      k.back = false
      return
    }

    const onWheel = (e) => {
      if (activePanel) return
      e.preventDefault()
      const next = THREE.MathUtils.clamp(diveDepthRef.current + e.deltaY * 0.0006, 0, 1)
      diveDepthRef.current = next
    }

    const onKeyDown = (e) => {
      const tag = e.target?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if (activePanel) return

      const key = e.key.toLowerCase()
      if (key === 'w' || e.key === 'ArrowUp') {
        keysRef.current.up = true
      } else if (key === 's' || e.key === 'ArrowDown') {
        keysRef.current.down = true
      } else if (key === 'a' || e.key === 'ArrowLeft') {
        keysRef.current.left = true
      } else if (key === 'd' || e.key === 'ArrowRight') {
        keysRef.current.right = true
      } else if (key === 'e' && !e.repeat) {
        const s = swimPosRef.current
        const { project } = findClosestProject3D(s.x, s.y, s.z)
        if (project) openPanel('project', project.id)
      } else if (e.key === 'Escape' && !e.repeat) {
        surfaceToPier()
      }
    }

    const onKeyUp = (e) => {
      const key = e.key.toLowerCase()
      if (key === 'w' || e.key === 'ArrowUp') {
        keysRef.current.up = false
      } else if (key === 's' || e.key === 'ArrowDown') {
        keysRef.current.down = false
      } else if (key === 'a' || e.key === 'ArrowLeft') {
        keysRef.current.left = false
      } else if (key === 'd' || e.key === 'ArrowRight') {
        keysRef.current.right = false
      }
    }

    let touchLastY = null
    const onTouchStart = (e) => {
      if (activePanel || e.touches.length !== 1) return
      const tag = e.target?.tagName
      if (tag === 'INPUT' || tag === 'BUTTON') return
      touchLastY = e.touches[0].clientY
    }
    const onTouchMove = (e) => {
      if (activePanel || touchLastY === null || e.touches.length !== 1) return
      const curY = e.touches[0].clientY
      const dy = touchLastY - curY
      touchLastY = curY
      diveDepthRef.current = THREE.MathUtils.clamp(diveDepthRef.current + dy * 0.0024, 0, 1)
    }
    const onTouchEnd = () => {
      touchLastY = null
    }

    window.addEventListener('wheel', onWheel, { passive: false })
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('touchstart', onTouchStart, { passive: true })
    window.addEventListener('touchmove', onTouchMove, { passive: true })
    window.addEventListener('touchend', onTouchEnd)
    return () => {
      window.removeEventListener('wheel', onWheel)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('touchstart', onTouchStart)
      window.removeEventListener('touchmove', onTouchMove)
      window.removeEventListener('touchend', onTouchEnd)
    }
  }, [isDiving, activePanel, diveDepthRef, openPanel, surfaceToPier])

  // Smooth per-frame 3D underwater swimming + camera target sync
  useFrame(({ clock }, rawDelta) => {
    if (!isDiving) return
    const dt = Math.min(rawDelta, 0.05)
    const s = swimPosRef.current
    const k = keysRef.current
    const ti = touchInputRef?.current

    if (!activePanel) {
      // Depth input: W/S or Up/Down arrows (and mobile joypad Y or swipe)
      let depthDir = 0
      if (k.up) depthDir -= 1
      if (k.down) depthDir += 1
      if (ti && Math.abs(ti.moveY) > 0.15) depthDir -= ti.moveY
      if (depthDir !== 0) {
        diveDepthRef.current = THREE.MathUtils.clamp(diveDepthRef.current + depthDir * 0.34 * dt, 0, 1)
      }

      // Horizontal left/right swim (A/D, Left/Right arrows, or mobile joypad X)
      let strafe = (k.right ? 1 : 0) - (k.left ? 1 : 0)
      if (strafe === 0 && ti && Math.abs(ti.moveX) > 0.1) strafe = ti.moveX
      if (Math.abs(strafe) > 0.05) {
        // Screen-right in isometric view is (+X, -Z)
        const moveX = strafe * 0.707 * 4.4 * dt
        const moveZ = -strafe * 0.707 * 4.4 * dt
        s.x = THREE.MathUtils.clamp(s.x + moveX, DIVE_MIN_X, DIVE_MAX_X)
        s.z = THREE.MathUtils.clamp(s.z + moveZ, DIVE_MIN_Z, DIVE_MAX_Z)
        const targetRot = Math.atan2(moveX, moveZ)
        let diff = ((targetRot - s.rotY + Math.PI) % (Math.PI * 2)) - Math.PI
        if (diff < -Math.PI) diff += Math.PI * 2
        s.rotY += diff * Math.min(1, dt * 8)
      }
    }

    const targetY = THREE.MathUtils.lerp(SURFACE_Y, ABYSS_Y, diveDepthRef.current)
    s.y = THREE.MathUtils.lerp(s.y, targetY, 1 - Math.exp(-8.5 * dt))

    // Sync live diver coordinates to playerPosRef so IsometricCamera follows smoothly
    playerPosRef.current.x = s.x
    playerPosRef.current.y = s.y
    playerPosRef.current.z = s.z

    const now = clock.getElapsedTime()
    if (diverRef.current) {
      diverRef.current.position.set(s.x, s.y + Math.sin(now * 2.2) * 0.05, s.z)
      diverRef.current.rotation.y = s.rotY + Math.sin(now * 1.1) * 0.08
    }
  })

  if (!isDiving) return null

  const s = swimPosRef.current
  const { project: focusedProject } = findClosestProject3D(s.x, s.y, s.z)

  return (
    <group>
      {/* Diving ExplorerHero (position driven purely in useFrame to prevent React re-render snaps) */}
      <group ref={diverRef}>
        <ExplorerHero pose="diving" showGlider={false} />
      </group>

      {/* Interactive Project Beacons placed across the deep ocean */}
      {PROJECTS.map((project, idx) => (
        <DiveProjectBeacon
          key={project.id}
          project={project}
          index={idx}
          isFocused={focusedProject?.id === project.id}
          onSelect={selectProject}
        />
      ))}
    </group>
  )
}

export default UnderwaterDiveController
