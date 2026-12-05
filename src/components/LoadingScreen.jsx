import React, { useEffect, useState } from 'react'

const SCATTER_CLOUDS = [
  { id: 'tl', top: '-12%', left: '-12%', w: '56%', h: '52%', sx: '-118%', sy: '-92%', rot: '-16deg', delay: '0ms' },
  { id: 'tr', top: '-12%', left: '54%', w: '58%', h: '52%', sx: '118%', sy: '-92%', rot: '16deg', delay: '30ms' },
  { id: 'ml', top: '20%', left: '-18%', w: '58%', h: '58%', sx: '-132%', sy: '8%', rot: '-12deg', delay: '55ms' },
  { id: 'mr', top: '20%', left: '58%', w: '58%', h: '58%', sx: '132%', sy: '-8%', rot: '12deg', delay: '70ms' },
  { id: 'bl', top: '54%', left: '-14%', w: '58%', h: '56%', sx: '-115%', sy: '105%', rot: '14deg', delay: '45ms' },
  { id: 'br', top: '54%', left: '54%', w: '60%', h: '56%', sx: '115%', sy: '105%', rot: '-14deg', delay: '20ms' },
  { id: 'tc', top: '-14%', left: '22%', w: '56%', h: '48%', sx: '-12%', sy: '-125%', rot: '-8deg', delay: '65ms' },
  { id: 'bc', top: '62%', left: '22%', w: '56%', h: '50%', sx: '12%', sy: '125%', rot: '8deg', delay: '40ms' },
]

function ScatterCloud({ cloud, scattered = false }) {
  return (
    <div
      style={{
        position: 'absolute',
        top: cloud.top,
        left: cloud.left,
        width: cloud.w,
        height: cloud.h,
        pointerEvents: 'none',
        transform: scattered
          ? `translate3d(${cloud.sx}, ${cloud.sy}, 0) scale(1.55) rotate(${cloud.rot})`
          : 'translate3d(0, 0, 0) scale(1.06) rotate(0deg)',
        opacity: scattered ? 0 : 0.98,
        transition: `transform 1150ms cubic-bezier(0.22, 1, 0.36, 1) ${cloud.delay}, opacity 920ms ease ${cloud.delay}`,
        willChange: 'transform, opacity',
      }}
    >
      <svg
        viewBox="0 0 360 240"
        preserveAspectRatio="none"
        style={{ width: '100%', height: '100%', display: 'block', filter: 'drop-shadow(0 10px 24px rgba(154, 108, 64, 0.18))' }}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`cloudGrad-${cloud.id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFFDF8" />
            <stop offset="70%" stopColor="#FCECD6" />
            <stop offset="100%" stopColor="#EAC6A6" />
          </linearGradient>
        </defs>
        <path
          d="M36 168 C14 166 4 140 22 118 C14 86 42 54 78 60 C96 24 148 16 184 42 C214 14 274 22 292 64 C332 62 356 96 340 130 C358 156 340 190 306 192 C276 218 220 218 184 202 C142 222 86 216 60 192 C44 190 38 180 36 168 Z"
          fill={`url(#cloudGrad-${cloud.id})`}
        />
      </svg>
    </div>
  )
}

export function LoadingScreen({ ready = false }) {
  const [progress, setProgress] = useState(14)
  const [parted, setParted] = useState(false)
  const [hidden, setHidden] = useState(false)

  // Smooth progress climb before WebGL finishes, then 100% -> scatter clouds
  useEffect(() => {
    if (ready) {
      setProgress(100)
      const partTimer = setTimeout(() => setParted(true), 180)
      const hideTimer = setTimeout(() => setHidden(true), 1420)
      return () => {
        clearTimeout(partTimer)
        clearTimeout(hideTimer)
      }
    }

    setHidden(false)
    setParted(false)
    const interval = setInterval(() => {
      setProgress((prev) => (prev < 88 ? prev + Math.max(1, (88 - prev) * 0.14) : prev))
    }, 80)
    return () => clearInterval(interval)
  }, [ready])

  if (hidden) return null

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 60,
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        pointerEvents: parted ? 'none' : 'auto',
        userSelect: 'none',
      }}
    >
      {/* Warm golden-hour backdrop fading away as clouds scatter */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: 'radial-gradient(circle at 50% 42%, rgba(255, 247, 228, 0.96) 0%, rgba(247, 216, 158, 0.92) 60%, rgba(230, 177, 106, 0.9) 100%)',
          opacity: parted ? 0 : 1,
          transition: 'opacity 520ms ease',
        }}
      />

      {/* Scattering fluffy cloud clusters parting outward as the camera swoops in */}
      {SCATTER_CLOUDS.map((cloud) => (
        <ScatterCloud key={cloud.id} cloud={cloud} scattered={parted} />
      ))}

      {/* Center Emblem & Progress Bar */}
      <div
        style={{
          position: 'relative',
          zIndex: 2,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '14px',
          width: 'min(320px, 82vw)',
          transform: parted ? 'scale(1.08)' : 'scale(1)',
          opacity: parted ? 0 : 1,
          transition: 'transform 520ms cubic-bezier(0.22, 1, 0.36, 1), opacity 420ms ease',
        }}
      >
        <div
          style={{
            width: '74px',
            height: '74px',
            borderRadius: '999px',
            background: 'linear-gradient(180deg, #FFFDF7 0%, #F6E2B3 100%)',
            border: '3px solid #D99B38',
            boxShadow: '0 12px 30px rgba(62, 38, 12, 0.25)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            animation: 'skyIsleBob 2.2s ease-in-out infinite',
          }}
        >
          <svg width="38" height="38" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <circle cx="12" cy="12" r="9.5" stroke="#223038" strokeWidth="1.6" />
            <path
              d="M15.8 8.2l-2.4 5.2-5.2 2.4 2.4-5.2 5.2-2.4z"
              fill="#2CC8DB"
              stroke="#223038"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            <circle cx="12" cy="12" r="1.3" fill="#E8B84B" />
          </svg>
        </div>

        <div style={{ textAlign: 'center' }}>
          <div
            style={{
              fontSize: '21px',
              fontWeight: 900,
              color: '#223038',
              letterSpacing: '0.02em',
              textShadow: '0 2px 0 rgba(255, 255, 255, 0.7)',
            }}
          >
            Aaditya's Portfolio
          </div>
          <div style={{ fontSize: '12px', fontWeight: 700, color: '#6B4E26', marginTop: '3px' }}>
            {progress >= 100 ? 'Welcome to the Island!' : 'Preparing meadows, crops & tide...'}
          </div>
        </div>

        {/* Cozy wooden-brass progress bar */}
        <div
          style={{
            width: '100%',
            height: '14px',
            borderRadius: '999px',
            background: 'rgba(34, 48, 56, 0.88)',
            border: '2px solid #D99B38',
            padding: '2px',
            boxShadow: '0 6px 16px rgba(45, 28, 8, 0.22)',
            boxSizing: 'border-box',
          }}
        >
          <div
            style={{
              width: `${Math.round(progress)}%`,
              height: '100%',
              borderRadius: '999px',
              background: 'linear-gradient(90deg, #F3B749 0%, #FFE07D 55%, #34D399 100%)',
              transition: 'width 180ms ease-out',
            }}
          />
        </div>
      </div>

      <style>{`
        @keyframes skyIsleBob {
          0%, 100% { transform: translateY(0px) rotate(0deg); }
          50% { transform: translateY(-5px) rotate(6deg); }
        }
      `}</style>
    </div>
  )
}

export default LoadingScreen
