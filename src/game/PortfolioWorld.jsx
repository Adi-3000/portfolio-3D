import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import * as THREE from 'three'
import { useWorld } from '../context/WorldContext.jsx'
import { isTouchDevice } from '../utils/fullscreenLandscape.js'
import { initAudioUnlockListeners, playPanelOpen, updateAmbientAudio } from '../utils/soundEffects.js'
import { MeadowBunny } from '../models/characters/CompanionsAndFauna.jsx'
import {
  SOLAR_CYCLE_DURATION_SEC,
  createSolarSample,
  sampleSolarCycle,
} from '../utils/solarCycle.js'
import { IsometricCamera } from './IsometricCamera.jsx'
import { PlayerController } from './PlayerController.jsx'
import { WorldInteractions } from './WorldInteractions.jsx'
import { UnderwaterDiveController } from './UnderwaterDiveController.jsx'
const FishingMiniGame = lazy(() => import('./FishingMiniGame.jsx'))
import {
  BirdFlock,
  CampfireZone,
  ChickenFarmZone,
  CropFarmZone,
  FishingAndDiveZone,
  GoldenPuppy,
  IslandConnectedPaths,
  IslandDenseFoliage,
  IslandTerrain,
  LookoutTowerZone,
  RuneShrineZone,
  SkyAndFloatingIslands,
} from '../models/index.js'

function createSignPlankTexture(label) {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 64
  const ctx = c.getContext('2d')

  ctx.fillStyle = '#C9975E'
  ctx.fillRect(0, 0, 256, 64)
  ctx.strokeStyle = '#7C5028'
  ctx.lineWidth = 4
  ctx.strokeRect(2, 2, 252, 60)

  // Subtle wood grain lines
  ctx.strokeStyle = 'rgba(110, 68, 30, 0.22)'
  ctx.lineWidth = 1.5
  for (let y = 12; y < 56; y += 11) {
    ctx.beginPath()
    ctx.moveTo(6, y)
    ctx.lineTo(250, y + (y % 2 === 0 ? 2 : -2))
    ctx.stroke()
  }

  ctx.fillStyle = '#331E0E'
  ctx.font = 'bold 26px system-ui, -apple-system, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, 122, 33)

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

const SIGNPOST_ARMS = [
  { label: 'RUNE SHRINE', y: 1.52, target: [-12.3, -10.4], color: '#D4A36A' },
  { label: 'LOOKOUT TOWER', y: 1.35, target: [11.9, -11.6], color: '#C69258' },
  { label: 'CHICKEN FARM', y: 1.18, target: [10.35, 1.4], color: '#CFA068' },
  { label: 'FISHING PIER', y: 1.01, target: [8.0, 10.75], color: '#C38F55' },
  { label: 'CROP FARM', y: 0.84, target: [-10.45, 4.0], color: '#CC9B62' },
]

function CampfireSignpost({ position = [1.15, 0, -4.15] }) {
  const { openPanel } = useWorld()
  const [hovered, setHovered] = useState(false)
  const armTextures = useMemo(
    () => SIGNPOST_ARMS.map((arm) => createSignPlankTexture(arm.label)),
    []
  )

  useEffect(() => {
    return () => {
      if (hovered) document.body.style.cursor = 'auto'
    }
  }, [hovered])

  return (
    <group
      position={position}
      onClick={(e) => {
        e.stopPropagation()
        playPanelOpen()
        openPanel('worldmap')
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
      {/* Mossy stone collar at post base */}
      <mesh position={[0, 0.06, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.14, 0.19, 0.14, 7]} />
        <meshStandardMaterial color="#7C857A" roughness={0.92} />
      </mesh>
      {/* Main oak signpost */}
      <mesh position={[0, 0.88, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.065, 0.08, 1.72, 8]} />
        <meshStandardMaterial color={hovered ? '#8A5B32' : '#6D4626'} roughness={0.88} />
      </mesh>
      {/* Pointed finial cap */}
      <mesh position={[0, 1.80, 0]} castShadow>
        <coneGeometry args={[0.085, 0.16, 8]} />
        <meshStandardMaterial color="#58371C" roughness={0.86} />
      </mesh>

      {/* 5 angled wooden arrow planks pointing toward each landmark */}
      {SIGNPOST_ARMS.map((arm, idx) => {
        const dx = arm.target[0] - position[0]
        const dz = arm.target[1] - position[2]
        const rotY = -Math.atan2(dz, dx)
        const tex = armTextures[idx]
        return (
          <group key={arm.label} position={[0, arm.y, 0]} rotation={[0, rotY, 0]}>
            <mesh position={[0.34, 0, 0]} castShadow>
              <boxGeometry args={[0.72, 0.14, 0.042]} />
              <meshStandardMaterial color={arm.color} roughness={0.84} />
            </mesh>
            {/* Pointed arrow tip */}
            <mesh position={[0.76, 0, 0]} rotation={[0, 0, -Math.PI / 2]} castShadow>
              <coneGeometry args={[0.088, 0.15, 4]} />
              <meshStandardMaterial color={arm.color} roughness={0.84} />
            </mesh>
            {/* Front & back readable sign faces */}
            <mesh position={[0.35, 0, 0.023]}>
              <planeGeometry args={[0.68, 0.125]} />
              <meshBasicMaterial map={tex} />
            </mesh>
            <mesh position={[0.35, 0, -0.023]} rotation={[0, Math.PI, 0]}>
              <planeGeometry args={[0.68, 0.125]} />
              <meshBasicMaterial map={tex} />
            </mesh>
          </group>
        )
      })}

      {hovered && (
        <Html position={[0, 2.15, 0]} center distanceFactor={11} zIndexRange={[20, 0]}>
          <div
            style={{
              background: 'rgba(244, 230, 198, 0.96)',
              color: '#2E2012',
              border: '1.5px solid #8C5A1B',
              borderRadius: '999px',
              padding: '4px 10px',
              fontSize: '11.5px',
              fontWeight: 700,
              whiteSpace: 'nowrap',
              boxShadow: '0 4px 12px rgba(28, 16, 6, 0.35)',
              pointerEvents: 'none',
            }}
          >
            Click for Island Map
          </div>
        </Html>
      )}
    </group>
  )
}

function CrossroadsPostbox({ position = [3.4, 0, -1.6], rotation = [0, -0.5, 0] }) {
  return (
    <group position={position} rotation={rotation}>
      {/* Timber post */}
      <mesh position={[0, 0.48, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.075, 0.095, 0.96, 8]} />
        <meshStandardMaterial color="#8B5A34" roughness={0.86} />
      </mesh>
      {/* Stone base collar */}
      <mesh position={[0, 0.08, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.16, 0.21, 0.16, 8]} />
        <meshStandardMaterial color="#8B928E" roughness={0.88} />
      </mesh>
      {/* Painted messenger box */}
      <mesh position={[0, 1.0, 0.02]} castShadow receiveShadow>
        <boxGeometry args={[0.38, 0.28, 0.46]} />
        <meshStandardMaterial color="#2C7D8C" roughness={0.68} />
      </mesh>
      {/* Curved roof */}
      <mesh position={[0, 1.15, 0.02]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.19, 0.19, 0.48, 10, 1, false, -Math.PI / 2, Math.PI]} />
        <meshStandardMaterial color="#E8B84B" roughness={0.48} metalness={0.18} />
      </mesh>
      {/* Letter slot & brass flag */}
      <mesh position={[0, 1.02, 0.255]}>
        <boxGeometry args={[0.24, 0.04, 0.02]} />
        <meshStandardMaterial color="#1B252A" roughness={0.5} />
      </mesh>
      <mesh position={[0.21, 1.06, -0.08]} rotation={[0, 0, -0.25]} castShadow>
        <boxGeometry args={[0.025, 0.2, 0.08]} />
        <meshStandardMaterial color="#E24E3B" roughness={0.55} />
      </mesh>
    </group>
  )
}

const _ffDummy = new THREE.Object3D()

const _lanternSolarSample = createSolarSample()

function TwilightFireflies() {
  const { solarPhaseRef } = useWorld()
  const meshRef = useRef(null)
  const matRef = useRef(null)
  const seeds = useMemo(() => {
    const arr = []
    for (let i = 0; i < 42; i++) {
      const a = (i / 42) * Math.PI * 2 + (i % 5) * 0.4
      const r = 1.8 + ((i * 7) % 19) * 1.05
      arr.push({
        bx: Math.cos(a) * r,
        bz: Math.sin(a) * r,
        by: 0.65 + (i % 6) * 0.35,
        speed: 0.55 + (i % 4) * 0.22,
        phase: i * 0.83,
      })
    }
    return arr
  }, [])

  useFrame(({ clock }) => {
    const mesh = meshRef.current
    const mat = matRef.current
    if (!mesh || !mat) return
    sampleSolarCycle(solarPhaseRef.current, _lanternSolarSample)
    const b = Math.max(0, Math.min(1, (_lanternSolarSample.nightFactor - 0.35) / 0.65))
    mesh.visible = b > 0.02
    if (!mesh.visible) return
    mat.opacity = 0.92 * b
    const t = clock.getElapsedTime()
    for (let i = 0; i < seeds.length; i++) {
      const f = seeds[i]
      const px = f.bx + Math.sin(t * f.speed + f.phase) * 0.85
      const pz = f.bz + Math.cos(t * f.speed * 0.85 + f.phase) * 0.85
      const py = f.by + Math.sin(t * 1.4 + f.phase) * 0.28
      const pulse = 0.45 + 0.55 * Math.max(0, Math.sin(t * 2.4 + f.phase * 1.7))
      _ffDummy.position.set(px, py, pz)
      _ffDummy.scale.setScalar((0.045 * pulse + 0.015) * b)
      _ffDummy.updateMatrix()
      mesh.setMatrixAt(i, _ffDummy.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  })

  return (
    <instancedMesh ref={meshRef} args={[null, null, seeds.length]} frustumCulled={false}>
      <sphereGeometry args={[1, 6, 6]} />
      <meshBasicMaterial ref={matRef} color="#E6FF78" transparent opacity={0} />
    </instancedMesh>
  )
}

const LANTERN_SPECS = [
  { pos: [13.2, 6.8, -13.0], color: '#FFB85C', intensity: 4.5, dist: 11 },
  { pos: [7.5, 1.35, 14.3], color: '#FFB85C', intensity: 4.0, dist: 10 },
  { pos: [-13.0, 2.3, -12.5], color: '#5EEAD4', intensity: 4.2, dist: 10 },
  { pos: [-16.4, 1.35, 5.2], color: '#FFD078', intensity: 3.2, dist: 8.5 },
  { pos: [15.69, 1.5, -0.6], color: '#FFD078', intensity: 3.4, dist: 9.0 },
]

function TwilightLanternPools() {
  const { solarPhaseRef } = useWorld()
  const lightRefs = useRef([])
  const glowRefs = useRef([])

  useFrame(() => {
    sampleSolarCycle(solarPhaseRef.current, _lanternSolarSample)
    const b = Math.max(0, Math.min(1, (_lanternSolarSample.nightFactor - 0.25) / 0.75))
    const active = b > 0.015
    for (let i = 0; i < LANTERN_SPECS.length; i++) {
      const light = lightRefs.current[i]
      const glow = glowRefs.current[i]
      if (light) {
        light.visible = active
        light.intensity = LANTERN_SPECS[i].intensity * b
      }
      if (glow) {
        glow.visible = active
        glow.material.opacity = 0.42 * b
      }
    }
  })

  return (
    <group>
      {LANTERN_SPECS.map((l, idx) => (
        <group key={idx} position={l.pos}>
          <pointLight
            ref={(el) => {
              lightRefs.current[idx] = el
            }}
            color={l.color}
            intensity={0}
            distance={l.dist}
            decay={1.8}
          />
          <mesh
            ref={(el) => {
              glowRefs.current[idx] = el
            }}
          >
            <sphereGeometry args={[0.16, 8, 8]} />
            <meshBasicMaterial color={l.color} transparent opacity={0} depthWrite={false} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

const _lightingSample = createSolarSample()

const _diveBgColor = new THREE.Color('#031828')
const _diveFogColor = new THREE.Color('#042034')
const _diveAmbColor = new THREE.Color('#1B6C8C')
const _diveHemiSky = new THREE.Color('#1E82A8')
const _diveHemiGround = new THREE.Color('#041420')
const _diveSunColor = new THREE.Color('#5AC4E8')
const _diveRimColor = new THREE.Color('#2EC4E6')

function DayNightLighting({ isMobile = false, isBalanced = false }) {
  const { solarPhaseRef, solarTargetRef, worldReady, setTimeOfDay, playerMode } = useWorld()
  const ambRef = useRef(null)
  const hemiRef = useRef(null)
  const sunRef = useRef(null)
  const rimRef = useRef(null)
  const lastPhaseLabelRef = useRef('day')

  useFrame(({ scene, gl }, delta) => {
    const dt = Math.min(delta, 0.05)

    if (solarTargetRef.current !== null) {
      let diff = solarTargetRef.current - solarPhaseRef.current
      if (diff > 0.5) diff -= 1
      if (diff < -0.5) diff += 1
      const step = diff * (1 - Math.exp(-2.6 * dt))
      solarPhaseRef.current = (((solarPhaseRef.current + step) % 1) + 1) % 1
      if (Math.abs(diff) <= 0.0025) {
        solarPhaseRef.current = solarTargetRef.current
        solarTargetRef.current = null
      }
    } else if (worldReady) {
      solarPhaseRef.current = (solarPhaseRef.current + dt / SOLAR_CYCLE_DURATION_SEC) % 1
    }

    const sample = sampleSolarCycle(solarPhaseRef.current, _lightingSample)
    const nf = sample.nightFactor
    const nextLabel = nf > 0.5 ? 'twilight' : 'day'
    if (nextLabel !== lastPhaseLabelRef.current) {
      lastPhaseLabelRef.current = nextLabel
      setTimeOfDay(nextLabel)
    }

    if (playerMode === 'diving') {
      if (scene.background && scene.background.isColor) {
        scene.background.copy(_diveBgColor)
      }
      if (scene.fog) {
        if (scene.fog.color) scene.fog.color.copy(_diveFogColor)
        scene.fog.density = 0.068
      }
      gl.toneMappingExposure = 0.92
      if (ambRef.current) {
        ambRef.current.color.copy(_diveAmbColor)
        ambRef.current.intensity = 0.25
      }
      if (hemiRef.current) {
        hemiRef.current.color.copy(_diveHemiSky)
        hemiRef.current.groundColor.copy(_diveHemiGround)
        hemiRef.current.intensity = 0.35
      }
      if (sunRef.current) {
        sunRef.current.color.copy(_diveSunColor)
        sunRef.current.intensity = 0.45
      }
      if (rimRef.current) {
        rimRef.current.color.copy(_diveRimColor)
        rimRef.current.intensity = 0.35
      }
      return
    }

    if (scene.background && scene.background.isColor) {
      scene.background.copy(sample.bg)
    }
    if (scene.fog) {
      if (scene.fog.color) scene.fog.color.copy(sample.fog)
      scene.fog.density = 0.0022
    }
    gl.toneMappingExposure = sample.exposure

    if (ambRef.current) {
      ambRef.current.color.copy(sample.amb)
      ambRef.current.intensity = sample.ambI
    }
    if (hemiRef.current) {
      hemiRef.current.color.copy(sample.hemiSky)
      hemiRef.current.groundColor.copy(sample.hemiGround)
      hemiRef.current.intensity = sample.hemiI
    }
    if (sunRef.current) {
      sunRef.current.color.copy(sample.sun)
      sunRef.current.intensity = sample.sunI
      const arc = solarPhaseRef.current * Math.PI * 2
      sunRef.current.position.set(
        26 * Math.cos(arc) + 14,
        44 - nf * 10,
        24 + 8 * Math.sin(arc)
      )
      if (sunRef.current.shadow) {
        sunRef.current.shadow.intensity = Math.max(0.0, 1.0 - nf)
      }
    }
    if (rimRef.current) {
      rimRef.current.color.copy(sample.rim)
      rimRef.current.intensity = sample.rimI
    }
  })

  return (
    <>
      <color attach="background" args={['#f8d59c']} />
      <fogExp2 attach="fog" args={['#f8d59c', 0.0022]} />
      <ambientLight ref={ambRef} intensity={0.28} color="#fff3dc" />
      <hemisphereLight ref={hemiRef} args={['#fff1d0', '#8ab346', 1.1]} />
      <directionalLight
        ref={sunRef}
        position={[36, 48, 28]}
        intensity={2.2}
        color="#ffe6b8"
        castShadow
        shadow-mapSize={isMobile || isBalanced ? [512, 512] : [1024, 1024]}
        shadow-camera-near={1}
        shadow-camera-far={140}
        shadow-camera-left={-30}
        shadow-camera-right={30}
        shadow-camera-top={30}
        shadow-camera-bottom={-30}
        shadow-bias={-0.0005}
        shadow-normalBias={0.03}
        shadow-radius={2}
      />
      <directionalLight ref={rimRef} position={[-32, 22, -32]} intensity={0.75} color="#b8e2ff" />
    </>
  )
}

const _ambientTargets = {
  background: 0,
  birdsong: 0,
  night: 0,
  campfire: 0,
  ocean: 0,
  gliding: 0,
  underwater: 0,
}

function AmbientAudioController() {
  const { playerPosRef, playerMode, timeOfDay, soundEnabled, worldReady } = useWorld()

  useEffect(() => {
    initAudioUnlockListeners()
  }, [])

  useFrame((_, delta) => {
    if (!worldReady || !soundEnabled) {
      _ambientTargets.background = 0
      _ambientTargets.birdsong = 0
      _ambientTargets.night = 0
      _ambientTargets.campfire = 0
      _ambientTargets.ocean = 0
      _ambientTargets.gliding = 0
      _ambientTargets.underwater = 0
      updateAmbientAudio(_ambientTargets, Math.min(delta, 0.08))
      return
    }

    const pos = playerPosRef.current
    const isDiving = playerMode === 'diving'
    const isGliding = playerMode === 'gliding'
    const isFishing = playerMode === 'fishing'
    const isTwilight = timeOfDay === 'twilight'

    _ambientTargets.background = isTwilight ? 0 : isDiving ? 0.12 : isFishing ? 0.16 : 0.22
    _ambientTargets.birdsong = isDiving || isTwilight ? 0 : 0.2
    _ambientTargets.night = !isDiving && isTwilight ? 0.28 : 0

    const fireDist = Math.hypot(pos.x, pos.z - 0.5)
    _ambientTargets.campfire =
      isDiving || fireDist >= 14 ? 0 : Math.pow(1 - fireDist / 14, 1.6) * 0.36

    const oceanDist = Math.hypot(pos.x - 8.2, pos.z - 14.8)
    _ambientTargets.ocean = isDiving
      ? 0.14
      : oceanDist >= 22
        ? 0
        : Math.pow(1 - oceanDist / 22, 1.4) * 0.32

    _ambientTargets.gliding = isGliding ? 0.34 : 0
    _ambientTargets.underwater = isDiving ? 0.42 : 0

    updateAmbientAudio(_ambientTargets, Math.min(delta, 0.08))
  })

  return null
}

export function PortfolioWorld() {
  const {
    playerPosRef,
    walkTargetRef,
    playerMode,
    activePanel,
    incrementEggs,
    setWorldReady,
    timeOfDay,
    qualityMode,
  } = useWorld()
  const isTwilight = timeOfDay === 'twilight'
  const isBalanced = qualityMode === 'balanced'
  const isDiving = playerMode === 'diving'
  const [pettingActive, setPettingActive] = useState(false)
  const [isMobile, setIsMobile] = useState(() => isTouchDevice())

  useEffect(() => {
    const update = () => setIsMobile(isTouchDevice())
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])

  const handleGroundClick = useCallback(
    (e) => {
      if (playerMode !== 'exploring' || activePanel || !e.point) return
      if (typeof e.delta === 'number' && e.delta > 8) return
      e.stopPropagation()
      walkTargetRef.current = { x: e.point.x, z: e.point.z }
    },
    [playerMode, activePanel, walkTargetRef]
  )

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden' }}>
      <Canvas
        shadows
        dpr={isBalanced ? [1, 1.15] : isMobile ? [1, 1.25] : [1, 1.5]}
        gl={{
          antialias: !isMobile && !isBalanced,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: isTwilight ? 1.0 : 1.06,
        }}
        camera={{ position: [10.55, 8.2, 10.45], fov: 40 }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping
          gl.toneMappingExposure = 1.06
          setWorldReady?.(true)
        }}
      >
        <DayNightLighting isMobile={isMobile} isBalanced={isBalanced} />

        <IsometricCamera />
        {!isDiving && (
          <SkyAndFloatingIslands
            sunRayIntensity={isBalanced ? 0.08 : 0.14}
            showClouds
            showFloatingIslands
            showBirds={!isTwilight}
            timeOfDay={timeOfDay}
          />
        )}
        <TwilightFireflies />
        <TwilightLanternPools />

        <group onClick={handleGroundClick}>
          <IslandTerrain />
          <IslandConnectedPaths />
        </group>

        <IslandDenseFoliage />

        <CampfireZone position={[0, 0, 0.5]} scale={1.15} />
        <CampfireSignpost position={[1.15, 0, -4.15]} />
        <CrossroadsPostbox position={[3.4, 0, -1.6]} rotation={[0, -0.55, 0]} />
        <GoldenPuppy
          patrol
          patrolCenter={[0, 0.5]}
          playerPosRef={playerPosRef}
          isPetted={pettingActive}
        />
        <MeadowBunny position={[-9.5, 0, 7.6]} color="#F5EDE0" phaseOffset={0.4} hopRadius={0.85} />
        <MeadowBunny position={[-8.4, 0, -8.8]} color="#E6D2B8" phaseOffset={2.1} hopRadius={0.85} />
        <MeadowBunny position={[16.8, 0, -4.4]} color="#FFF9F0" phaseOffset={3.8} hopRadius={0.8} />
        <CropFarmZone
          position={[-14.2, 0, 3.2]}
          rotation={[0, 1.35, 0]}
        />
        <ChickenFarmZone
          position={[13.8, 0, 1.4]}
          rotation={[0, -Math.PI / 2, 0]}
          scale={1.08}
          includeChickens
          onCollectEgg={incrementEggs}
        />
        <RuneShrineZone position={[-13.0, 0.7, -12.5]} rotation={[0, 0.25, 0]} scale={1.22} />
        <LookoutTowerZone position={[13.2, 2.6, -13.0]} rotation={[0, -0.35, 0]} scale={1.2} />
        <FishingAndDiveZone position={[8.2, 0, 14.8]} viewMode="both" isDiving={playerMode === 'diving'} />

        {!isTwilight && !isDiving && (
          <>
            <BirdFlock
              position={[8.0, 14.5, 13.5]}
              count={5}
              variant="seagull"
              radiusX={9.5}
              radiusZ={7.5}
              verticalAmp={0.9}
              speed={0.4}
              figureEight
              birdScale={1.15}
            />
            <BirdFlock
              position={[-4.5, 16.0, -5.5]}
              count={6}
              variant="songbird"
              radiusX={11.0}
              radiusZ={8.5}
              verticalAmp={1.0}
              speed={0.46}
              figureEight={false}
              phaseOffset={1.4}
              birdScale={1.05}
            />
          </>
        )}

        <PlayerController pettingActive={pettingActive} />
        <WorldInteractions onPettingChange={setPettingActive} />
        <Suspense fallback={null}>
          <FishingMiniGame />
        </Suspense>
        <UnderwaterDiveController />
        <AmbientAudioController />
      </Canvas>
      {/* Subtle warm golden-hour atmospheric edge vignette */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          background:
            'radial-gradient(ellipse at 50% 50%, rgba(0,0,0,0) 62%, rgba(28, 16, 6, 0.16) 100%)',
        }}
      />
    </div>
  )
}

export default PortfolioWorld
