import React, { useMemo, useCallback, useEffect, useState } from 'react'
import { useWorld } from '../context/WorldContext.jsx'
import { PROJECTS } from '../data/portfolioData.js'

const THEME = {
  parchment: 'rgba(251, 244, 228, 0.94)',
  parchmentSolid: '#FBF4E4',
  slate: '#223038',
  slateDeep: 'rgba(18, 30, 38, 0.9)',
  slateMuted: '#4A5D68',
  gold: '#E8B84B',
  goldDeep: '#B5831F',
  teal: '#2CC8DB',
  tealDeep: '#188896',
  border: 'rgba(181, 131, 31, 0.45)',
}

function getZoneName(depth) {
  if (depth < 0.28) return 'Sunlit Shallows'
  if (depth < 0.62) return 'Coral Grotto'
  return 'Abyssal Ruins'
}

export function DiveOverlay() {
  const {
    playerMode,
    diveDepth,
    setDiveDepth,
    diveDepthRef,
    setPlayerMode,
    openPanel,
  } = useWorld()

  const [localDepth, setLocalDepth] = useState(0)

  // Poll diveDepthRef locally at 10Hz only while diving so WorldContext/3D Canvas never re-render
  useEffect(() => {
    if (playerMode !== 'diving') return
    setLocalDepth(diveDepthRef?.current ?? 0)
    const id = window.setInterval(() => {
      const next = diveDepthRef?.current ?? 0
      setLocalDepth((prev) => (Math.abs(prev - next) > 0.004 ? next : prev))
    }, 100)
    return () => window.clearInterval(id)
  }, [playerMode, diveDepthRef])

  const projects = useMemo(() => (Array.isArray(PROJECTS) ? PROJECTS : []), [])
  const currentDepth = typeof localDepth === 'number' ? Math.min(1, Math.max(0, localDepth)) : 0

  const updateDepth = useCallback(
    (next) => {
      const clamped = Math.min(1, Math.max(0, Number(next) || 0))
      if (diveDepthRef) diveDepthRef.current = clamped
      setLocalDepth(clamped)
      setDiveDepth?.(clamped)
    },
    [diveDepthRef, setDiveDepth]
  )

  const closestProject = useMemo(() => {
    if (projects.length === 0) return null
    let best = projects[0]
    let bestDist = Infinity
    for (const proj of projects) {
      const layer = typeof proj.depthLayer === 'number' ? proj.depthLayer : 0.5
      const dist = Math.abs(layer - currentDepth)
      if (dist < bestDist) {
        bestDist = dist
        best = proj
      }
    }
    return best
  }, [projects, currentDepth])

  if (playerMode !== 'diving') return null

  const meters = Math.round(currentDepth * 45)
  const zoneName = getZoneName(currentDepth)

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 25,
        pointerEvents: 'none',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        paddingTop: 'max(10px, env(safe-area-inset-top, 10px))',
        paddingRight: 'max(10px, env(safe-area-inset-right, 10px))',
        paddingBottom: 'max(10px, env(safe-area-inset-bottom, 10px))',
        paddingLeft: 'max(10px, env(safe-area-inset-left, 10px))',
        fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        userSelect: 'none',
      }}
    >
      {/* Top-Left: Surface Button & Depth Status */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          flexWrap: 'wrap',
          pointerEvents: 'auto',
          alignSelf: 'flex-start',
        }}
      >
        <button
          type="button"
          onClick={() => setPlayerMode?.('exploring')}
          style={{
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            background: THEME.slate,
            color: THEME.parchmentSolid,
            border: `2px solid ${THEME.gold}`,
            borderRadius: '999px',
            padding: '8px 15px',
            fontSize: '13px',
            fontWeight: 700,
            boxShadow: '0 8px 24px rgba(10, 20, 28, 0.36)',
          }}
        >
          <span>↑</span>
          <span>Surface to Pier (Esc)</span>
        </button>

        <div
          style={{
            background: THEME.parchment,
            color: THEME.slate,
            border: `1.5px solid ${THEME.border}`,
            borderRadius: '999px',
            padding: '6px 14px',
            fontSize: '12px',
            fontWeight: 700,
            boxShadow: '0 6px 18px rgba(10, 20, 28, 0.2)',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <span style={{ color: THEME.tealDeep }}>{meters}m</span>
          <span style={{ color: 'rgba(181, 131, 31, 0.45)' }}>•</span>
          <span>{zoneName}</span>
        </div>
      </div>

      {/* Middle Row: Left Vertical Depth Meter + Right Project Spotlight Card */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '16px',
          flex: 1,
          minHeight: 0,
          margin: '12px 0',
        }}
      >
        {/* Left: Vertical Depth Meter */}
        <div
          style={{
            pointerEvents: 'auto',
            background: THEME.slateDeep,
            border: `1.5px solid ${THEME.teal}`,
            borderRadius: '16px',
            padding: '12px 10px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '8px',
            boxShadow: '0 14px 36px rgba(8, 18, 24, 0.45)',
            backdropFilter: 'blur(8px)',
            height: 'min(360px, 58vh)',
          }}
        >
          <span style={{ fontSize: '10px', fontWeight: 800, color: THEME.gold, letterSpacing: '0.06em' }}>
            0m
          </span>

          <div
            style={{
              position: 'relative',
              flex: 1,
              width: '32px',
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
            }}
          >
            {/* Track */}
            <div
              style={{
                position: 'absolute',
                top: '6px',
                bottom: '6px',
                width: '6px',
                borderRadius: '999px',
                background: 'linear-gradient(180deg, #2CC8DB 0%, #188896 55%, #113442 100%)',
                border: '1px solid rgba(251, 244, 228, 0.25)',
              }}
            />

            {/* Project Depth Markers */}
            {projects.map((proj) => {
              const layer = typeof proj.depthLayer === 'number' ? proj.depthLayer : 0.5
              const isClosest = closestProject?.id === proj.id
              return (
                <button
                  key={proj.id}
                  type="button"
                  title={`${proj.title} (${Math.round(layer * 30)}m)`}
                  onClick={() => updateDepth(layer)}
                  style={{
                    position: 'absolute',
                    top: `calc(${layer * 100}% - 7px)`,
                    left: '50%',
                    transform: 'translateX(-50%)',
                    width: isClosest ? '15px' : '11px',
                    height: isClosest ? '15px' : '11px',
                    borderRadius: '50%',
                    padding: 0,
                    cursor: 'pointer',
                    background: isClosest ? THEME.gold : proj.accentColor || THEME.teal,
                    border: `2px solid ${THEME.parchmentSolid}`,
                    boxShadow: isClosest ? '0 0 10px rgba(232, 184, 75, 0.9)' : 'none',
                    zIndex: 2,
                    transition: 'all 120ms ease',
                  }}
                />
              )
            })}

            {/* Current Depth Indicator */}
            <div
              style={{
                position: 'absolute',
                top: `calc(${currentDepth * 100}% - 3px)`,
                left: '2px',
                right: '2px',
                height: '6px',
                borderRadius: '999px',
                background: THEME.parchmentSolid,
                border: `1px solid ${THEME.slate}`,
                pointerEvents: 'none',
                zIndex: 3,
              }}
            />

            {/* Accessible Range Input rotated vertically */}
            <input
              type="range"
              aria-label="Dive depth"
              min={0}
              max={1}
              step={0.01}
              value={currentDepth}
              onChange={(e) => updateDepth(parseFloat(e.target.value))}
              style={{
                position: 'absolute',
                width: 'min(280px, 44vh)',
                height: '32px',
                transform: 'rotate(90deg)',
                opacity: 0,
                cursor: 'ns-resize',
                zIndex: 4,
              }}
            />
          </div>

          <span style={{ fontSize: '10px', fontWeight: 800, color: THEME.teal, letterSpacing: '0.06em' }}>
            30m
          </span>

          <div style={{ display: 'flex', gap: '4px', marginTop: '4px' }}>
            <button
              type="button"
              aria-label="Swim Up"
              onClick={() => updateDepth(currentDepth - 0.15)}
              style={{
                cursor: 'pointer',
                width: '30px',
                height: '30px',
                borderRadius: '8px',
                border: `1px solid ${THEME.teal}`,
                background: 'rgba(44, 200, 219, 0.18)',
                color: THEME.parchmentSolid,
                fontSize: '12px',
                fontWeight: 800,
              }}
            >
              ▲
            </button>
            <button
              type="button"
              aria-label="Dive Deeper"
              onClick={() => updateDepth(currentDepth + 0.15)}
              style={{
                cursor: 'pointer',
                width: '30px',
                height: '30px',
                borderRadius: '8px',
                border: `1px solid ${THEME.teal}`,
                background: 'rgba(44, 200, 219, 0.18)',
                color: THEME.parchmentSolid,
                fontSize: '12px',
                fontWeight: 800,
              }}
            >
              ▼
            </button>
          </div>
        </div>

        {/* Right: Project Spotlight Card */}
        {closestProject && (
          <div
            style={{
              pointerEvents: 'auto',
              width: 'min(330px, 72vw)',
              background: THEME.parchment,
              color: THEME.slate,
              border: `2px solid ${THEME.gold}`,
              borderRadius: '18px',
              padding: '16px',
              boxShadow: '0 18px 44px rgba(8, 18, 24, 0.42)',
              backdropFilter: 'blur(8px)',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
              alignSelf: 'flex-end',
              marginBottom: '6px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
              <span
                style={{
                  fontSize: '10.5px',
                  fontWeight: 800,
                  textTransform: 'uppercase',
                  letterSpacing: '0.07em',
                  color: THEME.tealDeep,
                }}
              >
                Depth Discovery • {Math.round((closestProject.depthLayer ?? 0.5) * 30)}m
              </span>
              <span
                style={{
                  width: '10px',
                  height: '10px',
                  borderRadius: '50%',
                  background: closestProject.accentColor || closestProject.fishColor || THEME.teal,
                  border: `1.5px solid ${THEME.slate}`,
                }}
              />
            </div>

            <div>
              <h3 style={{ margin: 0, fontSize: '17px', fontWeight: 800, color: THEME.slate }}>
                {closestProject.title}
              </h3>
              {closestProject.tagline && (
                <p style={{ margin: '3px 0 0', fontSize: '12.5px', fontWeight: 600, color: THEME.goldDeep }}>
                  {closestProject.tagline}
                </p>
              )}
            </div>

            {closestProject.description && (
              <p
                style={{
                  margin: 0,
                  fontSize: '12.5px',
                  lineHeight: 1.5,
                  color: THEME.slateMuted,
                  display: '-webkit-box',
                  WebkitLineClamp: 3,
                  WebkitBoxOrient: 'vertical',
                  overflow: 'hidden',
                }}
              >
                {closestProject.description}
              </p>
            )}

            {Array.isArray(closestProject.techStack) && closestProject.techStack.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                {closestProject.techStack.slice(0, 4).map((tech, idx) => (
                  <span
                    key={idx}
                    style={{
                      background: THEME.slate,
                      color: THEME.parchmentSolid,
                      borderRadius: '6px',
                      padding: '2px 7px',
                      fontSize: '11px',
                      fontWeight: 600,
                    }}
                  >
                    {tech}
                  </span>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => openPanel?.('project', closestProject.id)}
              style={{
                cursor: 'pointer',
                marginTop: '2px',
                background: THEME.gold,
                color: THEME.slate,
                border: `1.5px solid ${THEME.goldDeep}`,
                borderRadius: '10px',
                padding: '9px 14px',
                fontSize: '13px',
                fontWeight: 800,
                textAlign: 'center',
              }}
            >
              Inspect Project
            </button>
          </div>
        )}
      </div>

      {/* Bottom-Center: Dive Controls Hint */}
      <div style={{ display: 'flex', justifyContent: 'center' }}>
        <div
          style={{
            background: 'rgba(18, 30, 38, 0.82)',
            color: 'rgba(251, 244, 228, 0.92)',
            border: '1px solid rgba(44, 200, 219, 0.4)',
            borderRadius: '999px',
            padding: '5px 14px',
            fontSize: '11px',
            fontWeight: 500,
            backdropFilter: 'blur(6px)',
            textAlign: 'center',
          }}
        >
          Scroll / W-S / Slider to Dive • E or Click Spotlight to Inspect • Esc Surface
        </div>
      </div>
    </div>
  )
}

export default DiveOverlay
