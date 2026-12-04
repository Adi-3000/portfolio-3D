import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import {
  ExplorerHero,
  HangGlider,
  GoldenPuppy,
  Chicken,
  FlyingBird,
  BirdFlock,
  IslandTerrain,
  WoodenFootbridge,
  SkyAndFloatingIslands,
  StylizedTree,
  BushCluster,
  FernCluster,
  SwayingGrassPatch,
  WildflowerCluster,
  CobblestonePath,
  IslandConnectedPaths,
  RockCluster,
  IslandDenseFoliage,
  CampfireZone,
  CropFarmZone,
  ChickenFarmZone,
  RuneShrineZone,
  LookoutTowerZone,
  FishingAndDiveZone,
  ProjectFish,
} from './index.js'
import {
  getPainterlyGrassTexture,
  getPainterlyGrassBump,
  getEarthStrataTexture,
} from './utils/stylizedMaterials.js'

const VIEWS = [
  { id: 'island', label: 'Full Island Diorama', cam: [34, 28, 34], target: [0, -0.8, 0.5] },
  { id: 'sky', label: 'SkyAndFloatingIslands', cam: [64, 28, 68], target: [0, -1, -4] },
  { id: 'hero', label: 'ExplorerHero', cam: [2.4, 1.5, 2.8], target: [0, 0.8, 0] },
  { id: 'glider', label: 'HangGlider', cam: [3.2, 1.6, 3.2], target: [0, 0.5, 0] },
  { id: 'companions', label: 'Puppy, Chickens & Birds', cam: [2.9, 1.5, 3.1], target: [0, 0.55, 0] },
  { id: 'campfire', label: 'CampfireZone', cam: [6.0, 4.5, 6.2], target: [0, 0.4, 0] },
  { id: 'cropfarm', label: 'CropFarmZone', cam: [7.5, 5.2, 7.5], target: [0, 0.4, 0] },
  { id: 'chickenfarm', label: 'ChickenFarmZone', cam: [7.2, 4.8, 7.2], target: [0, 0.5, 0] },
  { id: 'runeshrine', label: 'RuneShrineZone', cam: [6.8, 4.6, 6.8], target: [0, 1.2, 0] },
  { id: 'lookout', label: 'LookoutTowerZone', cam: [7.8, 5.6, 7.8], target: [0, 2.4, 0] },
  { id: 'fishing', label: 'FishingAndDiveZone', cam: [11.5, 3.2, 12.0], target: [0, -3.2, 0] },
  { id: 'foliage', label: 'World Foliage & Props', cam: [9.5, 5.2, 9.5], target: [0, 0.8, 0] },
]

function CameraResetter({ viewId }) {
  const controlsRef = useRef(null)

  useEffect(() => {
    const view = VIEWS.find((v) => v.id === viewId) || VIEWS[0]
    const controls = controlsRef.current
    if (controls) {
      controls.object.position.set(view.cam[0], view.cam[1], view.cam[2])
      controls.target.set(view.target[0], view.target[1], view.target[2])
      controls.update()
    }
  }, [viewId])

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      maxPolarAngle={Math.PI * 0.65}
      minDistance={1.5}
      maxDistance={85}
    />
  )
}

function InspectionPedestal({ radius = 4.5 }) {
  const { grassTex, grassBump, earthTex } = useMemo(
    () => ({
      grassTex: getPainterlyGrassTexture(Math.max(2, Math.round(radius * 0.8))),
      grassBump: getPainterlyGrassBump(Math.max(2, Math.round(radius * 0.8))),
      earthTex: getEarthStrataTexture(4, 1),
    }),
    [radius]
  )

  return (
    <group>
      <mesh position={[0, -0.04, 0]} receiveShadow>
        <cylinderGeometry args={[radius, radius + 0.14, 0.08, 36]} />
        <meshStandardMaterial
          color="#FFFFFF"
          map={grassTex}
          bumpMap={grassBump}
          bumpScale={0.03}
          roughness={0.85}
          metalness={0}
        />
      </mesh>
      <mesh position={[0, -0.17, 0]} receiveShadow>
        <cylinderGeometry args={[radius + 0.1, radius + 0.34, 0.18, 36]} />
        <meshStandardMaterial color="#FFFFFF" map={earthTex} roughness={0.88} metalness={0} />
      </mesh>
    </group>
  )
}

function FullIslandDiorama({
  showGliderAbove = true,
  sunRayIntensity = 0.28,
  showClouds = true,
  showFloatingIslands = true,
  showBirds = true,
}) {
  return (
    <group>
      <SkyAndFloatingIslands
        sunRayIntensity={sunRayIntensity}
        showClouds={showClouds}
        showFloatingIslands={showFloatingIslands}
        showBirds={showBirds}
      />
      <IslandTerrain />

      {/* Coastal Seagulls & Meadow Songbirds soaring above the island */}
      {showBirds && (
        <group>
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
        </group>
      )}

      {/* Central Meadow: Campfire ("About Me") + Hero + Puppy */}
      <CampfireZone position={[0, 0, 0.5]} scale={1.15} />
      <ExplorerHero pose="idle" position={[1.95, 0, 1.85]} rotation={[0, -0.55, 0]} />
      <GoldenPuppy state="happy" position={[2.75, 0, 2.25]} rotation={[0, -0.75, 0]} />

      {/* West Valley: Vegetable Crop Farm */}
      <CropFarmZone position={[-14.2, 0, 3.2]} rotation={[0, 0.18, 0]} />

      {/* East Orchard: Chicken Farm (includes 7 animated chickens inside yard) */}
      <ChickenFarmZone position={[13.8, 0, 1.4]} rotation={[0, -0.15, 0]} scale={1.08} />

      {/* NW Sacred Grove: Ancient Rune Shrine ("Skills") */}
      <RuneShrineZone position={[-13.0, 0.7, -12.5]} rotation={[0, 0.25, 0]} scale={1.22} />

      {/* NE High Ridge: Lookout Tower ("Experience") + Optional Gliding Hero */}
      <LookoutTowerZone position={[13.2, 2.6, -13.0]} rotation={[0, -0.35, 0]} scale={1.2} />
      {showGliderAbove && (
        <ExplorerHero
          pose="gliding"
          position={[8.5, 8.8, -8.5]}
          rotation={[0.08, -0.55, -0.06]}
        />
      )}

      {/* South Cove: Fishing Pier & Underwater Dive Zone ("Projects") */}
      <FishingAndDiveZone position={[8.2, 0, 14.8]} viewMode="both" divingDepth={0.35} />

      {/* 5 Continuous Connected Cobblestone & Packed-Earth Paths */}
      <IslandConnectedPaths />

      {/* Dense Lush Island Foliage (trees, berry bushes, ferns, boulders, grass & wildflowers) */}
      <IslandDenseFoliage />
    </group>
  )
}

export function AssetShowcase() {
  const [activeView, setActiveView] = useState('island')
  const [heroPose, setHeroPose] = useState('idle')
  const [heroShowGlider, setHeroShowGlider] = useState(false)
  const [heroGliderState, setHeroGliderState] = useState('deployed')
  const [gliderState, setGliderState] = useState('deployed')
  const [puppyState, setPuppyState] = useState('happy')
  const [campfireLit, setCampfireLit] = useState(true)
  const [fishingViewMode, setFishingViewMode] = useState('both')
  const [divingDepth, setDivingDepth] = useState(0.35)
  const [showIslandGlider, setShowIslandGlider] = useState(true)
  const [sunRayIntensity, setSunRayIntensity] = useState(0.28)
  const [showClouds, setShowClouds] = useState(true)
  const [showFloatingIslands, setShowFloatingIslands] = useState(true)
  const [showBirds, setShowBirds] = useState(true)

  const isSkyView = activeView === 'island' || activeView === 'sky'

  return (
    <div style={{ position: 'relative', width: '100vw', height: '100vh', overflow: 'hidden' }}>
      <Canvas shadows dpr={[1, 2]} camera={{ position: [24, 21, 24], fov: 40 }}>
        <color attach="background" args={[isSkyView ? '#f8d59c' : '#B9E2F5']} />
        {isSkyView && <fogExp2 attach="fog" args={['#f8d59c', 0.0028]} />}

        <ambientLight intensity={0.28} color="#fff3dc" />
        <hemisphereLight args={['#fff1d0', '#8ab346', 1.1]} />
        <directionalLight
          position={[20, 28, 16]}
          intensity={2.2}
          color="#ffe6b8"
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-camera-near={1}
          shadow-camera-far={85}
          shadow-camera-left={-23}
          shadow-camera-right={23}
          shadow-camera-top={23}
          shadow-camera-bottom={-23}
          shadow-bias={-0.0005}
          shadow-normalBias={0.03}
        />
        <directionalLight position={[-18, 15, -18]} intensity={0.75} color="#b8e2ff" />

        <CameraResetter viewId={activeView} />

        {activeView === 'island' && (
          <FullIslandDiorama
            showGliderAbove={showIslandGlider}
            sunRayIntensity={sunRayIntensity}
            showClouds={showClouds}
            showFloatingIslands={showFloatingIslands}
            showBirds={showBirds}
          />
        )}

        {activeView === 'sky' && (
          <SkyAndFloatingIslands
            sunRayIntensity={sunRayIntensity}
            showClouds={showClouds}
            showFloatingIslands={showFloatingIslands}
            showBirds={showBirds}
          />
        )}

        {activeView === 'hero' && (
          <group>
            <InspectionPedestal radius={1.6} />
            <ExplorerHero
              pose={heroPose}
              showGlider={heroShowGlider}
              gliderState={heroGliderState}
              position={[0, heroPose === 'gliding' || heroPose === 'diving' ? 0.9 : 0, 0]}
            />
          </group>
        )}

        {activeView === 'glider' && (
          <group>
            <InspectionPedestal radius={2.2} />
            <HangGlider state={gliderState} position={[0, gliderState === 'deployed' ? 0.8 : 0, 0]} />
          </group>
        )}

        {activeView === 'companions' && (
          <group>
            <InspectionPedestal radius={2.4} />
            <GoldenPuppy state={puppyState} runRadius={0.62} position={[-0.75, 0, 0.2]} rotation={[0, 0.3, 0]} />
            <Chicken variant="white" behavior="pecking" roamRadius={0.32} phaseOffset={0.0} position={[0.45, 0, 0.45]} rotation={[0, -0.2, 0]} />
            <Chicken variant="brown" behavior="walking" roamRadius={0.42} phaseOffset={1.2} position={[1.15, 0, -0.25]} rotation={[0, -0.5, 0]} />
            <Chicken variant="white" behavior="hopping" roamRadius={0.35} phaseOffset={2.4} position={[0.25, 0, -0.85]} rotation={[0, 0.4, 0]} />
            <FlyingBird variant="seagull" radiusX={1.1} radiusZ={0.8} verticalAmp={0.18} speed={0.85} figureEight position={[0, 1.55, 0]} scale={1.15} />
            <FlyingBird variant="bluebird" radiusX={0.85} radiusZ={0.7} verticalAmp={0.15} speed={1.05} phaseOffset={1.7} position={[0, 1.28, 0]} scale={1.1} />
            <FlyingBird variant="goldfinch" radiusX={0.95} radiusZ={0.75} verticalAmp={0.16} speed={0.95} phaseOffset={3.2} position={[0, 1.4, 0]} scale={1.05} />
          </group>
        )}

        {activeView === 'campfire' && (
          <group>
            <InspectionPedestal radius={3.6} />
            <CampfireZone isLit={campfireLit} />
          </group>
        )}

        {activeView === 'cropfarm' && (
          <group>
            <InspectionPedestal radius={4.5} />
            <CropFarmZone />
          </group>
        )}

        {activeView === 'chickenfarm' && (
          <group>
            <InspectionPedestal radius={4.2} />
            <ChickenFarmZone includeChickens />
          </group>
        )}

        {activeView === 'runeshrine' && (
          <group>
            <InspectionPedestal radius={4.0} />
            <RuneShrineZone />
          </group>
        )}

        {activeView === 'lookout' && (
          <group>
            <InspectionPedestal radius={4.0} />
            <LookoutTowerZone />
          </group>
        )}

        {activeView === 'fishing' && (
          <FishingAndDiveZone viewMode={fishingViewMode} divingDepth={divingDepth} />
        )}

        {activeView === 'foliage' && (
          <group>
            <InspectionPedestal radius={6.0} />
            <StylizedTree variant="oak" height={4.4} position={[-3.2, 0, -2.0]} />
            <StylizedTree variant="pine" height={3.8} position={[3.2, 0, -2.2]} />
            <BushCluster berries position={[-1.4, 0, -1.6]} />
            <FernCluster position={[-0.2, 0, -0.9]} />
            <RockCluster variant={0} position={[1.4, 0, -1.5]} />
            <SwayingGrassPatch count={75} radius={1.9} position={[-2.4, 0, 1.4]} />
            <WildflowerCluster count={24} spread={1.3} position={[-0.5, 0, 2.0]} />
            <CobblestonePath points={[[-1.8, 0, 3.2], [0, 0, 3.2], [1.8, 0, 3.2]]} width={1.1} />
            <WoodenFootbridge position={[2.8, 0, 1.4]} rotation={[0, -0.4, 0]} />
            <ProjectFish position={[0, 1.2, 0.2]} swimRadius={1.1} />
          </group>
        )}
      </Canvas>

      {/* Lightweight Top-Left Showcase Inspector Switcher */}
      <div
        style={{
          position: 'absolute',
          top: 14,
          left: 14,
          width: 256,
          background: 'rgba(20, 28, 34, 0.82)',
          backdropFilter: 'blur(8px)',
          color: '#F4F7F5',
          borderRadius: 12,
          padding: '12px 14px',
          fontSize: 13,
          boxShadow: '0 8px 24px rgba(0, 0, 0, 0.28)',
          border: '1px solid rgba(255, 255, 255, 0.14)',
        }}
      >
        <div style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 8, color: '#FFE3B3' }}>
          3D Asset & Diorama Showcase
        </div>

        <label style={{ display: 'block', fontSize: 11.5, color: '#B8C7CC', marginBottom: 4 }}>
          View / Asset
        </label>
        <select
          value={activeView}
          onChange={(e) => setActiveView(e.target.value)}
          style={{
            width: '100%',
            padding: '6px 8px',
            borderRadius: 7,
            border: '1px solid rgba(255,255,255,0.2)',
            background: '#1E2A31',
            color: '#F4F7F5',
            fontSize: 12.5,
            cursor: 'pointer',
          }}
        >
          {VIEWS.map((v) => (
            <option key={v.id} value={v.id}>
              {v.label}
            </option>
          ))}
        </select>

        {isSkyView && (
          <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 7 }}>
            {activeView === 'island' && (
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 12 }}>
                <input
                  type="checkbox"
                  checked={showIslandGlider}
                  onChange={(e) => setShowIslandGlider(e.target.checked)}
                />
                Show Gliding Hero Above
              </label>
            )}
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 12 }}>
              <input
                type="checkbox"
                checked={showFloatingIslands}
                onChange={(e) => setShowFloatingIslands(e.target.checked)}
              />
              Show Floating Sky-Islands
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 12 }}>
              <input
                type="checkbox"
                checked={showClouds}
                onChange={(e) => setShowClouds(e.target.checked)}
              />
              Show Cloud Sea & Moving Clouds
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 12 }}>
              <input
                type="checkbox"
                checked={showBirds}
                onChange={(e) => setShowBirds(e.target.checked)}
              />
              Show Flying Birds
            </label>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: '#B8C7CC', marginBottom: 2 }}>
                <span>Sun Rays</span>
                <span>{Math.round(sunRayIntensity * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={0.6}
                step={0.02}
                value={sunRayIntensity}
                onChange={(e) => setSunRayIntensity(parseFloat(e.target.value))}
                style={{ width: '100%', cursor: 'pointer' }}
              />
            </div>
          </div>
        )}

        {activeView === 'hero' && (
          <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontSize: 11.5, color: '#B8C7CC' }}>Pose</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
              {['idle', 'running', 'petting', 'gliding', 'diving'].map((p) => (
                <button
                  key={p}
                  onClick={() => setHeroPose(p)}
                  style={{
                    padding: '4px 8px',
                    borderRadius: 6,
                    border: 'none',
                    cursor: 'pointer',
                    fontSize: 11.5,
                    background: heroPose === p ? '#2EE8FF' : '#2A3942',
                    color: heroPose === p ? '#0F1A20' : '#E6EFF2',
                    fontWeight: heroPose === p ? 700 : 500,
                  }}
                >
                  {p}
                </button>
              ))}
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 12 }}>
              <input
                type="checkbox"
                checked={heroShowGlider}
                onChange={(e) => setHeroShowGlider(e.target.checked)}
              />
              Attach Glider (showGlider)
            </label>
            {heroShowGlider && (
              <div style={{ display: 'flex', gap: 6 }}>
                {['deployed', 'collapsed'].map((s) => (
                  <button
                    key={s}
                    onClick={() => setHeroGliderState(s)}
                    style={{
                      flex: 1,
                      padding: '4px 6px',
                      borderRadius: 6,
                      border: 'none',
                      cursor: 'pointer',
                      fontSize: 11.5,
                      background: heroGliderState === s ? '#64A4D4' : '#2A3942',
                      color: heroGliderState === s ? '#0D1820' : '#E6EFF2',
                      fontWeight: 600,
                    }}
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {activeView === 'glider' && (
          <div style={{ marginTop: 10, display: 'flex', gap: 6 }}>
            {['deployed', 'collapsed'].map((s) => (
              <button
                key={s}
                onClick={() => setGliderState(s)}
                style={{
                  flex: 1,
                  padding: '5px 8px',
                  borderRadius: 6,
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: 12,
                  background: gliderState === s ? '#64A4D4' : '#2A3942',
                  color: gliderState === s ? '#0D1820' : '#E6EFF2',
                  fontWeight: 600,
                }}
              >
                {s}
              </button>
            ))}
          </div>
        )}

        {activeView === 'companions' && (
          <div style={{ marginTop: 10, display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            {['idle', 'happy', 'running', 'sitting'].map((s) => (
              <button
                key={s}
                onClick={() => setPuppyState(s)}
                style={{
                  flex: '1 1 45%',
                  padding: '5px 8px',
                  borderRadius: 6,
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: 11.5,
                  background: puppyState === s ? '#F3B749' : '#2A3942',
                  color: puppyState === s ? '#1A1308' : '#E6EFF2',
                  fontWeight: 600,
                }}
              >
                Puppy: {s}
              </button>
            ))}
          </div>
        )}

        {activeView === 'campfire' && (
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10, cursor: 'pointer', fontSize: 12 }}>
            <input
              type="checkbox"
              checked={campfireLit}
              onChange={(e) => setCampfireLit(e.target.checked)}
            />
            Fire Lit
          </label>
        )}

        {activeView === 'fishing' && (
          <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontSize: 11.5, color: '#B8C7CC' }}>View Mode</div>
            <div style={{ display: 'flex', gap: 5 }}>
              {['both', 'surface', 'underwater'].map((m) => (
                <button
                  key={m}
                  onClick={() => setFishingViewMode(m)}
                  style={{
                    flex: 1,
                    padding: '4px 6px',
                    borderRadius: 6,
                    border: 'none',
                    cursor: 'pointer',
                    fontSize: 11.5,
                    background: fishingViewMode === m ? '#3FD4E6' : '#2A3942',
                    color: fishingViewMode === m ? '#0A1E24' : '#E6EFF2',
                    fontWeight: fishingViewMode === m ? 700 : 500,
                  }}
                >
                  {m}
                </button>
              ))}
            </div>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: '#B8C7CC', marginBottom: 2 }}>
                <span>Diving Depth</span>
                <span>{Math.round(divingDepth * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={divingDepth}
                onChange={(e) => setDivingDepth(parseFloat(e.target.value))}
                style={{ width: '100%', cursor: 'pointer' }}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default AssetShowcase
