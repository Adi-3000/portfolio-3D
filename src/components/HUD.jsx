import React, { useEffect, useMemo, useState } from 'react'
import { useWorld } from '../context/WorldContext.jsx'
import { WARP_ZONES, ABOUT_ME } from '../data/portfolioData.js'
import {
  enterFullscreenLandscape,
  exitFullscreenLandscape,
  isFullscreenActive,
  isPortraitViewport,
  isTouchDevice,
} from '../utils/fullscreenLandscape.js'

const ZONE_PROMPTS = {
  puppy: { key: 'E', label: 'Pet Puppy' },
  campfire: { key: 'E', label: 'Sit by Campfire (About Me)' },
  postbox: { key: 'E', label: 'Messenger Postbox (Contact)' },
  shrine: { key: 'E', label: 'Inspect Rune Shrine (Skills)' },
  tower: { key: 'E', label: 'Lookout Telescope (Experience)' },
  cropfarm: { key: 'E', label: 'Tend & Harvest Crops' },
  chickenfarm: { key: 'E', label: 'Collect Fresh Eggs' },
  fishing: { key: 'E', label: 'Cast Line (Fish Projects)' },
}

const THEME = {
  parchment: 'rgba(251, 244, 228, 0.94)',
  parchmentSolid: '#FBF4E4',
  slate: '#223038',
  slateMuted: '#4A5D68',
  gold: '#E8B84B',
  goldDeep: '#B5831F',
  teal: '#2CC8DB',
  tealDeep: '#188896',
  border: 'rgba(181, 131, 31, 0.42)',
  shadow: '0 8px 24px rgba(24, 34, 40, 0.22), inset 0 1px 0 rgba(255, 255, 255, 0.8)',
}

function PawIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="7" cy="8" r="2.2" fill="#D97757" />
      <circle cx="12" cy="6" r="2.2" fill="#D97757" />
      <circle cx="17" cy="8" r="2.2" fill="#D97757" />
      <path d="M12 11c-3.2 0-5.5 2.4-5.5 4.8 0 1.7 1.4 2.7 3 2.7 1 0 1.6-.4 2.5-.4s1.5.4 2.5.4c1.6 0 3-1 3-2.7 0-2.4-2.3-4.8-5.5-4.8z" fill="#D97757" />
    </svg>
  )
}

function SproutIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 20v-8" stroke="#3F8E3D" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M12 12c0-4.2 3.2-7 7-7 0 4-2.8 7-7 7z" fill="#63B951" stroke="#3F8E3D" strokeWidth="1.4" />
      <path d="M12 14c0-3.5-2.6-6-6-6 0 3.5 2.4 6 6 6z" fill="#82D16B" stroke="#3F8E3D" strokeWidth="1.4" />
    </svg>
  )
}

function EggIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 3.5C8.5 3.5 6 9.5 6 14a6 6 0 0012 0c0-4.5-2.5-10.5-6-10.5z" fill="#F5DFB0" stroke="#B5831F" strokeWidth="1.6" />
      <ellipse cx="10" cy="10.5" rx="1.2" ry="2.2" transform="rotate(-15 10 10.5)" fill="#FFF9EC" />
    </svg>
  )
}

function FishIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M19 12c-2.5-3.2-6-4.5-9.5-3.8C6.6 8.8 4.4 10.5 3 12c1.4 1.5 3.6 3.2 6.5 3.8 3.5.7 7-.6 9.5-3.8z" fill="#2CC8DB" stroke="#188896" strokeWidth="1.5" />
      <path d="M18.5 12l3.5-3v6l-3.5-3z" fill="#2CC8DB" stroke="#188896" strokeWidth="1.5" strokeLinejoin="round" />
      <circle cx="7.5" cy="11.5" r="1" fill="#223038" />
    </svg>
  )
}

function CompassIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9.5" fill="#223038" stroke="#E8B84B" strokeWidth="1.8" />
      <path d="M15.8 8.2l-2.4 5.2-5.2 2.4 2.4-5.2 5.2-2.4z" fill="#E8B84B" />
      <circle cx="12" cy="12" r="1.3" fill="#FBF4E4" />
    </svg>
  )
}

export function HUD() {
  const {
    nearbyZone,
    playerMode,
    counters,
    warpToZone,
    triggerInteract,
    setPlayerMode,
    showAssetShowcase,
    setShowAssetShowcase,
    soundEnabled,
    toggleSound,
    timeOfDay,
    toggleTimeOfDay,
    qualityMode,
    toggleQualityMode,
    discoveredSections,
  } = useWorld()

  const ZONE_TO_SECTION = {
    campfire: 'about',
    fishing: 'project',
    shrine: 'skills',
    tower: 'experience',
  }
  const SECTION_TOAST_NAMES = {
    about: 'Campfire Chronicle • About Me',
    project: 'South Cove • Projects',
    skills: 'Rune Shrine • Skills',
    experience: 'Lookout Tower • Experience',
    contact: 'Crossroads Postbox • Contact',
  }
  const discoveredCount = Object.values(discoveredSections || {}).filter(Boolean).length

  const [discoveryToast, setDiscoveryToast] = useState(null)
  const prevDiscoveredRef = React.useRef(discoveredSections || {})

  useEffect(() => {
    const prev = prevDiscoveredRef.current || {}
    const cur = discoveredSections || {}
    const newlyFound = Object.keys(cur).filter((k) => cur[k] && !prev[k])
    prevDiscoveredRef.current = { ...cur }
    if (newlyFound.length === 0) return

    const total = Object.values(cur).filter(Boolean).length
    const key = newlyFound[0]
    const msg =
      total >= 5
        ? 'World Explorer Complete — 5/5 Landmarks Discovered!'
        : `Discovered: ${SECTION_TOAST_NAMES[key] || key} (${total}/5)`
    setDiscoveryToast({ text: msg, complete: total >= 5 })
    const timer = setTimeout(() => setDiscoveryToast(null), 3200)
    return () => clearTimeout(timer)
  }, [discoveredSections])

  const [isMobile, setIsMobile] = useState(() => isTouchDevice())
  const [isPortrait, setIsPortrait] = useState(() => isPortraitViewport())
  const [isFullscreen, setIsFullscreen] = useState(() => isFullscreenActive())
  const [rotateHint, setRotateHint] = useState(false)
  const [bannerDismissed, setBannerDismissed] = useState(false)

  useEffect(() => {
    const onResize = () => {
      setIsMobile(isTouchDevice())
      const portrait = isPortraitViewport()
      setIsPortrait(portrait)
      if (!portrait) setRotateHint(false)
    }
    const onFullscreenChange = () => {
      setIsFullscreen(isFullscreenActive())
    }
    window.addEventListener('resize', onResize)
    document.addEventListener('fullscreenchange', onFullscreenChange)
    document.addEventListener('webkitfullscreenchange', onFullscreenChange)
    return () => {
      window.removeEventListener('resize', onResize)
      document.removeEventListener('fullscreenchange', onFullscreenChange)
      document.removeEventListener('webkitfullscreenchange', onFullscreenChange)
    }
  }, [])

  const handleToggleFullscreen = async () => {
    if (isFullscreen) {
      await exitFullscreenLandscape()
      setIsFullscreen(false)
      setRotateHint(false)
    } else {
      const res = await enterFullscreenLandscape()
      setIsFullscreen(res.fullscreenEntered)
      if (res.needsManualRotate) {
        setRotateHint(true)
      }
    }
  }

  const warpList = useMemo(() => {
    if (!WARP_ZONES) return []
    if (Array.isArray(WARP_ZONES)) return WARP_ZONES
    return Object.entries(WARP_ZONES).map(([id, zone]) => ({
      id,
      ...(typeof zone === 'object' && zone !== null ? zone : { label: String(zone) }),
    }))
  }, [])

  const isDiving = playerMode === 'diving'
  const prompt = nearbyZone ? ZONE_PROMPTS[nearbyZone] : null
  const isCompactLandscape = isMobile && !isPortrait

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 20,
        pointerEvents: 'none',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        paddingTop: 'max(8px, env(safe-area-inset-top, 8px))',
        paddingRight: 'max(10px, env(safe-area-inset-right, 10px))',
        paddingBottom: 'max(10px, env(safe-area-inset-bottom, 10px))',
        paddingLeft: 'max(10px, env(safe-area-inset-left, 10px))',
        fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        userSelect: 'none',
      }}
    >
      {/* Portrait Fullscreen Landscape Prompt or Manual Rotate Hint */}
      {((isMobile && isPortrait && !bannerDismissed && !isFullscreen) || rotateHint) && !isDiving && (
        <div
          style={{
            position: 'absolute',
            top: 'max(8px, env(safe-area-inset-top, 8px))',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 35,
            pointerEvents: 'auto',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            background: 'rgba(34, 48, 56, 0.92)',
            color: THEME.parchmentSolid,
            border: `1.5px solid ${THEME.gold}`,
            borderRadius: '999px',
            padding: '5px 12px',
            fontSize: '11.5px',
            fontWeight: 700,
            whiteSpace: 'nowrap',
            boxShadow: '0 8px 20px rgba(10, 18, 24, 0.34)',
          }}
        >
          {rotateHint ? (
            <span>Rotate phone sideways for best view</span>
          ) : (
            <button
              type="button"
              onClick={handleToggleFullscreen}
              style={{
                cursor: 'pointer',
                background: 'transparent',
                border: 'none',
                color: THEME.gold,
                fontWeight: 800,
                fontSize: '11.5px',
                padding: 0,
              }}
            >
              Play in Fullscreen Landscape ↗
            </button>
          )}
          <button
            type="button"
            aria-label="Dismiss"
            onClick={() => {
              setBannerDismissed(true)
              setRotateHint(false)
            }}
            style={{
              cursor: 'pointer',
              background: 'rgba(251, 244, 228, 0.14)',
              border: 'none',
              color: THEME.parchmentSolid,
              borderRadius: '999px',
              width: '20px',
              height: '20px',
              fontSize: '12px',
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            ×
          </button>
        </div>
      )}
      {/* Top Row: Title + Warp Pills (left) | Counters + Controls (right) */}
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: isMobile ? '6px' : '12px',
          flexWrap: isMobile ? 'wrap' : 'wrap',
        }}
      >
        {/* Top-Left: Portfolio Badge + Quick-Jump Warp Pills */}
        {!isDiving ? (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: isMobile ? '5px' : '8px',
              maxWidth: isMobile ? '100%' : 'min(620px, 100%)',
              pointerEvents: 'auto',
            }}
          >
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: isMobile ? '5px' : '8px',
                alignSelf: 'flex-start',
                background: THEME.parchment,
                color: THEME.slate,
                border: `1.5px solid ${THEME.border}`,
                borderRadius: '999px',
                padding: isMobile ? '3px 8px 3px 5px' : '6px 14px 6px 8px',
                boxShadow: THEME.shadow,
                backdropFilter: 'blur(8px)',
                maxWidth: '100%',
              }}
            >
              <CompassIcon />
              <span
                style={{
                  fontWeight: 700,
                  fontSize: isMobile ? '11px' : '13px',
                  letterSpacing: '0.02em',
                  whiteSpace: 'nowrap',
                }}
              >
                {isMobile ? (ABOUT_ME?.name || 'Aaditya Raj') : `${ABOUT_ME?.name || 'Aaditya Raj'} • Portfolio`}
              </span>
              <a
                href={ABOUT_ME?.resumeUrl || '/resume.pdf'}
                download="Aaditya_Raj_Resume.pdf"
                target="_blank"
                rel="noreferrer"
                title="Download Resume (PDF)"
                style={{
                  fontSize: isMobile ? '10px' : '11px',
                  fontWeight: 800,
                  color: '#FFF6E3',
                  background: THEME.slate,
                  border: `1px solid ${THEME.gold}`,
                  borderRadius: '999px',
                  padding: isMobile ? '1px 6px' : '2px 8px',
                  textDecoration: 'none',
                  whiteSpace: 'nowrap',
                }}
              >
                Resume ↓
              </a>
              {!isMobile && (
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 600,
                    color: THEME.goldDeep,
                    background: 'rgba(232, 184, 75, 0.2)',
                    border: '1px solid rgba(232, 184, 75, 0.45)',
                    borderRadius: '999px',
                    padding: '1px 7px',
                    textTransform: 'capitalize',
                  }}
                >
                  {playerMode || 'exploring'}
                </span>
              )}
              <span
                title="Portfolio sections discovered"
                style={{
                  fontSize: '11px',
                  fontWeight: 800,
                  color: discoveredCount >= 5 ? '#15803D' : THEME.tealDeep,
                  background: discoveredCount >= 5 ? 'rgba(52, 211, 153, 0.22)' : 'rgba(44, 200, 219, 0.16)',
                  border: `1px solid ${discoveredCount >= 5 ? 'rgba(21, 128, 61, 0.45)' : 'rgba(44, 200, 219, 0.45)'}`,
                  borderRadius: '999px',
                  padding: '1px 7px',
                }}
              >
                {discoveredCount}/5
              </span>
            </div>

            {warpList.length > 0 && (
              <div
                style={{
                  display: 'flex',
                  flexWrap: isMobile ? 'nowrap' : 'wrap',
                  overflowX: isMobile ? 'auto' : 'visible',
                  WebkitOverflowScrolling: 'touch',
                  maxWidth: isMobile ? 'calc(100vw - 24px)' : '100%',
                  gap: '6px',
                  paddingBottom: isMobile ? '2px' : 0,
                }}
              >
                {warpList.map((zone) => {
                  const isActive = nearbyZone === zone.id
                  const sectionKey = ZONE_TO_SECTION[zone.id]
                  const isDiscovered = Boolean(sectionKey && discoveredSections?.[sectionKey])
                  return (
                    <button
                      key={zone.id}
                      type="button"
                      onClick={() => warpToZone?.(zone.id)}
                      style={{
                        cursor: 'pointer',
                        flexShrink: 0,
                        whiteSpace: 'nowrap',
                        background: isActive ? THEME.slate : THEME.parchment,
                        color: isActive ? THEME.parchmentSolid : THEME.slate,
                        border: `1.5px solid ${isActive ? THEME.gold : THEME.border}`,
                        borderRadius: '999px',
                        padding: isMobile || isCompactLandscape ? '3px 9px' : '5px 11px',
                        fontSize: isMobile || isCompactLandscape ? '11px' : '12px',
                        fontWeight: 600,
                        boxShadow: '0 4px 12px rgba(24, 34, 40, 0.14)',
                        backdropFilter: 'blur(6px)',
                        transition: 'transform 120ms ease, background 150ms ease, border-color 150ms ease',
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.transform = 'translateY(-1px)'
                        if (!isActive) e.currentTarget.style.borderColor = THEME.gold
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.transform = 'translateY(0)'
                        if (!isActive) e.currentTarget.style.borderColor = THEME.border
                      }}
                    >
                      {(isMobile ? (zone.label || zone.id).split(' • ')[0] : (zone.label || zone.id))}{isDiscovered ? ' ✓' : ''}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        ) : (
          <div />
        )}

        {/* Top-Right: Cozy Mini-Counters + Controls */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: isMobile ? '5px' : '8px',
            flexWrap: isMobile ? 'nowrap' : 'wrap',
            justifyContent: 'flex-end',
            pointerEvents: 'auto',
            marginLeft: 'auto',
          }}
        >
          {!isDiving && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: isMobile ? '5px' : '10px',
                background: THEME.parchment,
                color: THEME.slate,
                border: `1.5px solid ${THEME.border}`,
                borderRadius: '999px',
                padding: isMobile ? '4px 8px' : '6px 12px',
                boxShadow: THEME.shadow,
                backdropFilter: 'blur(8px)',
                fontSize: isMobile ? '11px' : '12px',
                fontWeight: 600,
              }}
            >
              <span title="Pets" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <PawIcon />
                {!isMobile && <span style={{ color: THEME.slateMuted }}>Pets</span>}
                <strong style={{ color: THEME.slate }}>{counters?.pets ?? 0}</strong>
              </span>
              <span style={{ color: 'rgba(181, 131, 31, 0.35)' }}>•</span>
              <span title="Harvest" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <SproutIcon />
                {!isMobile && <span style={{ color: THEME.slateMuted }}>Harvest</span>}
                <strong style={{ color: THEME.slate }}>{counters?.crops ?? 0}</strong>
              </span>
              <span style={{ color: 'rgba(181, 131, 31, 0.35)' }}>•</span>
              <span title="Eggs" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <EggIcon />
                {!isMobile && <span style={{ color: THEME.slateMuted }}>Eggs</span>}
                <strong style={{ color: THEME.slate }}>{counters?.eggs ?? 0}</strong>
              </span>
              <span style={{ color: 'rgba(181, 131, 31, 0.35)' }}>•</span>
              <span title="Fish" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <FishIcon />
                {!isMobile && <span style={{ color: THEME.slateMuted }}>Fish</span>}
                <strong style={{ color: THEME.slate }}>{counters?.fishCaught ?? 0}</strong>
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={toggleTimeOfDay}
            title="Toggle Golden Hour / Twilight"
            style={{
              cursor: 'pointer',
              background: timeOfDay === 'twilight' ? THEME.slate : 'rgba(251, 244, 228, 0.88)',
              color: timeOfDay === 'twilight' ? THEME.gold : THEME.slate,
              border: `1.5px solid ${timeOfDay === 'twilight' ? THEME.gold : THEME.border}`,
              borderRadius: '999px',
              padding: isMobile ? '4px 8px' : '6px 10px',
              fontSize: isMobile ? '11px' : '12px',
              fontWeight: 700,
              boxShadow: '0 4px 12px rgba(24, 34, 40, 0.14)',
              backdropFilter: 'blur(6px)',
              whiteSpace: 'nowrap',
            }}
          >
            {isMobile ? (timeOfDay === 'twilight' ? '🌙' : '☀') : (timeOfDay === 'twilight' ? '🌙 Twilight' : '☀ Day')}
          </button>

          <button
            type="button"
            onClick={toggleSound}
            title="Toggle Sound Effects"
            style={{
              cursor: 'pointer',
              background: soundEnabled ? 'rgba(251, 244, 228, 0.88)' : 'rgba(34, 48, 56, 0.8)',
              color: soundEnabled ? THEME.slate : '#B8C7CC',
              border: `1.5px solid ${THEME.border}`,
              borderRadius: '999px',
              padding: isMobile ? '4px 8px' : '6px 10px',
              fontSize: isMobile ? '11px' : '12px',
              fontWeight: 700,
              boxShadow: '0 4px 12px rgba(24, 34, 40, 0.14)',
              backdropFilter: 'blur(6px)',
              whiteSpace: 'nowrap',
            }}
          >
            {soundEnabled ? '🔊' : '🔇'}
          </button>

          <button
            type="button"
            onClick={toggleQualityMode}
            title="Toggle Graphics Quality (High / Balanced)"
            style={{
              cursor: 'pointer',
              background: qualityMode === 'balanced' ? 'rgba(34, 48, 56, 0.85)' : 'rgba(251, 244, 228, 0.88)',
              color: qualityMode === 'balanced' ? '#9FF8FF' : THEME.slate,
              border: `1.5px solid ${THEME.border}`,
              borderRadius: '999px',
              padding: isMobile ? '4px 8px' : '6px 10px',
              fontSize: isMobile ? '11px' : '12px',
              fontWeight: 700,
              boxShadow: '0 4px 12px rgba(24, 34, 40, 0.14)',
              backdropFilter: 'blur(6px)',
              whiteSpace: 'nowrap',
            }}
          >
            {isMobile ? (qualityMode === 'balanced' ? '⚡' : '✦') : (qualityMode === 'balanced' ? '⚡ Eco' : '✦ High')}
          </button>

          <button
            type="button"
            onClick={handleToggleFullscreen}
            title="Toggle Fullscreen Landscape Mode"
            style={{
              cursor: 'pointer',
              background: isFullscreen ? THEME.slate : 'rgba(251, 244, 228, 0.88)',
              color: isFullscreen ? THEME.gold : THEME.slate,
              border: `1.5px solid ${isFullscreen ? THEME.gold : THEME.border}`,
              borderRadius: '999px',
              padding: isMobile ? '4px 8px' : '6px 11px',
              fontSize: isMobile ? '11px' : '12px',
              fontWeight: 700,
              boxShadow: '0 4px 12px rgba(24, 34, 40, 0.14)',
              backdropFilter: 'blur(6px)',
              whiteSpace: 'nowrap',
            }}
          >
            {isMobile ? (isFullscreen ? '✕ ⛶' : '⛶') : (isFullscreen ? 'Exit Fullscreen' : 'Fullscreen ⛶')}
          </button>

          {!isMobile && (
            <button
              type="button"
              onClick={() => setShowAssetShowcase?.(!showAssetShowcase)}
              style={{
                cursor: 'pointer',
                background: showAssetShowcase ? THEME.slate : 'rgba(251, 244, 228, 0.86)',
                color: showAssetShowcase ? THEME.gold : THEME.slateMuted,
                border: `1.5px solid ${showAssetShowcase ? THEME.gold : THEME.border}`,
                borderRadius: '999px',
                padding: '6px 12px',
                fontSize: '12px',
                fontWeight: 600,
                boxShadow: '0 4px 12px rgba(24, 34, 40, 0.14)',
                backdropFilter: 'blur(6px)',
                transition: 'all 150ms ease',
              }}
            >
              {showAssetShowcase ? 'Exit Asset Viewer' : 'Asset Viewer'}
            </button>
          )}
        </div>
      </div>

      {/* Discovery Toast Banner */}
      {discoveryToast && (
        <div
          style={{
            alignSelf: 'center',
            background: discoveryToast.complete ? THEME.slate : THEME.parchment,
            color: discoveryToast.complete ? THEME.gold : THEME.slate,
            border: `2px solid ${THEME.gold}`,
            borderRadius: '999px',
            padding: '7px 16px',
            fontSize: '12.5px',
            fontWeight: 800,
            boxShadow: '0 10px 26px rgba(18, 28, 34, 0.28)',
            pointerEvents: 'none',
            letterSpacing: '0.02em',
          }}
        >
          ✦ {discoveryToast.text}
        </div>
      )}

      {/* Bottom-Center: Contextual Action Prompt + Controls Hint Bar */}
      {!isDiving && (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '8px',
            width: '100%',
          }}
        >
          {prompt && playerMode !== 'fishing' && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                flexWrap: 'wrap',
                justifyContent: 'center',
                pointerEvents: 'auto',
              }}
            >
              <button
                type="button"
                onClick={() => triggerInteract?.()}
                style={{
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  background: THEME.slate,
                  color: THEME.parchmentSolid,
                  border: `2px solid ${THEME.gold}`,
                  borderRadius: '999px',
                  padding: '8px 16px',
                  fontSize: '13px',
                  fontWeight: 700,
                  boxShadow: '0 10px 26px rgba(20, 30, 36, 0.34)',
                  transition: 'transform 120ms ease',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = 'translateY(-2px)'
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = 'translateY(0)'
                }}
              >
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    minWidth: '22px',
                    height: '22px',
                    padding: '0 6px',
                    borderRadius: '6px',
                    background: THEME.gold,
                    color: THEME.slate,
                    fontSize: '12px',
                    fontWeight: 800,
                  }}
                >
                  {prompt.key}
                </span>
                <span>{prompt.label}</span>
              </button>

              {nearbyZone === 'fishing' && (
                <button
                  type="button"
                  onClick={() => setPlayerMode?.('diving')}
                  style={{
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    background: 'rgba(24, 48, 56, 0.94)',
                    color: THEME.parchmentSolid,
                    border: `2px solid ${THEME.teal}`,
                    borderRadius: '999px',
                    padding: '8px 16px',
                    fontSize: '13px',
                    fontWeight: 700,
                    boxShadow: '0 10px 26px rgba(20, 30, 36, 0.34)',
                    transition: 'transform 120ms ease',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.transform = 'translateY(-2px)'
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.transform = 'translateY(0)'
                  }}
                >
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      minWidth: '22px',
                      height: '22px',
                      padding: '0 6px',
                      borderRadius: '6px',
                      background: THEME.teal,
                      color: THEME.slate,
                      fontSize: '12px',
                      fontWeight: 800,
                    }}
                  >
                    F
                  </span>
                  <span>Dive Explore</span>
                </button>
              )}
            </div>
          )}

          {!isMobile && (
            <div
              style={{
                background: 'rgba(34, 48, 56, 0.78)',
                color: 'rgba(251, 244, 228, 0.9)',
                border: '1px solid rgba(232, 184, 75, 0.3)',
                borderRadius: '999px',
                padding: '5px 14px',
                fontSize: '11px',
                fontWeight: 500,
                letterSpacing: '0.02em',
                backdropFilter: 'blur(6px)',
                textAlign: 'center',
                maxWidth: '94vw',
              }}
            >
              WASD/Arrows Move • Shift Run • Space Jump/Glide • E Interact • Click Ground to Walk
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export default HUD
