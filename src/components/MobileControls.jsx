import React, { useEffect, useRef, useState } from 'react'
import { useWorld } from '../context/WorldContext.jsx'
import { isTouchDevice } from '../utils/fullscreenLandscape.js'

const JOYSTICK_SIZE = 118
const KNOB_SIZE = 48
const MAX_RADIUS = 38

export function MobileControls() {
  const {
    touchInputRef,
    walkTargetRef,
    nearbyZone,
    playerMode,
    setPlayerMode,
    activePanel,
    triggerInteract,
    diveDepthRef,
    setDiveDepth,
  } = useWorld()

  const [isTouch, setIsTouch] = useState(() => isTouchDevice())
  const baseRef = useRef(null)
  const knobRef = useRef(null)
  const activePointerIdRef = useRef(null)

  useEffect(() => {
    const update = () => setIsTouch(isTouchDevice())
    window.addEventListener('resize', update)
    const mq = window.matchMedia?.('(pointer: coarse)')
    mq?.addEventListener?.('change', update)
    return () => {
      window.removeEventListener('resize', update)
      mq?.removeEventListener?.('change', update)
    }
  }, [])

  // Reset touch inputs when panel opens or mode changes to diving
  useEffect(() => {
    if (activePanel || playerMode === 'diving') {
      const ti = touchInputRef.current
      ti.moveX = 0
      ti.moveY = 0
      ti.sprint = false
      ti.jumpHeld = false
      ti.jumpPressed = false
      activePointerIdRef.current = null
      if (knobRef.current) {
        knobRef.current.style.transform = 'translate3d(0px, 0px, 0)'
      }
    }
  }, [activePanel, playerMode, touchInputRef])

  if (!isTouch || activePanel) return null

  const updateStickFromClient = (clientX, clientY) => {
    const base = baseRef.current
    if (!base) return
    const rect = base.getBoundingClientRect()
    const cx = rect.left + rect.width * 0.5
    const cy = rect.top + rect.height * 0.5
    let dx = clientX - cx
    let dy = clientY - cy
    const dist = Math.hypot(dx, dy)
    if (dist > MAX_RADIUS) {
      dx = (dx / dist) * MAX_RADIUS
      dy = (dy / dist) * MAX_RADIUS
    }

    if (knobRef.current) {
      knobRef.current.style.transform = `translate3d(${dx}px, ${dy}px, 0)`
    }

    const normDist = Math.min(1, dist / MAX_RADIUS)
    const deadzone = 0.14
    const ti = touchInputRef.current
    if (normDist < deadzone) {
      ti.moveX = 0
      ti.moveY = 0
      ti.sprint = false
    } else {
      ti.moveX = dx / MAX_RADIUS
      ti.moveY = -dy / MAX_RADIUS // Up on screen = +1 forward
      ti.sprint = false
      if (walkTargetRef) walkTargetRef.current = null
    }
  }

  const resetStick = () => {
    activePointerIdRef.current = null
    const ti = touchInputRef.current
    ti.moveX = 0
    ti.moveY = 0
    ti.sprint = false
    if (knobRef.current) {
      knobRef.current.style.transform = 'translate3d(0px, 0px, 0)'
    }
  }

  const isDiving = playerMode === 'diving'
  const isFishing = playerMode === 'fishing'
  const isGliding = playerMode === 'gliding'
  const showInteract = Boolean(nearbyZone) && !isDiving && !isFishing
  const showDiveBtn = (nearbyZone === 'fishing' || isDiving) && !isFishing

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 28,
        pointerEvents: 'none',
        userSelect: 'none',
        fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      }}
    >
      {/* Bottom-Left Virtual Analog Thumbstick (hidden while diving) */}
      {!isDiving && (
        <div
          ref={baseRef}
          onPointerDown={(e) => {
            e.stopPropagation()
            if (activePointerIdRef.current !== null) return
            activePointerIdRef.current = e.pointerId
            e.currentTarget.setPointerCapture?.(e.pointerId)
            updateStickFromClient(e.clientX, e.clientY)
          }}
          onPointerMove={(e) => {
            if (activePointerIdRef.current !== e.pointerId) return
            e.stopPropagation()
            updateStickFromClient(e.clientX, e.clientY)
          }}
          onPointerUp={(e) => {
            if (activePointerIdRef.current !== e.pointerId) return
            e.stopPropagation()
            resetStick()
          }}
          onPointerCancel={(e) => {
            if (activePointerIdRef.current !== e.pointerId) return
            resetStick()
          }}
          style={{
            position: 'absolute',
            left: 'max(16px, env(safe-area-inset-left, 16px))',
            bottom: 'max(18px, env(safe-area-inset-bottom, 18px))',
            width: `${JOYSTICK_SIZE}px`,
            height: `${JOYSTICK_SIZE}px`,
            borderRadius: '999px',
            background: 'rgba(34, 48, 56, 0.42)',
            backdropFilter: 'blur(6px)',
            WebkitBackdropFilter: 'blur(6px)',
            border: '2px solid rgba(232, 184, 75, 0.58)',
            boxShadow: '0 8px 24px rgba(15, 24, 30, 0.28), inset 0 0 0 12px rgba(251, 244, 228, 0.06)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            pointerEvents: 'auto',
            touchAction: 'none',
          }}
        >
          {/* Draggable brass-gold knob */}
          <div
            ref={knobRef}
            style={{
              width: `${KNOB_SIZE}px`,
              height: `${KNOB_SIZE}px`,
              borderRadius: '999px',
              background: 'linear-gradient(180deg, #FBF4E4 0%, #E8B84B 100%)',
              border: '2px solid #8A5E14',
              boxShadow: '0 4px 14px rgba(0, 0, 0, 0.35)',
              pointerEvents: 'none',
              willChange: 'transform',
            }}
          />
        </div>
      )}

      {/* Bottom-Right Ergonomic Action Buttons (48px+ touch targets) */}
      {!isFishing && (
      <div
        style={{
          position: 'absolute',
          right: 'max(16px, env(safe-area-inset-right, 16px))',
          bottom: 'max(18px, env(safe-area-inset-bottom, 18px))',
          display: 'flex',
          alignItems: 'flex-end',
          gap: '12px',
          pointerEvents: 'none',
        }}
      >
        {showDiveBtn && (
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation()
              if (isDiving) {
                if (diveDepthRef) diveDepthRef.current = 0
                setDiveDepth?.(0)
                setPlayerMode?.('exploring')
              } else {
                if (diveDepthRef) diveDepthRef.current = 0
                setDiveDepth?.(0)
                setPlayerMode?.('diving')
              }
            }}
            style={{
              pointerEvents: 'auto',
              touchAction: 'none',
              minWidth: '56px',
              height: '56px',
              padding: '0 14px',
              borderRadius: '999px',
              background: 'rgba(24, 136, 150, 0.92)',
              color: '#FBF4E4',
              border: '2px solid #2CC8DB',
              fontSize: '12px',
              fontWeight: 800,
              boxShadow: '0 8px 20px rgba(10, 24, 30, 0.34)',
              cursor: 'pointer',
            }}
          >
            {isDiving ? 'Surface' : 'Dive'}
          </button>
        )}

        {showInteract && (
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation()
              triggerInteract?.()
            }}
            style={{
              pointerEvents: 'auto',
              touchAction: 'none',
              minWidth: '60px',
              height: '60px',
              padding: '0 14px',
              borderRadius: '999px',
              background: 'rgba(232, 184, 75, 0.95)',
              color: '#223038',
              border: '2px solid #FFF8E6',
              fontSize: '12.5px',
              fontWeight: 900,
              boxShadow: '0 8px 22px rgba(20, 30, 36, 0.34)',
              cursor: 'pointer',
            }}
          >
            Act
          </button>
        )}

        {!isDiving && (
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation()
              e.currentTarget.setPointerCapture?.(e.pointerId)
              touchInputRef.current.jumpPressed = true
              touchInputRef.current.jumpHeld = true
            }}
            onPointerUp={(e) => {
              e.stopPropagation()
              touchInputRef.current.jumpHeld = false
            }}
            onPointerCancel={() => {
              touchInputRef.current.jumpHeld = false
            }}
            style={{
              pointerEvents: 'auto',
              touchAction: 'none',
              width: '64px',
              height: '64px',
              borderRadius: '999px',
              background: isGliding ? 'rgba(44, 200, 219, 0.92)' : 'rgba(34, 48, 56, 0.86)',
              color: isGliding ? '#0F1A20' : '#FBF4E4',
              border: `2px solid ${isGliding ? '#FFF8E6' : '#E8B84B'}`,
              fontSize: '12px',
              fontWeight: 800,
              boxShadow: '0 8px 22px rgba(15, 24, 30, 0.36)',
              cursor: 'pointer',
            }}
          >
            {isGliding ? 'Glide' : 'Jump'}
          </button>
        )}
      </div>
      )}
    </div>
  )
}

export default MobileControls
