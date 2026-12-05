let _ctx = null
let _enabled = true
let _unlocked = false
let _unlockHooked = false

const SFX_PATHS = {
  stepGrass: '/audio/walking_grass.mp3',
  stepWood: '/audio/walking_wood.mp3',
  jump: '/audio/jump.mp3',
  plant: '/audio/plant.mp3',
  eggCollect: '/audio/EggCollect.mp3',
  harvest: '/audio/harvest.mp3',
  watering: '/audio/watering.mp3',
  feedScatter: '/audio/FeedScatter.mp3',
  puppyPet: '/audio/puppypet.mp3',
  fishCast: '/audio/fishcast.mp3',
  scrollOpen: '/audio/scroll%20open.mp3',
}

const LOOP_PATHS = {
  background: '/audio/background.mp3',
  birdsong: '/audio/birdsong.mp3',
  night: '/audio/night.mp3',
  campfire: '/audio/campfire.mp3',
  ocean: '/audio/ocean.mp3',
  gliding: '/audio/gliding.mp3',
  underwater: '/audio/underwater.mp3',
}

const _sfxBuffers = new Map()
const _sfxStartOffsets = new Map()
const _sfxRawBytes = new Map()
const _sfxLoading = new Set()
const _sfxLastPlayed = new Map()
const _sfxActiveSource = new Map()
const _loopEls = new Map()
const _loopVols = {
  background: 0,
  birdsong: 0,
  night: 0,
  campfire: 0,
  ocean: 0,
  gliding: 0,
  underwater: 0,
}

if (typeof window !== 'undefined') {
  for (const [key, url] of Object.entries(SFX_PATHS)) {
    fetch(url)
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .then((arr) => {
        if (arr) _sfxRawBytes.set(key, arr)
      })
      .catch(() => {})
  }
}

function getCtx() {
  if (!_enabled || typeof window === 'undefined') return null
  try {
    if (!_ctx) {
      const AC = window.AudioContext || window.webkitAudioContext
      if (!AC) return null
      _ctx = new AC()
    }
    if (_ctx.state === 'suspended') {
      _ctx.resume().catch(() => {})
    }
    return _ctx
  } catch {
    return null
  }
}

function preloadSfxBuffers() {
  const ctx = getCtx()
  if (!ctx) return
  for (const [key, url] of Object.entries(SFX_PATHS)) {
    if (_sfxBuffers.has(key) || _sfxLoading.has(key)) continue
    _sfxLoading.add(key)
    const raw = _sfxRawBytes.get(key)
    const bytesPromise = raw
      ? Promise.resolve(raw.slice(0))
      : fetch(url).then((res) => (res.ok ? res.arrayBuffer() : null))
    bytesPromise
      .then((arr) => (arr ? ctx.decodeAudioData(arr) : null))
      .then((buf) => {
        if (buf) {
          _sfxBuffers.set(key, buf)
          // Find first audible sample so MP3 encoder padding / leading silence never delays SFX
          const ch = buf.getChannelData(0)
          let firstIdx = 0
          for (let i = 0; i < ch.length; i++) {
            if (Math.abs(ch[i]) > 0.018) {
              firstIdx = Math.max(0, i - 128)
              break
            }
          }
          _sfxStartOffsets.set(key, firstIdx / buf.sampleRate)

          // Build reversed buffer for scroll close sound
          if (key === 'scrollOpen') {
            const rev = ctx.createBuffer(buf.numberOfChannels, buf.length, buf.sampleRate)
            for (let c = 0; c < buf.numberOfChannels; c++) {
              const src = buf.getChannelData(c)
              const dst = rev.getChannelData(c)
              for (let i = 0, j = buf.length - 1; i < buf.length; i++, j--) {
                dst[i] = src[j]
              }
            }
            _sfxBuffers.set('scrollClose', rev)
            const rCh = rev.getChannelData(0)
            let rFirst = 0
            for (let i = 0; i < rCh.length; i++) {
              if (Math.abs(rCh[i]) > 0.018) {
                rFirst = Math.max(0, i - 128)
                break
              }
            }
            _sfxStartOffsets.set('scrollClose', rFirst / rev.sampleRate)
          }
        }
      })
      .catch(() => {})
  }
}

function ensureLoopElements() {
  if (typeof window === 'undefined') return
  for (const [key, url] of Object.entries(LOOP_PATHS)) {
    if (_loopEls.has(key)) continue
    const el = new Audio(url)
    el.loop = true
    el.preload = 'auto'
    el.volume = 0
    _loopEls.set(key, el)
  }
}

export function unlockAudio() {
  if (typeof window === 'undefined') return
  _unlocked = true
  getCtx()
  preloadSfxBuffers()
  ensureLoopElements()
  if (_enabled) {
    for (const [key, el] of _loopEls.entries()) {
      if ((_loopVols[key] || 0) > 0.005 && el.paused) {
        el.play().catch(() => {})
      }
    }
  }
}

export function initAudioUnlockListeners() {
  if (typeof window === 'undefined' || _unlockHooked) return
  _unlockHooked = true
  const handler = () => {
    unlockAudio()
    window.removeEventListener('pointerdown', handler)
    window.removeEventListener('keydown', handler)
    window.removeEventListener('touchstart', handler)
  }
  window.addEventListener('pointerdown', handler, { passive: true })
  window.addEventListener('keydown', handler, { passive: true })
  window.addEventListener('touchstart', handler, { passive: true })
}

export function setSoundEnabled(enabled) {
  _enabled = Boolean(enabled)
  if (!_enabled) {
    for (const el of _loopEls.values()) {
      try {
        el.pause()
      } catch {
        // Ignore
      }
    }
  } else if (_unlocked) {
    unlockAudio()
  }
}

export function isSoundEnabled() {
  return _enabled
}

let _lastAutoplayTry = 0

export function updateAmbientAudio(targets, dt = 0.05) {
  if (typeof window === 'undefined') return
  ensureLoopElements()
  const smooth = Math.min(1, dt * 4.5)
  const nowMs = performance.now()
  const canTryAutoplay = _unlocked || nowMs - _lastAutoplayTry > 750
  if (!_unlocked && canTryAutoplay) _lastAutoplayTry = nowMs

  for (const key of Object.keys(LOOP_PATHS)) {
    const el = _loopEls.get(key)
    if (!el) continue
    const target = _enabled ? Math.max(0, Math.min(1, targets[key] || 0)) : 0
    _loopVols[key] += (target - _loopVols[key]) * smooth
    const vol = _loopVols[key]
    el.volume = Math.max(0, Math.min(1, vol))
    if (!_enabled || vol <= 0.004) {
      if (!el.paused) el.pause()
    } else if (el.paused && canTryAutoplay) {
      const p = el.play()
      if (p && typeof p.then === 'function') {
        p.then(() => {
          _unlocked = true
        }).catch(() => {})
      }
    }
  }
}

function playCustomSfx(key, gain = 0.45, playbackRate = 1.0, opts = {}) {
  if (!_enabled) return false
  const ctx = getCtx()
  if (!ctx) return false
  if (!_sfxBuffers.has(key)) {
    preloadSfxBuffers()
    return false
  }
  const nowMs = performance.now()
  if (opts.cooldownMs && nowMs - (_sfxLastPlayed.get(key) || 0) < opts.cooldownMs) {
    return true
  }
  _sfxLastPlayed.set(key, nowMs)

  try {
    if (opts.singleInstance && _sfxActiveSource.has(key)) {
      try {
        _sfxActiveSource.get(key).stop()
      } catch {
        // Ignore
      }
      _sfxActiveSource.delete(key)
    }

    const buf = _sfxBuffers.get(key)
    const offset = _sfxStartOffsets.get(key) || 0
    const src = ctx.createBufferSource()
    const g = ctx.createGain()
    src.buffer = buf
    src.playbackRate.value = playbackRate

    const now = ctx.currentTime
    if (opts.maxDuration && buf.duration - offset > opts.maxDuration) {
      g.gain.setValueAtTime(gain, now)
      g.gain.setValueAtTime(gain, now + Math.max(0.05, opts.maxDuration - 0.25))
      g.gain.exponentialRampToValueAtTime(0.0001, now + opts.maxDuration)
      src.connect(g)
      g.connect(ctx.destination)
      src.start(0, offset)
      src.stop(now + opts.maxDuration + 0.02)
    } else {
      g.gain.value = gain
      src.connect(g)
      g.connect(ctx.destination)
      src.start(0, offset)
    }

    if (opts.singleInstance) {
      _sfxActiveSource.set(key, src)
      src.onended = () => {
        if (_sfxActiveSource.get(key) === src) _sfxActiveSource.delete(key)
      }
    }
    return true
  } catch {
    return false
  }
}

function playTone({
  freq = 440,
  endFreq = null,
  type = 'sine',
  duration = 0.14,
  gain = 0.08,
  delay = 0,
}) {
  const ctx = getCtx()
  if (!ctx) return
  try {
    const now = ctx.currentTime + delay
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, now)
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration)
    }
    g.gain.setValueAtTime(0.0001, now)
    g.gain.linearRampToValueAtTime(gain, now + 0.015)
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration)
    osc.connect(g)
    g.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + duration + 0.02)
  } catch {
    // Ignore audio errors
  }
}

export function playStep(isWood = false) {
  const rate = 0.94 + Math.random() * 0.12
  playCustomSfx(isWood ? 'stepWood' : 'stepGrass', 0.28, rate)
}

export function playJump() {
  // Silent takeoff; jump.mp3 plays on landing instead
}

export function playLand() {
  playCustomSfx('jump', 0.4, 0.96 + Math.random() * 0.08, {
    cooldownMs: 160,
    singleInstance: true,
  })
}

export function playGlideOpen() {
  // Handled smoothly by looping gliding.mp3 in AmbientAudioController
}

export function playPlant() {
  playCustomSfx('plant', 0.4, 0.96 + Math.random() * 0.08, { cooldownMs: 120 })
}

export function playWater() {
  playCustomSfx('watering', 0.38, 1.0, { cooldownMs: 350, singleInstance: true })
}

export function playHarvest() {
  playCustomSfx('harvest', 0.42, 1.0, { cooldownMs: 140 })
}

export function playEggCollect() {
  playCustomSfx('eggCollect', 0.42, 0.96 + Math.random() * 0.08, { cooldownMs: 140 })
}

export function playFeedScatter() {
  playCustomSfx('feedScatter', 0.36, 1.0, {
    cooldownMs: 1500,
    singleInstance: true,
    maxDuration: 1.8,
  })
}

export function playPuppyPet() {
  playCustomSfx('puppyPet', 0.45, 1.0, { cooldownMs: 600, singleInstance: true })
}

export function playFishCast() {
  playCustomSfx('fishCast', 0.4, 1.0, { cooldownMs: 300, singleInstance: true })
}

export function playFishBite() {
  playTone({ freq: 880, endFreq: 1175, type: 'triangle', duration: 0.12, gain: 0.09 })
  playTone({ freq: 1175, type: 'sine', duration: 0.16, gain: 0.08, delay: 0.08 })
}

export function playFishCatch() {
  playTone({ freq: 523, type: 'triangle', duration: 0.12, gain: 0.08, delay: 0.0 })
  playTone({ freq: 659, type: 'triangle', duration: 0.12, gain: 0.08, delay: 0.09 })
  playTone({ freq: 784, type: 'triangle', duration: 0.12, gain: 0.08, delay: 0.18 })
  playTone({ freq: 1046, type: 'triangle', duration: 0.24, gain: 0.09, delay: 0.27 })
}

export function playFishEscape() {
  playTone({ freq: 420, endFreq: 190, type: 'sine', duration: 0.22, gain: 0.07 })
}

export function playPanelOpen() {
  playCustomSfx('scrollOpen', 0.45, 1.0, { cooldownMs: 120, singleInstance: true })
}

export function playPanelClose() {
  playCustomSfx('scrollClose', 0.45, 1.0, { cooldownMs: 120, singleInstance: true })
}
