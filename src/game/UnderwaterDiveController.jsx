import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import * as THREE from 'three'
import { useWorld } from '../context/WorldContext.jsx'
import { PROJECTS } from '../data/portfolioData.js'
import { ExplorerHero } from '../models/characters/ExplorerHero.jsx'

const DIVE_X = 8.2
const DIVE_Z = 15.5
const SURFACE_Y = -0.9
const ABYSS_Y = -5.9

function findClosestProject(depth) {
  let best = PROJECTS[0]
  let bestDist = Infinity
  for (let i = 0; i < PROJECTS.length; i++) {
    const d = Math.abs(PROJECTS[i].depthLayer - depth)
    if (d < bestDist) {
      bestDist = d
      best = PROJECTS[i]
    }
  }
  return best
}

function DiveProjectBubble({ project, index, isFocused, onSelect }) {
  const groupRef = useRef(null)
  const ringRef = useRef(null)
  const coreRef = useRef(null)
  const [hovered, setHovered] = useState(false)

  const baseY = useMemo(() => THREE.MathUtils.lerp(SURFACE_Y, ABYSS_Y, project.depthLayer), [project.depthLayer])
  const posX = DIVE_X + (index % 2 === 0 ? -1.55 : 1.55)
  const posZ = DIVE_Z + (index % 2 === 0 ? 0.35 : -0.25)

  useEffect(() => {
    return () => {
      if (hovered) document.body.style.cursor = 'auto'
    }
  }, [hovered])

  useFrame(({ clock }, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05)
    const t = clock.getElapsedTime()
    const targetScale = isFocused || hovered ? 1.24 : 0.92

    if (groupRef.current) {
      groupRef.current.position.y = baseY + Math.sin(t * 1.6 + index * 1.1) * 0.09
      const s = THREE.MathUtils.lerp(groupRef.current.scale.x, targetScale, 1 - Math.exp(-8 * dt))
      groupRef.current.scale.setScalar(s)
    }
    if (ringRef.current) {
      ringRef.current.rotation.z = t * 0.7 + index
      ringRef.current.rotation.x = Math.PI * 0.24 + Math.sin(t * 0.8 + index) * 0.18
    }
    if (coreRef.current) {
      coreRef.current.rotation.y = t * 1.1 + index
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
      {/* Translucent bubble shell */}
      <mesh>
        <sphereGeometry args={[0.48, 20, 16]} />
        <meshPhysicalMaterial
          color="#CFFBFF"
          emissive={project.fishColor}
          emissiveIntensity={isFocused || hovered ? 0.42 : 0.18}
          roughness={0.08}
          metalness={0.05}
          transparent
          opacity={isFocused || hovered ? 0.38 : 0.22}
          depthWrite={false}
        />
      </mesh>

      {/* Outer glowing ring */}
      <mesh ref={ringRef}>
        <torusGeometry args={[0.53, 0.025, 10, 28]} />
        <meshStandardMaterial
          color={project.fishColor}
          emissive={project.accentColor}
          emissiveIntensity={isFocused || hovered ? 1.7 : 0.9}
          roughness={0.2}
        />
      </mesh>

      {/* Inner project gem core */}
      <mesh ref={coreRef}>
        <octahedronGeometry args={[0.18, 0]} />
        <meshStandardMaterial
          color="#FFFFFF"
          emissive={project.fishColor}
          emissiveIntensity={isFocused || hovered ? 1.8 : 1.0}
          roughness={0.18}
        />
      </mesh>

      {/* Focused or hovered HTML prompt */}
      {(isFocused || hovered) && (
        <Html position={[0, 0.78, 0]} center distanceFactor={10} zIndexRange={[20, 0]}>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onSelect(project)
            }}
            className="px-2.5 py-1 rounded-full border shadow-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-transform hover:scale-105"
            style={{
              backgroundColor: 'rgba(34, 48, 56, 0.94)',
              borderColor: project.accentColor,
              color: '#FBF4E4',
              boxShadow: '0 4px 14px rgba(0, 0, 0, 0.35)',
            }}
          >
            [E] {project.title}
          </button>
        </Html>
      )}
    </group>
  )
}

/**
 * Controls the underwater diving experience when `playerMode === 'diving'`:
 * renders ExplorerHero in diving pose, handles wheel/keyboard vertical depth
 * movement, and aligns clickable project bubbles with PROJECTS[i].depthLayer.
 */
export function UnderwaterDiveController() {
  const {
    playerMode,
    setPlayerMode,
    diveDepth,
    setDiveDepth,
    diveDepthRef,
    openPanel,
    activePanel,
  } = useWorld()

  const diverRef = useRef(null)
  const keysRef = useRef({ up: false, down: false })
  const lastSyncedDepthRef = useRef(diveDepth)
  const isDiving = playerMode === 'diving'

  // Keep diveDepthRef in sync when DiveOverlay slider updates diveDepth state
  useEffect(() => {
    if (Math.abs(diveDepth - lastSyncedDepthRef.current) > 0.002) {
      diveDepthRef.current = diveDepth
      lastSyncedDepthRef.current = diveDepth
    }
  }, [diveDepth, diveDepthRef])

  const surfaceToPier = useCallback(() => {
    diveDepthRef.current = 0
    lastSyncedDepthRef.current = 0
    setDiveDepth(0)
    setPlayerMode('exploring')
  }, [diveDepthRef, setDiveDepth, setPlayerMode])

  const selectProject = useCallback(
    (project) => {
      diveDepthRef.current = project.depthLayer
      lastSyncedDepthRef.current = project.depthLayer
      setDiveDepth(project.depthLayer)
      openPanel('project', project.id)
    },
    [diveDepthRef, setDiveDepth, openPanel]
  )

  // Wheel & keyboard listeners active only while diving
  useEffect(() => {
    if (!isDiving) {
      keysRef.current.up = false
      keysRef.current.down = false
      return
    }

    const onWheel = (e) => {
      if (activePanel) return
      e.preventDefault()
      const next = THREE.MathUtils.clamp(diveDepthRef.current + e.deltaY * 0.0007, 0, 1)
      diveDepthRef.current = next
      if (Math.abs(next - lastSyncedDepthRef.current) >= 0.004) {
        const rounded = Number(next.toFixed(3))
        lastSyncedDepthRef.current = rounded
        setDiveDepth(rounded)
      }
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
      } else if (key === 'e' && !e.repeat) {
        const focused = findClosestProject(diveDepthRef.current)
        if (focused) openPanel('project', focused.id)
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
      const next = THREE.MathUtils.clamp(diveDepthRef.current + dy * 0.0028, 0, 1)
      diveDepthRef.current = next
      if (Math.abs(next - lastSyncedDepthRef.current) >= 0.004) {
        const rounded = Number(next.toFixed(3))
        lastSyncedDepthRef.current = rounded
        setDiveDepth(rounded)
      }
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
  }, [isDiving, activePanel, diveDepthRef, setDiveDepth, openPanel, surfaceToPier])

  // Smooth per-frame vertical dive motion & keyboard depth integration
  useFrame(({ clock }, rawDelta) => {
    if (!isDiving) return
    const dt = Math.min(rawDelta, 0.05)

    if (!activePanel) {
      let dir = 0
      if (keysRef.current.up) dir -= 1
      if (keysRef.current.down) dir += 1
      if (dir !== 0) {
        const next = THREE.MathUtils.clamp(diveDepthRef.current + dir * 0.42 * dt, 0, 1)
        diveDepthRef.current = next
        if (Math.abs(next - lastSyncedDepthRef.current) >= 0.005) {
          const rounded = Number(next.toFixed(3))
          lastSyncedDepthRef.current = rounded
          setDiveDepth(rounded)
        }
      }
    }

    if (diverRef.current) {
      const targetY = THREE.MathUtils.lerp(SURFACE_Y, ABYSS_Y, diveDepthRef.current)
      diverRef.current.position.y = THREE.MathUtils.lerp(
        diverRef.current.position.y,
        targetY,
        1 - Math.exp(-8 * dt)
      )
      const t = clock.getElapsedTime()
      diverRef.current.position.x = DIVE_X + Math.sin(t * 1.1) * 0.14
      diverRef.current.rotation.y = Math.sin(t * 0.7) * 0.25
    }
  })

  if (!isDiving) return null

  const focusedProject = findClosestProject(diveDepth)

  return (
    <group>
      {/* Diving ExplorerHero */}
      <group ref={diverRef} position={[DIVE_X, THREE.MathUtils.lerp(SURFACE_Y, ABYSS_Y, diveDepth), DIVE_Z]}>
        <ExplorerHero pose="diving" showGlider={false} />
      </group>

      {/* 6 Interactive Project Bubbles aligned to PROJECTS[i].depthLayer */}
      {PROJECTS.map((project, idx) => (
        <DiveProjectBubble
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
