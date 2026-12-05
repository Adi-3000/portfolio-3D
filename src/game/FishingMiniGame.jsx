import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import * as THREE from 'three'
import { useWorld } from '../context/WorldContext.jsx'
import { PROJECTS } from '../data/portfolioData.js'
import {
  playFishBite,
  playFishCast,
  playFishCatch,
  playFishEscape,
} from '../utils/soundEffects.js'

// Cast landing spot in the expanded turquoise bay (in front of pier)
const BOBBER_TARGET_X = 8.6
const BOBBER_TARGET_Y = -0.33
const BOBBER_TARGET_Z = 16.8

// Fish approach origin in deeper bay water
const FISH_START_X = 12.2
const FISH_START_Y = -0.72
const FISH_START_Z = 18.8

const OUTER_RING_RADIUS = 2.45
const CIRCLE_TIERS = [
  { label: 'Small', radius: 0.64 },
  { label: 'Event', radius: 0.77 },
  { label: 'Medium', radius: 0.96 },
  { label: 'Large', radius: 1.24 },
]

const SPLASH_DROP_COUNT = 12

// Pre-allocated scratch vectors/quaternions for zero-allocation useFrame math
const _upVec = new THREE.Vector3(0, 1, 0)
const _originVec = new THREE.Vector3()
const _targetVec = new THREE.Vector3()
const _dirVec = new THREE.Vector3()
const _midVec = new THREE.Vector3()
const _lineQuat = new THREE.Quaternion()

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v
}

function createSplashPool() {
  const pool = []
  for (let i = 0; i < SPLASH_DROP_COUNT; i++) {
    pool.push({
      active: false,
      age: 0,
      maxAge: 0.7,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      scale: 1,
    })
  }
  return pool
}

/**
 * Interactive Zelda-inspired fishing mini-game.
 * Listens for `window` `'start-fishing'` event, switches `playerMode` to `'fishing'`,
 * casts a glowing line + bobber into the expanded bay, swims a glowing project-fish
 * to bite, and presents a tension/catch bar before landing & opening the project card.
 */
const CATCH_HOLD_SECONDS = 3.0
const ESCAPE_LIMIT_SECONDS = 2.0
const INV_SQRT2 = Math.SQRT1_2

export function FishingMiniGame() {
  const {
    playerPosRef,
    walkTargetRef,
    touchInputRef,
    playerMode,
    setPlayerMode,
    activePanel,
    recordFishCatch,
    openPanel,
  } = useWorld()

  const [phase, setPhase] = useState('idle') // 'idle' | 'casting' | 'waiting' | 'biting' | 'reeling' | 'caught' | 'lost'
  const [activeProject, setActiveProject] = useState(null)
  const [circleTier, setCircleTier] = useState(CIRCLE_TIERS[2])
  const [showBiteAlert, setShowBiteAlert] = useState(false)

  const phaseRef = useRef('idle')
  const phaseTimeRef = useRef(0)
  const fishCycleRef = useRef(0)
  const projectRef = useRef(PROJECTS[0])
  const tierRef = useRef(CIRCLE_TIERS[2])
  const keysRef = useRef({ up: false, down: false, left: false, right: false })

  // Mutable simulation state for 60fps center-circle fishing (zero React setState per frame)
  const simRef = useRef({
    rodX: 7.5,
    rodY: 1.15,
    rodZ: 14.5,
    bobberX: BOBBER_TARGET_X,
    bobberY: BOBBER_TARGET_Y,
    bobberZ: BOBBER_TARGET_Z,
    fishX: FISH_START_X,
    fishY: FISH_START_Y,
    fishZ: FISH_START_Z,
    fishOffsetX: 0,
    fishOffsetZ: 0,
    fishVelX: 0,
    fishVelZ: 0,
    swimAngle: 0.4,
    insideTime: 0,
    outsideTime: 0,
    catchProgress: 0,
    ringActive: false,
    ringAge: 0,
    ringMaxAge: 0.85,
  })

  // 3D refs
  const lineMeshRef = useRef(null)
  const bobberGroupRef = useRef(null)
  const fishGroupRef = useRef(null)
  const fishTailRef = useRef(null)
  const innerCircleRingRef = useRef(null)
  const innerCircleRingMatRef = useRef(null)
  const innerCircleFillMatRef = useRef(null)
  const splashRingRef = useRef(null)
  const splashRingMatRef = useRef(null)
  const splashDropRefs = useRef([])
  const splashPool = useMemo(() => createSplashPool(), [])
  const dropGeom = useMemo(() => new THREE.SphereGeometry(0.05, 8, 6), [])

  // DOM refs for 60fps catch & escape timer bars
  const progressElRef = useRef(null)
  const catchTimeElRef = useRef(null)
  const escapeElRef = useRef(null)
  const escapeTimeElRef = useRef(null)
  const statusElRef = useRef(null)

  useEffect(() => {
    return () => {
      dropGeom.dispose()
    }
  }, [dropGeom])

  const triggerSplash = useCallback(
    (x, y, z, strength = 1) => {
      simRef.current.ringActive = true
      simRef.current.ringAge = 0
      simRef.current.ringMaxAge = 0.85

      for (let i = 0; i < splashPool.length; i++) {
        const p = splashPool[i]
        const angle = (i / splashPool.length) * Math.PI * 2 + (Math.random() - 0.5) * 0.4
        const radial = (0.5 + Math.random() * 0.8) * strength
        p.active = true
        p.age = 0
        p.maxAge = 0.55 + Math.random() * 0.25
        p.x = x + Math.cos(angle) * 0.12
        p.y = y + 0.05
        p.z = z + Math.sin(angle) * 0.12
        p.vx = Math.cos(angle) * radial
        p.vy = (1.6 + Math.random() * 1.1) * strength
        p.vz = Math.sin(angle) * radial
        p.scale = 0.7 + Math.random() * 0.5
      }
    },
    [splashPool]
  )

  const resetMiniGame = useCallback(() => {
    phaseRef.current = 'idle'
    phaseTimeRef.current = 0
    keysRef.current.up = false
    keysRef.current.down = false
    keysRef.current.left = false
    keysRef.current.right = false
    setPhase('idle')
    setShowBiteAlert(false)
    setActiveProject(null)
  }, [])

  const cancelFishing = useCallback(() => {
    resetMiniGame()
    setPlayerMode('exploring')
  }, [resetMiniGame, setPlayerMode])

  // Start fishing on custom event from WorldInteractions
  useEffect(() => {
    const onStartFishing = () => {
      if (phaseRef.current !== 'idle') return
      if (activePanel || playerMode === 'diving') return

      const projectIdx = fishCycleRef.current % PROJECTS.length
      const project = PROJECTS[projectIdx]
      const tier = CIRCLE_TIERS[projectIdx % CIRCLE_TIERS.length]
      fishCycleRef.current += 1
      projectRef.current = project
      tierRef.current = tier

      if (walkTargetRef) walkTargetRef.current = null
      const pos = playerPosRef.current
      pos.vx = 0
      pos.vz = 0
      // Face the hero toward the cast spot in the bay
      pos.rotY = Math.atan2(BOBBER_TARGET_X - pos.x, BOBBER_TARGET_Z - pos.z)

      const s = simRef.current
      s.rodX = pos.x + Math.sin(pos.rotY) * 0.55
      s.rodY = pos.y + 1.18
      s.rodZ = pos.z + Math.cos(pos.rotY) * 0.55
      s.bobberX = s.rodX
      s.bobberY = s.rodY
      s.bobberZ = s.rodZ
      s.fishX = FISH_START_X
      s.fishY = FISH_START_Y
      s.fishZ = FISH_START_Z
      s.fishOffsetX = 0.55
      s.fishOffsetZ = 0.35
      s.fishVelX = 0
      s.fishVelZ = 0
      s.swimAngle = (projectIdx * 1.7) % (Math.PI * 2)
      s.insideTime = 0
      s.outsideTime = 0
      s.catchProgress = 0
      s.ringActive = false

      phaseRef.current = 'casting'
      phaseTimeRef.current = 0

      setActiveProject(project)
      setCircleTier(tier)
      setShowBiteAlert(false)
      setPhase('casting')
      setPlayerMode('fishing')
      playFishCast()
    }

    window.addEventListener('start-fishing', onStartFishing)
    return () => window.removeEventListener('start-fishing', onStartFishing)
  }, [activePanel, playerMode, playerPosRef, walkTargetRef, setPlayerMode])

  // Sync if playerMode is exited externally (e.g. Escape in PlayerController or Warp in HUD)
  useEffect(() => {
    if (playerMode !== 'fishing' && phaseRef.current !== 'idle') {
      resetMiniGame()
    }
  }, [playerMode, resetMiniGame])

  // Arrow keys / WASD + Esc input while fishing
  useEffect(() => {
    if (phase === 'idle') return

    const onKeyDown = (e) => {
      const code = e.code
      if (code === 'ArrowUp' || code === 'KeyW') {
        e.preventDefault()
        keysRef.current.up = true
      } else if (code === 'ArrowDown' || code === 'KeyS') {
        e.preventDefault()
        keysRef.current.down = true
      } else if (code === 'ArrowLeft' || code === 'KeyA') {
        e.preventDefault()
        keysRef.current.left = true
      } else if (code === 'ArrowRight' || code === 'KeyD') {
        e.preventDefault()
        keysRef.current.right = true
      } else if (code === 'Escape') {
        e.preventDefault()
        cancelFishing()
      }
    }

    const onKeyUp = (e) => {
      const code = e.code
      if (code === 'ArrowUp' || code === 'KeyW') keysRef.current.up = false
      else if (code === 'ArrowDown' || code === 'KeyS') keysRef.current.down = false
      else if (code === 'ArrowLeft' || code === 'KeyA') keysRef.current.left = false
      else if (code === 'ArrowRight' || code === 'KeyD') keysRef.current.right = false
    }

    const onBlur = () => {
      keysRef.current.up = false
      keysRef.current.down = false
      keysRef.current.left = false
      keysRef.current.right = false
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
    }
  }, [phase, cancelFishing])

  // Per-frame 3D animation & tension-bar simulation (zero allocations)
  useFrame(({ clock }, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05)
    const elapsed = clock.getElapsedTime()
    const currentPhase = phaseRef.current
    if (currentPhase === 'idle') return

    const s = simRef.current
    phaseTimeRef.current += dt
    const t = phaseTimeRef.current

    // 1. Phase state machine
    if (currentPhase === 'casting') {
      const p = clamp(t / 0.55, 0, 1)
      const ease = 1 - (1 - p) * (1 - p)
      s.bobberX = s.rodX + (BOBBER_TARGET_X - s.rodX) * ease
      s.bobberZ = s.rodZ + (BOBBER_TARGET_Z - s.rodZ) * ease
      s.bobberY = s.rodY + (BOBBER_TARGET_Y - s.rodY) * ease + Math.sin(p * Math.PI) * 1.45

      if (p >= 1) {
        triggerSplash(BOBBER_TARGET_X, -0.32, BOBBER_TARGET_Z, 0.9)
        phaseRef.current = 'waiting'
        phaseTimeRef.current = 0
        setPhase('waiting')
      }
    } else if (currentPhase === 'waiting') {
      const p = clamp(t / 1.55, 0, 1)
      const ease = 1 - Math.pow(1 - p, 2)
      s.bobberX = BOBBER_TARGET_X
      s.bobberZ = BOBBER_TARGET_Z
      s.bobberY = BOBBER_TARGET_Y + Math.sin(elapsed * 3.4) * 0.035

      // Glowing project-fish swims from deeper bay toward bobber
      const sway = Math.sin(elapsed * 5.2) * 0.16 * (1 - p)
      s.fishX = FISH_START_X + (BOBBER_TARGET_X - FISH_START_X) * ease + sway
      s.fishZ = FISH_START_Z + (BOBBER_TARGET_Z - FISH_START_Z) * ease - sway * 0.5
      s.fishY = FISH_START_Y + (-0.48 - FISH_START_Y) * ease

      if (p >= 1) {
        triggerSplash(BOBBER_TARGET_X, -0.32, BOBBER_TARGET_Z, 1.35)
        phaseRef.current = 'biting'
        phaseTimeRef.current = 0
        setShowBiteAlert(true)
        setPhase('biting')
        playFishBite()
      }
    } else if (currentPhase === 'biting') {
      s.bobberX = BOBBER_TARGET_X + Math.sin(elapsed * 24) * 0.04
      s.bobberZ = BOBBER_TARGET_Z + Math.cos(elapsed * 22) * 0.04
      s.bobberY = -0.52
      s.fishX = BOBBER_TARGET_X
      s.fishZ = BOBBER_TARGET_Z
      s.fishY = -0.55
      s.fishOffsetX = Math.cos(s.swimAngle) * (tierRef.current.radius * 0.72)
      s.fishOffsetZ = Math.sin(s.swimAngle) * (tierRef.current.radius * 0.72)

      if (t >= 0.45) {
        phaseRef.current = 'reeling'
        phaseTimeRef.current = 0
        setPhase('reeling')
      }
    } else if (currentPhase === 'reeling') {
      if (t > 0.7 && showBiteAlert) {
        setShowBiteAlert(false)
      }

      const targetRadius = tierRef.current.radius

      // Fish actively pulls the line radially outward toward the outer circle while darting
      s.swimAngle += dt * (1.25 + 1.45 * Math.sin(t * 2.1) + 0.85 * Math.cos(t * 3.4))
      const curDist = Math.hypot(s.fishOffsetX, s.fishOffsetZ)
      const radDirX = curDist > 0.02 ? s.fishOffsetX / curDist : Math.cos(s.swimAngle)
      const radDirZ = curDist > 0.02 ? s.fishOffsetZ / curDist : Math.sin(s.swimAngle)
      const tangDirX = -radDirZ
      const tangDirZ = radDirX

      const radialPull = 3.15 + 0.55 * Math.sin(t * 2.6)
      const tangWeave = 1.65 * Math.sin(t * 2.1 + s.swimAngle)
      s.fishVelX += (radDirX * radialPull + tangDirX * tangWeave) * dt
      s.fishVelZ += (radDirZ * radialPull + tangDirZ * tangWeave) * dt

      // 2D directional steering from Arrow keys / WASD (desktop) or virtual joypad (mobile)
      const k = keysRef.current
      const ti = touchInputRef?.current
      const keyFwd = (k.up ? 1 : 0) - (k.down ? 1 : 0)
      const keyStrafe = (k.right ? 1 : 0) - (k.left ? 1 : 0)
      const fwd = keyFwd !== 0 ? keyFwd : ti ? ti.moveY : 0
      const strafe = keyStrafe !== 0 ? keyStrafe : ti ? ti.moveX : 0

      if (Math.abs(fwd) > 0.05 || Math.abs(strafe) > 0.05) {
        let pullX = (-fwd + strafe) * INV_SQRT2
        let pullZ = (-fwd - strafe) * INV_SQRT2
        const len = Math.hypot(pullX, pullZ) || 1
        if (len > 1 || keyFwd !== 0 || keyStrafe !== 0) {
          pullX /= len
          pullZ /= len
        }
        const steerStrength = 7.2
        s.fishVelX += pullX * steerStrength * dt
        s.fishVelZ += pullZ * steerStrength * dt
      }

      // Water drag & integrate fish offset
      s.fishVelX *= Math.exp(-3.1 * dt)
      s.fishVelZ *= Math.exp(-3.1 * dt)
      s.fishOffsetX += s.fishVelX * dt
      s.fishOffsetZ += s.fishVelZ * dt

      const distFromCenter = Math.hypot(s.fishOffsetX, s.fishOffsetZ)
      const insideCenter = distFromCenter <= targetRadius

      if (insideCenter) {
        s.insideTime = Math.min(CATCH_HOLD_SECONDS, s.insideTime + dt)
        s.outsideTime = Math.max(0, s.outsideTime - dt * 0.85)
      } else {
        s.outsideTime = Math.min(ESCAPE_LIMIT_SECONDS, s.outsideTime + dt)
      }

      s.catchProgress = clamp(s.insideTime / CATCH_HOLD_SECONDS, 0, 1)
      const escapeProgress = clamp(s.outsideTime / ESCAPE_LIMIT_SECONDS, 0, 1)

      // Lost if fish stays outside inner circle for 2.0s OR crosses the outer circle
      if (s.outsideTime >= ESCAPE_LIMIT_SECONDS || distFromCenter >= OUTER_RING_RADIUS) {
        triggerSplash(BOBBER_TARGET_X + s.fishOffsetX, -0.32, BOBBER_TARGET_Z + s.fishOffsetZ, 1.35)
        phaseRef.current = 'lost'
        phaseTimeRef.current = 0
        setShowBiteAlert(false)
        setPhase('lost')
        playFishEscape()
        return
      }

      s.bobberX = BOBBER_TARGET_X + s.fishOffsetX * 0.85
      s.bobberZ = BOBBER_TARGET_Z + s.fishOffsetZ * 0.85
      s.bobberY = insideCenter ? -0.36 : -0.46
      s.fishX = BOBBER_TARGET_X + s.fishOffsetX
      s.fishZ = BOBBER_TARGET_Z + s.fishOffsetZ
      s.fishY = -0.48 + Math.sin(elapsed * 9) * 0.04

      // Update 3D inner circle glow feedback
      if (innerCircleRingMatRef.current) {
        innerCircleRingMatRef.current.color.set(insideCenter ? '#34D399' : '#EF4444')
        innerCircleRingMatRef.current.opacity = insideCenter ? 0.95 : 0.85
      }
      if (innerCircleFillMatRef.current) {
        innerCircleFillMatRef.current.color.set(insideCenter ? '#34D399' : '#EF4444')
        innerCircleFillMatRef.current.opacity = insideCenter ? 0.28 : 0.14
      }

      // Update 3s Catch & 2s Escape timer bars at 60fps
      if (progressElRef.current) {
        progressElRef.current.style.width = `${Math.round(s.catchProgress * 100)}%`
      }
      if (catchTimeElRef.current) {
        catchTimeElRef.current.textContent = `${s.insideTime.toFixed(1)}s / ${CATCH_HOLD_SECONDS.toFixed(0)}s`
      }
      if (escapeElRef.current) {
        escapeElRef.current.style.width = `${Math.round(escapeProgress * 100)}%`
      }
      if (escapeTimeElRef.current) {
        escapeTimeElRef.current.textContent = `${s.outsideTime.toFixed(1)}s / ${ESCAPE_LIMIT_SECONDS.toFixed(0)}s`
      }
      if (statusElRef.current) {
        statusElRef.current.textContent = insideCenter
          ? 'HOLD IN CENTER!'
          : 'OUTSIDE — PULL BACK IN!'
        statusElRef.current.style.color = insideCenter ? '#188896' : '#DC2626'
      }

      if (s.insideTime >= CATCH_HOLD_SECONDS) {
        triggerSplash(s.bobberX, -0.32, s.bobberZ, 1.5)
        phaseRef.current = 'caught'
        phaseTimeRef.current = 0
        setShowBiteAlert(false)
        setPhase('caught')
        playFishCatch()
      }
    } else if (currentPhase === 'lost') {
      const p = clamp(t / 1.15, 0, 1)
      s.fishX += Math.cos(s.swimAngle) * 3.5 * dt
      s.fishZ += Math.sin(s.swimAngle) * 3.5 * dt
      s.fishY -= 0.7 * dt
      s.bobberX += (s.rodX - s.bobberX) * 4.5 * dt
      s.bobberZ += (s.rodZ - s.bobberZ) * 4.5 * dt
      s.bobberY = -0.35 + (s.rodY - 0.1 + 0.35) * p
      if (p >= 1) {
        resetMiniGame()
        setPlayerMode('exploring')
        return
      }
    } else if (currentPhase === 'caught') {
      const p = clamp(t / 0.9, 0, 1)
      const ease = 1 - (1 - p) * (1 - p)
      const targetX = s.rodX
      const targetZ = s.rodZ
      s.bobberX = BOBBER_TARGET_X + (targetX - BOBBER_TARGET_X) * ease
      s.bobberZ = BOBBER_TARGET_Z + (targetZ - BOBBER_TARGET_Z) * ease
      s.bobberY = -0.35 + (s.rodY - 0.1 + 0.35) * ease + Math.sin(p * Math.PI) * 1.35

      s.fishX = s.bobberX
      s.fishY = s.bobberY - 0.12
      s.fishZ = s.bobberZ

      if (p >= 1) {
        const caughtProj = projectRef.current
        resetMiniGame()
        recordFishCatch(caughtProj.id)
        setPlayerMode('exploring')
        openPanel('project', caughtProj.id)
        return
      }
    }

    // 2. Update 3D line between rod tip and bobber (zero allocations)
    if (lineMeshRef.current) {
      _originVec.set(s.rodX, s.rodY, s.rodZ)
      _targetVec.set(s.bobberX, s.bobberY + 0.06, s.bobberZ)
      _dirVec.subVectors(_targetVec, _originVec)
      const dist = _dirVec.length()
      if (dist > 0.001) {
        _midVec.addVectors(_originVec, _targetVec).multiplyScalar(0.5)
        _dirVec.divideScalar(dist)
        _lineQuat.setFromUnitVectors(_upVec, _dirVec)
        lineMeshRef.current.position.copy(_midVec)
        lineMeshRef.current.quaternion.copy(_lineQuat)
        lineMeshRef.current.scale.set(1, dist, 1)
      }
    }

    // 3. Update bobber transform
    if (bobberGroupRef.current) {
      bobberGroupRef.current.position.set(s.bobberX, s.bobberY, s.bobberZ)
      bobberGroupRef.current.rotation.z = Math.sin(elapsed * 4) * 0.1
    }

    // 4. Update swimming project-fish transform
    if (fishGroupRef.current) {
      const showFish =
        currentPhase === 'waiting' ||
        currentPhase === 'biting' ||
        currentPhase === 'reeling' ||
        currentPhase === 'caught'
      fishGroupRef.current.visible = showFish
      if (showFish) {
        const dx = s.bobberX - s.fishX
        const dz = s.bobberZ - s.fishZ
        fishGroupRef.current.position.set(s.fishX, s.fishY, s.fishZ)
        if (currentPhase === 'waiting') {
          fishGroupRef.current.rotation.y = Math.atan2(dx, dz)
        } else {
          fishGroupRef.current.rotation.y = Math.sin(elapsed * 9) * 0.65
        }
      }
    }
    if (fishTailRef.current) {
      fishTailRef.current.rotation.y = Math.sin(elapsed * 11) * 0.45
    }

    // 5. Update splash ring & droplet pool
    if (s.ringActive && splashRingRef.current && splashRingMatRef.current) {
      s.ringAge += dt
      const rp = s.ringAge / s.ringMaxAge
      if (rp >= 1) {
        s.ringActive = false
        splashRingRef.current.visible = false
      } else {
        splashRingRef.current.visible = true
        splashRingRef.current.position.set(s.bobberX, -0.32, s.bobberZ)
        const sc = 0.45 + rp * 2.4
        splashRingRef.current.scale.set(sc, sc, 1)
        splashRingMatRef.current.opacity = (1 - rp) * 0.85
      }
    }

    for (let i = 0; i < splashPool.length; i++) {
      const p = splashPool[i]
      const mesh = splashDropRefs.current[i]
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
      p.vy -= 5.8 * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.z += p.vz * dt
      const life = p.age / p.maxAge
      const sc = p.scale * Math.sin(Math.min(1, life) * Math.PI)
      mesh.visible = true
      mesh.position.set(p.x, p.y, p.z)
      mesh.scale.setScalar(Math.max(0.01, sc))
    }
  })

  if (phase === 'idle') return null

  const fishColor = activeProject?.fishColor || '#38BDF8'
  const accentColor = activeProject?.accentColor || '#7DD3FC'

  return (
    <group>
      {/* Concentric Hay-Day Fishing Circles on the Water Surface */}
      <group position={[BOBBER_TARGET_X, -0.322, BOBBER_TARGET_Z]}>
        {/* Outer pond arena ring */}
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[OUTER_RING_RADIUS, 48]} />
          <meshBasicMaterial color="#E6FCFF" transparent opacity={0.14} depthWrite={false} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 0]}>
          <ringGeometry args={[OUTER_RING_RADIUS - 0.14, OUTER_RING_RADIUS, 56]} />
          <meshBasicMaterial color="#FFFFFF" transparent opacity={0.78} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>

        {/* Inner Center Target Catch Circle */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.006, 0]}>
          <circleGeometry args={[circleTier.radius, 40]} />
          <meshBasicMaterial
            ref={innerCircleFillMatRef}
            color="#FFFFFF"
            transparent
            opacity={0.14}
            depthWrite={false}
          />
        </mesh>
        <mesh ref={innerCircleRingRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.009, 0]}>
          <ringGeometry args={[circleTier.radius - 0.065, circleTier.radius, 48]} />
          <meshBasicMaterial
            ref={innerCircleRingMatRef}
            color="#FBBF24"
            transparent
            opacity={0.88}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
      </group>

      {/* Glowing fishing line */}
      <mesh ref={lineMeshRef}>
        <cylinderGeometry args={[0.01, 0.01, 1, 6]} />
        <meshBasicMaterial color="#9FF8FF" transparent opacity={0.9} />
      </mesh>

      {/* Glowing bobber */}
      <group ref={bobberGroupRef}>
        <mesh position={[0, 0.04, 0]}>
          <sphereGeometry args={[0.095, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
          <meshStandardMaterial color="#FF5242" emissive="#FF3B28" emissiveIntensity={0.75} roughness={0.25} />
        </mesh>
        <mesh position={[0, 0.04, 0]}>
          <sphereGeometry args={[0.095, 12, 8, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5]} />
          <meshStandardMaterial color="#FBF4E4" emissive="#9FF8FF" emissiveIntensity={0.45} roughness={0.25} />
        </mesh>
        <mesh position={[0, 0.14, 0]}>
          <cylinderGeometry args={[0.012, 0.016, 0.1, 6]} />
          <meshStandardMaterial color="#9FF8FF" emissive="#2EE8FF" emissiveIntensity={1.4} />
        </mesh>
      </group>

      {/* Glowing project-fish swimming to the bobber */}
      <group ref={fishGroupRef} visible={false}>
        <mesh scale={[0.18, 0.21, 0.38]}>
          <sphereGeometry args={[1, 12, 10]} />
          <meshStandardMaterial
            color={fishColor}
            emissive={accentColor}
            emissiveIntensity={0.75}
            roughness={0.25}
          />
        </mesh>
        <mesh position={[0, 0.18, -0.04]} rotation={[-0.35, 0, 0]}>
          <coneGeometry args={[0.08, 0.22, 4]} />
          <meshStandardMaterial color={accentColor} emissive={accentColor} emissiveIntensity={1.3} />
        </mesh>
        <group ref={fishTailRef} position={[0, 0, -0.34]}>
          <mesh position={[0, 0, -0.1]} rotation={[-Math.PI / 2, 0, 0]}>
            <coneGeometry args={[0.12, 0.24, 4]} />
            <meshStandardMaterial color={accentColor} emissive={accentColor} emissiveIntensity={1.3} />
          </mesh>
        </group>
      </group>

      {/* Splash ring & water droplets */}
      <mesh ref={splashRingRef} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[0.32, 0.48, 28]} />
        <meshBasicMaterial
          ref={splashRingMatRef}
          color="#CFFBFF"
          transparent
          opacity={0.85}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
      {splashPool.map((_, idx) => (
        <mesh
          key={`fish-splash-${idx}`}
          ref={(el) => {
            splashDropRefs.current[idx] = el
          }}
          geometry={dropGeom}
          visible={false}
        >
          <meshStandardMaterial color="#9FF8FF" emissive="#2EE8FF" emissiveIntensity={0.7} roughness={0.15} />
        </mesh>
      ))}

      {/* World-space `! BITE!` alert above bobber */}
      {showBiteAlert && (
        <Html position={[BOBBER_TARGET_X, 0.72, BOBBER_TARGET_Z]} center zIndexRange={[35, 0]}>
          <div
            style={{
              pointerEvents: 'none',
              background: '#E8B84B',
              color: '#223038',
              border: '2px solid #FBF4E4',
              borderRadius: '999px',
              padding: '4px 14px',
              fontWeight: 900,
              fontSize: '15px',
              letterSpacing: '0.04em',
              whiteSpace: 'nowrap',
              boxShadow: '0 6px 18px rgba(0,0,0,0.35)',
              transform: 'scale(1.08)',
            }}
          >
            ! BITE!
          </div>
        </Html>
      )}

      {/* Zelda-inspired Tension / Catch Bar Overlay */}
      <Html fullscreen zIndexRange={[40, 0]}>
        <div
          style={{
            position: 'fixed',
            inset: 0,
            pointerEvents: 'none',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'flex-end',
            alignItems: 'center',
            paddingBottom: 'clamp(56px, 9vh, 92px)',
            fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
            userSelect: 'none',
          }}
        >
          {phase === 'reeling' ? (
            <div
              style={{
                pointerEvents: 'auto',
                width: 'min(390px, 88vw)',
                background: 'rgba(251, 244, 228, 0.94)',
                backdropFilter: 'blur(8px)',
                WebkitBackdropFilter: 'blur(8px)',
                border: '2px solid #E8B84B',
                borderRadius: '18px',
                padding: '12px 16px',
                boxShadow: '0 14px 36px rgba(20, 30, 36, 0.36)',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                <span style={{ fontWeight: 800, fontSize: '13px', color: '#223038' }}>
                  {circleTier.label} Circle
                </span>
                <span
                  ref={statusElRef}
                  style={{ fontWeight: 800, fontSize: '11.5px', color: '#B5831F', letterSpacing: '0.02em' }}
                >
                  STEER BACK TO CENTER!
                </span>
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation()
                    cancelFishing()
                  }}
                  style={{
                    cursor: 'pointer',
                    background: 'rgba(34, 48, 56, 0.1)',
                    color: '#223038',
                    border: '1px solid rgba(34, 48, 56, 0.25)',
                    borderRadius: '999px',
                    padding: '3px 10px',
                    fontSize: '11px',
                    fontWeight: 700,
                  }}
                >
                  Cancel
                </button>
              </div>

              {/* 3.0s Catch Timer Bar */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ minWidth: '48px', fontSize: '11px', fontWeight: 700, color: '#188896' }}>Catch</span>
                <div
                  style={{
                    flex: 1,
                    height: '11px',
                    borderRadius: '999px',
                    background: 'rgba(34, 48, 56, 0.16)',
                    border: '1px solid rgba(44, 200, 219, 0.5)',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    ref={progressElRef}
                    style={{
                      width: '0%',
                      height: '100%',
                      borderRadius: '999px',
                      background: 'linear-gradient(90deg, #34D399, #2EE8FF)',
                    }}
                  />
                </div>
                <span
                  ref={catchTimeElRef}
                  style={{ minWidth: '54px', textAlign: 'right', fontSize: '11px', fontWeight: 800, color: '#223038' }}
                >
                  0.0s / 3s
                </span>
              </div>

              {/* 2.0s Escape Timer Bar */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ minWidth: '48px', fontSize: '11px', fontWeight: 700, color: '#B91C1C' }}>Escape</span>
                <div
                  style={{
                    flex: 1,
                    height: '9px',
                    borderRadius: '999px',
                    background: 'rgba(34, 48, 56, 0.16)',
                    border: '1px solid rgba(239, 68, 68, 0.45)',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    ref={escapeElRef}
                    style={{
                      width: '0%',
                      height: '100%',
                      borderRadius: '999px',
                      background: 'linear-gradient(90deg, #F59E0B, #EF4444)',
                    }}
                  />
                </div>
                <span
                  ref={escapeTimeElRef}
                  style={{ minWidth: '54px', textAlign: 'right', fontSize: '11px', fontWeight: 800, color: '#B91C1C' }}
                >
                  0.0s / 2s
                </span>
              </div>

              <div style={{ textAlign: 'center', fontSize: '11px', fontWeight: 600, color: '#4A5D68' }}>
                Use <strong>Arrow Keys</strong> or <strong>Joypad</strong> to keep fish inside — don&apos;t let it leave the outer ring!
              </div>
            </div>
          ) : (
            <div
              style={{
                pointerEvents: 'auto',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '10px',
                background: 'rgba(34, 48, 56, 0.92)',
                color: '#FBF4E4',
                border: `1.5px solid ${phase === 'lost' ? '#EF4444' : '#E8B84B'}`,
                borderRadius: '999px',
                padding: '7px 14px 7px 16px',
                fontSize: '12px',
                fontWeight: 700,
                boxShadow: '0 8px 22px rgba(20, 30, 36, 0.34)',
              }}
            >
              <span>
                {phase === 'casting'
                  ? 'Casting line...'
                  : phase === 'waiting'
                    ? 'Waiting for a bite...'
                    : phase === 'biting'
                      ? 'BITE!'
                      : phase === 'lost'
                        ? 'Fish escaped the outer circle!'
                        : `Caught! ${activeProject?.title || 'Project'}!`}
              </span>
              {phase !== 'caught' && phase !== 'lost' && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    cancelFishing()
                  }}
                  style={{
                    cursor: 'pointer',
                    background: 'rgba(251, 244, 228, 0.14)',
                    color: '#FBF4E4',
                    border: '1px solid rgba(232, 184, 75, 0.5)',
                    borderRadius: '999px',
                    padding: '2px 9px',
                    fontSize: '11px',
                    fontWeight: 700,
                  }}
                >
                  Cancel
                </button>
              )}
            </div>
          )}
        </div>
      </Html>
    </group>
  )
}

export default FishingMiniGame
