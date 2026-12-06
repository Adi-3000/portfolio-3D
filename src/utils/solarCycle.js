import * as THREE from 'three'

export const SOLAR_CYCLE_DURATION_SEC = 150 // 2.5 minutes full Dawn -> Morning -> Afternoon -> Dusk -> Night cycle

const KEYFRAMES = [
  {
    t: 0.0, // Morning
    bg: new THREE.Color('#f8d59c'),
    fog: new THREE.Color('#f8d59c'),
    amb: new THREE.Color('#fff3dc'),
    ambI: 0.16,
    hemiSky: new THREE.Color('#fff1d0'),
    hemiGround: new THREE.Color('#5d8a2d'),
    hemiI: 0.72,
    sun: new THREE.Color('#ffe4b0'),
    sunI: 1.85,
    rim: new THREE.Color('#a4d4ff'),
    rimI: 0.45,
    exposure: 0.94,
    zenith: new THREE.Color('#4E97CC'),
    azure: new THREE.Color('#6EB6E5'),
    cream: new THREE.Color('#F7E9D6'),
    horizon: new THREE.Color('#FFD79B'),
    lowerMist: new THREE.Color('#F4C48A'),
    skySun: new THREE.Color('#FFF4D0'),
    sunGlow: new THREE.Color('#FFD185'),
    cloudEmissive: new THREE.Color('#FFDFA8'),
    cloudEmissiveI: 0.18,
    horizonSil: new THREE.Color('#B7A9D6'),
    horizonSilOp: 0.38,
    nightFactor: 0.0,
    sunRayI: 1.0,
  },
  {
    t: 0.26, // Afternoon
    bg: new THREE.Color('#f6cc8d'),
    fog: new THREE.Color('#f6cc8d'),
    amb: new THREE.Color('#ffeed0'),
    ambI: 0.18,
    hemiSky: new THREE.Color('#ffe9be'),
    hemiGround: new THREE.Color('#568229'),
    hemiI: 0.7,
    sun: new THREE.Color('#ffd696'),
    sunI: 1.78,
    rim: new THREE.Color('#b0d2ff'),
    rimI: 0.44,
    exposure: 0.94,
    zenith: new THREE.Color('#4A8BC2'),
    azure: new THREE.Color('#77B6DF'),
    cream: new THREE.Color('#FAE2C4'),
    horizon: new THREE.Color('#FFC782'),
    lowerMist: new THREE.Color('#EBB47A'),
    skySun: new THREE.Color('#FFE8B6'),
    sunGlow: new THREE.Color('#FFC272'),
    cloudEmissive: new THREE.Color('#FFD096'),
    cloudEmissiveI: 0.2,
    horizonSil: new THREE.Color('#B59FC9'),
    horizonSilOp: 0.42,
    nightFactor: 0.0,
    sunRayI: 0.9,
  },
  {
    t: 0.48, // Dusk / Sunset
    bg: new THREE.Color('#9c6b86'),
    fog: new THREE.Color('#b6787e'),
    amb: new THREE.Color('#d99bb0'),
    ambI: 0.32,
    hemiSky: new THREE.Color('#d48996'),
    hemiGround: new THREE.Color('#53593a'),
    hemiI: 0.82,
    sun: new THREE.Color('#ff9d63'),
    sunI: 1.35,
    rim: new THREE.Color('#8ea2e6'),
    rimI: 0.62,
    exposure: 1.01,
    zenith: new THREE.Color('#2E3A6B'),
    azure: new THREE.Color('#6F5480'),
    cream: new THREE.Color('#D98E80'),
    horizon: new THREE.Color('#FF9260'),
    lowerMist: new THREE.Color('#8F5973'),
    skySun: new THREE.Color('#FFBE7E'),
    sunGlow: new THREE.Color('#FF7F58'),
    cloudEmissive: new THREE.Color('#BA727C'),
    cloudEmissiveI: 0.28,
    horizonSil: new THREE.Color('#5C4B7A'),
    horizonSilOp: 0.5,
    nightFactor: 0.45,
    sunRayI: 0.45,
  },
  {
    t: 0.68, // Night
    bg: new THREE.Color('#222447'),
    fog: new THREE.Color('#2c2d54'),
    amb: new THREE.Color('#7c92db'),
    ambI: 0.34,
    hemiSky: new THREE.Color('#5b6fb8'),
    hemiGround: new THREE.Color('#2d4234'),
    hemiI: 0.68,
    sun: new THREE.Color('#9db5f0'),
    sunI: 0.88,
    rim: new THREE.Color('#6a84cf'),
    rimI: 0.5,
    exposure: 0.96,
    zenith: new THREE.Color('#131736'),
    azure: new THREE.Color('#212752'),
    cream: new THREE.Color('#393F6E'),
    horizon: new THREE.Color('#4B4A7D'),
    lowerMist: new THREE.Color('#26284F'),
    skySun: new THREE.Color('#C8D8FF'),
    sunGlow: new THREE.Color('#6376B8'),
    cloudEmissive: new THREE.Color('#3D4478'),
    cloudEmissiveI: 0.32,
    horizonSil: new THREE.Color('#1C1D42'),
    horizonSilOp: 0.6,
    nightFactor: 1.0,
    sunRayI: 0.08,
  },
  {
    t: 0.89, // Dawn / Sunrise
    bg: new THREE.Color('#dfa194'),
    fog: new THREE.Color('#e3a792'),
    amb: new THREE.Color('#f7d0c4'),
    ambI: 0.3,
    hemiSky: new THREE.Color('#e6b2bd'),
    hemiGround: new THREE.Color('#6a8b42'),
    hemiI: 0.9,
    sun: new THREE.Color('#ffc496'),
    sunI: 1.55,
    rim: new THREE.Color('#a8c8f5'),
    rimI: 0.68,
    exposure: 1.02,
    zenith: new THREE.Color('#3F5D99'),
    azure: new THREE.Color('#7C84BA'),
    cream: new THREE.Color('#F5C8B8'),
    horizon: new THREE.Color('#FFB18A'),
    lowerMist: new THREE.Color('#D4968A'),
    skySun: new THREE.Color('#FFE0B8'),
    sunGlow: new THREE.Color('#FFA47C'),
    cloudEmissive: new THREE.Color('#E8A694'),
    cloudEmissiveI: 0.24,
    horizonSil: new THREE.Color('#8E7BA8'),
    horizonSilOp: 0.45,
    nightFactor: 0.2,
    sunRayI: 0.6,
  },
]

export function createSolarSample() {
  return {
    bg: new THREE.Color(),
    fog: new THREE.Color(),
    amb: new THREE.Color(),
    ambI: 0.28,
    hemiSky: new THREE.Color(),
    hemiGround: new THREE.Color(),
    hemiI: 1.1,
    sun: new THREE.Color(),
    sunI: 2.2,
    rim: new THREE.Color(),
    rimI: 0.75,
    exposure: 1.06,
    zenith: new THREE.Color(),
    azure: new THREE.Color(),
    cream: new THREE.Color(),
    horizon: new THREE.Color(),
    lowerMist: new THREE.Color(),
    skySun: new THREE.Color(),
    sunGlow: new THREE.Color(),
    cloudEmissive: new THREE.Color(),
    cloudEmissiveI: 0.18,
    horizonSil: new THREE.Color(),
    horizonSilOp: 0.38,
    nightFactor: 0,
    sunRayI: 1,
  }
}

export function sampleSolarCycle(rawPhase, out) {
  const phase = ((rawPhase % 1) + 1) % 1
  let a = KEYFRAMES[KEYFRAMES.length - 1]
  let b = KEYFRAMES[0]
  let span = 1 - a.t + b.t
  let dist = phase >= a.t ? phase - a.t : phase + (1 - a.t)

  for (let i = 0; i < KEYFRAMES.length - 1; i++) {
    if (phase >= KEYFRAMES[i].t && phase < KEYFRAMES[i + 1].t) {
      a = KEYFRAMES[i]
      b = KEYFRAMES[i + 1]
      span = b.t - a.t
      dist = phase - a.t
      break
    }
  }

  const u = Math.max(0, Math.min(1, dist / Math.max(1e-5, span)))
  const s = 0.5 - 0.5 * Math.cos(u * Math.PI)

  out.bg.lerpColors(a.bg, b.bg, s)
  out.fog.lerpColors(a.fog, b.fog, s)
  out.amb.lerpColors(a.amb, b.amb, s)
  out.ambI = a.ambI + (b.ambI - a.ambI) * s
  out.hemiSky.lerpColors(a.hemiSky, b.hemiSky, s)
  out.hemiGround.lerpColors(a.hemiGround, b.hemiGround, s)
  out.hemiI = a.hemiI + (b.hemiI - a.hemiI) * s
  out.sun.lerpColors(a.sun, b.sun, s)
  out.sunI = a.sunI + (b.sunI - a.sunI) * s
  out.rim.lerpColors(a.rim, b.rim, s)
  out.rimI = a.rimI + (b.rimI - a.rimI) * s
  out.exposure = a.exposure + (b.exposure - a.exposure) * s
  out.zenith.lerpColors(a.zenith, b.zenith, s)
  out.azure.lerpColors(a.azure, b.azure, s)
  out.cream.lerpColors(a.cream, b.cream, s)
  out.horizon.lerpColors(a.horizon, b.horizon, s)
  out.lowerMist.lerpColors(a.lowerMist, b.lowerMist, s)
  out.skySun.lerpColors(a.skySun, b.skySun, s)
  out.sunGlow.lerpColors(a.sunGlow, b.sunGlow, s)
  out.cloudEmissive.lerpColors(a.cloudEmissive, b.cloudEmissive, s)
  out.cloudEmissiveI = a.cloudEmissiveI + (b.cloudEmissiveI - a.cloudEmissiveI) * s
  out.horizonSil.lerpColors(a.horizonSil, b.horizonSil, s)
  out.horizonSilOp = a.horizonSilOp + (b.horizonSilOp - a.horizonSilOp) * s
  out.nightFactor = a.nightFactor + (b.nightFactor - a.nightFactor) * s
  out.sunRayI = a.sunRayI + (b.sunRayI - a.sunRayI) * s
  return out
}
