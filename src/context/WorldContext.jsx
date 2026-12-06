import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { WARP_ZONES } from '../data/portfolioData.js'
import { playPanelOpen, setSoundEnabled as syncAudioEnabled } from '../utils/soundEffects.js'

const WorldContext = createContext(null)

export function WorldProvider({ children }) {
  // Mutable refs for 60fps simulation loops (never mutate React state per frame)
  const playerPosRef = useRef({
    x: 1.95,
    y: 0,
    z: 1.85,
    rotY: -0.55,
    vx: 0,
    vz: 0,
    vy: 0,
    grounded: true,
  })
  const walkTargetRef = useRef(null)
  const diveDepthRef = useRef(0)
  const interactCallbackRef = useRef(null)
  const solarPhaseRef = useRef(0.06) // 0=Morning, 0.26=Afternoon, 0.48=Dusk, 0.68=Night, 0.89=Dawn
  const solarTargetRef = useRef(null)
  const touchInputRef = useRef({
    moveX: 0,
    moveY: 0,
    sprint: false,
    jumpHeld: false,
    jumpPressed: false,
  })

  // UI & game state
  const [nearbyZone, setNearbyZone] = useState(null)
  const [activePanel, setActivePanel] = useState(null)
  const [playerMode, setPlayerMode] = useState('exploring')
  const [caughtFishId, setCaughtFishId] = useState(null)
  const [diveDepth, setDiveDepth] = useState(0)
  const [showAssetShowcase, setShowAssetShowcase] = useState(false)
  const [worldReady, setWorldReady] = useState(false)
  const [soundEnabled, setSoundEnabled] = useState(true)
  const [timeOfDay, setTimeOfDay] = useState('day') // 'day' | 'twilight'
  const [qualityMode, setQualityMode] = useState(() =>
    typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0)
      ? 'balanced'
      : 'high'
  )
  const [discoveredSections, setDiscoveredSections] = useState({
    about: false,
    project: false,
    skills: false,
    experience: false,
    contact: false,
  })
  const [counters, setCounters] = useState({
    pets: 0,
    crops: 0,
    eggs: 0,
    fishCaught: 0,
  })

  const openPanel = useCallback((type, projectId = null) => {
    setActivePanel(projectId ? { type, projectId } : { type })
    playPanelOpen()
    if (type) {
      setDiscoveredSections((prev) => (prev[type] ? prev : { ...prev, [type]: true }))
    }
  }, [])

  useEffect(() => {
    syncAudioEnabled(soundEnabled)
  }, [soundEnabled])

  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => !prev)
  }, [])

  const toggleTimeOfDay = useCallback(() => {
    setTimeOfDay((prev) => {
      const next = prev === 'day' ? 'twilight' : 'day'
      solarTargetRef.current = next === 'twilight' ? 0.68 : 0.06
      return next
    })
  }, [])

  const toggleQualityMode = useCallback(() => {
    setQualityMode((prev) => (prev === 'high' ? 'balanced' : 'high'))
  }, [])

  const closePanel = useCallback(() => {
    setActivePanel(null)
  }, [])

  const incrementPets = useCallback(() => {
    setCounters((prev) => ({ ...prev, pets: prev.pets + 1 }))
  }, [])

  const incrementCrops = useCallback(() => {
    setCounters((prev) => ({ ...prev, crops: prev.crops + 1 }))
  }, [])

  const incrementEggs = useCallback(() => {
    setCounters((prev) => ({ ...prev, eggs: prev.eggs + 1 }))
  }, [])

  const recordFishCatch = useCallback((projectId) => {
    setCaughtFishId(projectId)
    setCounters((prev) => ({ ...prev, fishCaught: prev.fishCaught + 1 }))
  }, [])

  const warpToZone = useCallback((zoneId) => {
    const zone = WARP_ZONES.find((z) => z.id === zoneId)
    if (!zone) return

    const [x, y, z] = zone.position
    playerPosRef.current.x = x
    playerPosRef.current.y = y
    playerPosRef.current.z = z
    if (typeof zone.rotY === 'number') {
      playerPosRef.current.rotY = zone.rotY
    }
    playerPosRef.current.vx = 0
    playerPosRef.current.vz = 0
    playerPosRef.current.vy = 0
    playerPosRef.current.grounded = true

    walkTargetRef.current = null
    diveDepthRef.current = 0
    setDiveDepth(0)
    setActivePanel(null)
    setPlayerMode((prev) =>
      prev === 'sitting' || prev === 'diving' || prev === 'fishing' || prev === 'gliding'
        ? 'exploring'
        : prev
    )
  }, [])

  const teleportToPoint = useCallback((x, z, y = 0) => {
    playerPosRef.current.x = x
    playerPosRef.current.y = y
    playerPosRef.current.z = z
    playerPosRef.current.vx = 0
    playerPosRef.current.vz = 0
    playerPosRef.current.vy = 0
    playerPosRef.current.grounded = true

    walkTargetRef.current = null
    diveDepthRef.current = 0
    setDiveDepth(0)
    setActivePanel(null)
    setPlayerMode((prev) =>
      prev === 'sitting' || prev === 'diving' || prev === 'fishing' || prev === 'gliding'
        ? 'exploring'
        : prev
    )
  }, [])

  const triggerInteract = useCallback(() => {
    interactCallbackRef.current?.()
  }, [])

  const value = useMemo(
    () => ({
      // Mutable refs
      playerPosRef,
      walkTargetRef,
      diveDepthRef,
      interactCallbackRef,
      touchInputRef,
      solarPhaseRef,
      solarTargetRef,
      // Reactive state
      nearbyZone,
      setNearbyZone,
      activePanel,
      openPanel,
      closePanel,
      playerMode,
      setPlayerMode,
      caughtFishId,
      setCaughtFishId,
      diveDepth,
      setDiveDepth,
      counters,
      incrementPets,
      incrementCrops,
      incrementEggs,
      recordFishCatch,
      warpToZone,
      teleportToPoint,
      triggerInteract,
      showAssetShowcase,
      setShowAssetShowcase,
      worldReady,
      setWorldReady,
      soundEnabled,
      toggleSound,
      timeOfDay,
      setTimeOfDay,
      toggleTimeOfDay,
      qualityMode,
      toggleQualityMode,
      discoveredSections,
    }),
    [
      nearbyZone,
      activePanel,
      openPanel,
      closePanel,
      playerMode,
      caughtFishId,
      diveDepth,
      counters,
      incrementPets,
      incrementCrops,
      incrementEggs,
      recordFishCatch,
      warpToZone,
      teleportToPoint,
      triggerInteract,
      showAssetShowcase,
      worldReady,
      soundEnabled,
      toggleSound,
      timeOfDay,
      setTimeOfDay,
      toggleTimeOfDay,
      qualityMode,
      toggleQualityMode,
      discoveredSections,
    ]
  )

  return <WorldContext.Provider value={value}>{children}</WorldContext.Provider>
}

export function useWorld() {
  const ctx = useContext(WorldContext)
  if (!ctx) {
    throw new Error('useWorld must be used within a WorldProvider')
  }
  return ctx
}
