export function isTouchDevice() {
  if (typeof window === 'undefined') return false
  return (
    window.matchMedia?.('(pointer: coarse)').matches ||
    window.innerWidth < 900 ||
    (navigator.maxTouchPoints ?? 0) > 0
  )
}

export function isFullscreenActive() {
  if (typeof document === 'undefined') return false
  return Boolean(document.fullscreenElement || document.webkitFullscreenElement)
}

export function isPortraitViewport() {
  if (typeof window === 'undefined') return false
  return window.innerHeight > window.innerWidth
}

export async function enterFullscreenLandscape() {
  const el = document.documentElement
  let fullscreenEntered = false
  let orientationLocked = false

  try {
    if (!isFullscreenActive()) {
      if (el.requestFullscreen) {
        await el.requestFullscreen()
        fullscreenEntered = true
      } else if (el.webkitRequestFullscreen) {
        await el.webkitRequestFullscreen()
        fullscreenEntered = true
      }
    } else {
      fullscreenEntered = true
    }
  } catch {
    fullscreenEntered = isFullscreenActive()
  }

  try {
    if (typeof screen !== 'undefined' && screen.orientation?.lock) {
      await screen.orientation.lock('landscape')
      orientationLocked = true
    }
  } catch {
    orientationLocked = false
  }

  const needsManualRotate = !orientationLocked && isPortraitViewport()
  return { fullscreenEntered, orientationLocked, needsManualRotate }
}

export async function exitFullscreenLandscape() {
  try {
    if (isFullscreenActive()) {
      if (document.exitFullscreen) {
        await document.exitFullscreen()
      } else if (document.webkitExitFullscreen) {
        await document.webkitExitFullscreen()
      }
    }
  } catch {
    // Ignore exit errors on unsupported browsers
  }

  try {
    if (typeof screen !== 'undefined' && screen.orientation?.unlock) {
      screen.orientation.unlock()
    }
  } catch {
    // Ignore unlock errors on unsupported browsers
  }
}
