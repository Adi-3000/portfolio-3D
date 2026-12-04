import { useCallback, useEffect, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { useWorld } from '../context/WorldContext.jsx'
import { isTouchDevice } from '../utils/fullscreenLandscape.js'
import { IsometricCamera } from './IsometricCamera.jsx'
import { PlayerController } from './PlayerController.jsx'
import { WorldInteractions } from './WorldInteractions.jsx'
import { UnderwaterDiveController } from './UnderwaterDiveController.jsx'
import { FishingMiniGame } from './FishingMiniGame.jsx'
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

export function PortfolioWorld() {
  const {
    playerPosRef,
    walkTargetRef,
    playerMode,
    diveDepth,
    activePanel,
    incrementCrops,
    incrementEggs,
  } = useWorld()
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
        dpr={isMobile ? [1, 1.25] : [1, 2]}
        gl={{ antialias: !isMobile, powerPreference: 'high-performance' }}
        camera={{ position: [10.55, 8.2, 10.45], fov: 40 }}
      >
        <color attach="background" args={['#f8d59c']} />
        <fogExp2 attach="fog" args={['#f8d59c', 0.0022]} />

        <ambientLight intensity={0.28} color="#fff3dc" />
        <hemisphereLight args={['#fff1d0', '#8ab346', 1.1]} />
        <directionalLight
          position={[36, 48, 28]}
          intensity={2.2}
          color="#ffe6b8"
          castShadow
          shadow-mapSize={isMobile ? [512, 512] : [2048, 2048]}
          shadow-camera-near={1}
          shadow-camera-far={140}
          shadow-camera-left={-30}
          shadow-camera-right={30}
          shadow-camera-top={30}
          shadow-camera-bottom={-30}
          shadow-bias={-0.0005}
          shadow-normalBias={0.03}
        />
        <directionalLight position={[-32, 22, -32]} intensity={0.75} color="#b8e2ff" />

        <IsometricCamera />
        <SkyAndFloatingIslands sunRayIntensity={0.28} showClouds showFloatingIslands showBirds />

        <group onClick={handleGroundClick}>
          <IslandTerrain />
          <IslandConnectedPaths />
        </group>

        <IslandDenseFoliage />

        <CampfireZone position={[0, 0, 0.5]} scale={1.15} />
        <CrossroadsPostbox position={[3.4, 0, -1.6]} rotation={[0, -0.55, 0]} />
        <GoldenPuppy
          patrol
          patrolCenter={[0, 0.5]}
          playerPosRef={playerPosRef}
          isPetted={pettingActive}
        />
        <CropFarmZone
          position={[-14.2, 0, 3.2]}
          rotation={[0, 0.18, 0]}
        />
        <ChickenFarmZone
          position={[13.8, 0, 1.4]}
          rotation={[0, -0.15, 0]}
          scale={1.08}
          includeChickens
          onCollectEgg={incrementEggs}
        />
        <RuneShrineZone position={[-13.0, 0.7, -12.5]} rotation={[0, 0.25, 0]} scale={1.22} />
        <LookoutTowerZone position={[13.2, 2.6, -13.0]} rotation={[0, -0.35, 0]} scale={1.2} />
        <FishingAndDiveZone position={[8.2, 0, 14.8]} viewMode="both" divingDepth={diveDepth} />

        <BirdFlock
          position={[8.0, 4.8, 13.5]}
          count={5}
          variant="seagull"
          radiusX={7.5}
          radiusZ={6.0}
          verticalAmp={0.7}
          speed={0.4}
          figureEight
          birdScale={1.15}
        />
        <BirdFlock
          position={[-4.5, 5.6, -5.5]}
          count={6}
          variant="songbird"
          radiusX={9.5}
          radiusZ={7.5}
          verticalAmp={0.8}
          speed={0.46}
          figureEight={false}
          phaseOffset={1.4}
          birdScale={1.05}
        />

        <PlayerController pettingActive={pettingActive} />
        <WorldInteractions onPettingChange={setPettingActive} />
        <FishingMiniGame />
        <UnderwaterDiveController />
      </Canvas>
    </div>
  )
}

export default PortfolioWorld
