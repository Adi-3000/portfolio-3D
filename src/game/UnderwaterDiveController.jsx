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

function DiveProjectBeacon({ project, index, isFocused, onSelect }) {
  const groupRef = useRef(null)
  const ringRef = useRef(null)
  const coreRef = useRef(null)
  const [hovered, setHovered] = useState(false)

  const [posX, baseY, posZ] = useMemo(() => getProjectPos(project, index), [project, index])

  useEffect(() => {
    return () => {
      if (hovered) document.body.style.cursor = 'auto'
    }
  }, [hovered])

  useFrame(({ clock }, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05)
    const t = clock.getElapsedTime()
    const targetScale = isFocused || hovered ? 1.22 : 0.95

    if (groupRef.current) {
      groupRef.current.position.y = baseY + Math.sin(t * 1.5 + index * 1.1) * 0.1
      const s = THREE.MathUtils.lerp(groupRef.current.scale.x, targetScale, 1 - Math.exp(-8 * dt))
      groupRef.current.scale.setScalar(s)
    }
    if (ringRef.current) {
      ringRef.current.rotation.z = t * 0.75 + index
      ringRef.current.rotation.x = Math.PI * 0.28 + Math.sin(t * 0.8 + index) * 0.16
    }
    if (coreRef.current) {
      coreRef.current.rotation.y = t * 1.2 + index
      coreRef.current.rotation.x = Math.sin(t * 0.6 + index) * 0.2
    }
  })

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
      {/* Translucent holographic buoy dome */}
      <mesh>
        <sphereGeometry args={[0.56, 16, 12]} />
        <meshStandardMaterial
          color="#CFFBFF"
          emissive={project.fishColor}
          emissiveIntensity={isFocused || hovered ? 0.8 : 0.35}
          roughness={0.12}
          transparent
          opacity={isFocused || hovered ? 0.44 : 0.26}
          depthWrite={false}
        />
      </mesh>

      {/* Outer glowing gyroscope ring */}
      <mesh ref={ringRef}>
        <torusGeometry args={[0.62, 0.03, 10, 28]} />
        <meshStandardMaterial
          color={project.fishColor}
          emissive={project.accentColor}
          emissiveIntensity={isFocused || hovered ? 1.8 : 1.0}
          roughness={0.2}
        />
      </mesh>

      {/* Inner project gem core */}
      <mesh ref={coreRef}>
        <octahedronGeometry args={[0.22, 0]} />
        <meshStandardMaterial
          color="#FFFFFF"
          emissive={project.fishColor}
          emissiveIntensity={isFocused || hovered ? 2.0 : 1.15}
          roughness={0.18}
        />
      </mesh>

      {/* Subtle anchor tether downward */}
      <mesh position={[0, -0.7, 0]}>
        <cylinderGeometry args={[0.018, 0.025, 0.8, 6]} />
        <meshBasicMaterial color={project.accentColor} transparent opacity={0.45} />
      </mesh>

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
  const lastSyncedDepthRef = useRef(diveDepth)
  const lastUiSyncTimeRef = useRef(0)
  const isDiving = playerMode === 'diving'

  // Reset swim start position cleanly whenever entering diving mode
  useEffect(() => {
    if (isDiving) {
      const startY = THREE.MathUtils.lerp(SURFACE_Y, ABYSS_Y, diveDepthRef.current || 0)
      swimPosRef.current = { x: DIVE_START_X, y: startY, z: DIVE_START_Z, rotY: 0.25 }
      playerPosRef.current.x = DIVE_START_X
      playerPosRef.current.y = startY
      playerPosRef.current.z = DIVE_START_Z
    }
  }, [isDiving, diveDepthRef, playerPosRef])

  // Sync diveDepthRef when DiveOverlay slider moves
  useEffect(() => {
    if (Math.abs(diveDepth - lastSyncedDepthRef.current) > 0.006) {
      diveDepthRef.current = diveDepth
      lastSyncedDepthRef.current = diveDepth
    }
  }, [diveDepth, diveDepthRef])

  const surfaceToPier = useCallback(() => {
    diveDepthRef.current = 0
    lastSyncedDepthRef.current = 0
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

    // Throttle React diveDepth HUD state updates (~12Hz) so swimming stays 60fps butter-smooth
    const now = clock.getElapsedTime()
    if (now - lastUiSyncTimeRef.current > 0.08 && Math.abs(diveDepthRef.current - lastSyncedDepthRef.current) > 0.008) {
      lastUiSyncTimeRef.current = now
      const rounded = Number(diveDepthRef.current.toFixed(3))
      lastSyncedDepthRef.current = rounded
      setDiveDepth(rounded)
    }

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
      {/* Diving ExplorerHero */}
      <group ref={diverRef} position={[s.x, s.y, s.z]}>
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
