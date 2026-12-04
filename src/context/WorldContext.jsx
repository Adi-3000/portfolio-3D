import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react'
import { WARP_ZONES } from '../data/portfolioData.js'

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
  const [counters, setCounters] = useState({
    pets: 0,
    crops: 0,
    eggs: 0,
    fishCaught: 0,
  })

  const openPanel = useCallback((type, projectId = null) => {
    setActivePanel(projectId ? { type, projectId } : { type })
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
      triggerInteract,
      showAssetShowcase,
      setShowAssetShowcase,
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
      triggerInteract,
      showAssetShowcase,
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
