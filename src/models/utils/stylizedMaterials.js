import * as THREE from 'three'

// ---------------------------------------------------------------------------
// Module-level caches so textures & gradient maps are generated once per app
// ---------------------------------------------------------------------------
const _textureCache = new Map()
const _gradientCache = new Map()
const _materialCache = new Map()

function seededRng(seed = 1) {
  let a = (Math.floor(seed * 9973) + 0x9e3779b9) >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function makeCanvas(size = 256) {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  return { canvas, ctx: canvas.getContext('2d'), size }
}

function finalizeTexture(canvas, { repeatX = 1, repeatY = 1, srgb = true } = {}) {
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(repeatX, repeatY)
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}

function cachedTexture(key, builder) {
  if (_textureCache.has(key)) return _textureCache.get(key)
  const tex = builder()
  _textureCache.set(key, tex)
  return tex
}

// ---------------------------------------------------------------------------
// 1. Custom 3-Step / 4-Step Toon Gradient Maps (Bright Warm Bands)
// ---------------------------------------------------------------------------
export function getToonGradient(steps = 4) {
  if (_gradientCache.has(steps)) return _gradientCache.get(steps)

  // Luminous warm cel bands so shaded areas remain readable and warm
  const palettes = {
    3: [158, 206, 255],
    4: [148, 186, 222, 255],
    5: [142, 174, 206, 232, 255],
  }
  const vals = palettes[steps] || palettes[4]
  const data = new Uint8Array(vals.length * 4)
  for (let i = 0; i < vals.length; i++) {
    const v = vals[i]
    data[i * 4 + 0] = v
    data[i * 4 + 1] = v
    data[i * 4 + 2] = v
    data[i * 4 + 3] = 255
  }

  const tex = new THREE.DataTexture(data, vals.length, 1, THREE.RGBAFormat)
  tex.minFilter = THREE.NearestFilter
  tex.magFilter = THREE.NearestFilter
  tex.generateMipmaps = false
  tex.needsUpdate = true
  _gradientCache.set(steps, tex)
  return tex
}

// ---------------------------------------------------------------------------
// 2. Painterly Grass & Foliage Leaf Textures
// ---------------------------------------------------------------------------
export function getPainterlyGrassTexture(repeat = 6) {
  const key = `grass:${repeat}:v2`
  return cachedTexture(key, () => {
    const { canvas, ctx, size } = makeCanvas(512)
    const rng = seededRng(101)

    ctx.fillStyle = '#73BC47'
    ctx.fillRect(0, 0, size, size)

    // Soft macro meadow blotches (wrapped seamlessly across edges)
    const tones = ['#89D058', '#68B23F', '#96DD65', '#5AA337', '#7BC44B', '#84C94E']
    for (let i = 0; i < 680; i++) {
      const x = rng() * size
      const y = rng() * size
      const rx = 10 + rng() * 34
      const ry = 7 + rng() * 22
      const rot = rng() * Math.PI
      ctx.fillStyle = tones[Math.floor(rng() * tones.length)]
      ctx.globalAlpha = 0.24 + rng() * 0.3
      for (const ox of [-size, 0, size]) {
        for (const oy of [-size, 0, size]) {
          if (x + ox + rx < 0 || x + ox - rx > size || y + oy + ry < 0 || y + oy - ry > size) continue
          ctx.beginPath()
          ctx.ellipse(x + ox, y + oy, rx, ry, rot, 0, Math.PI * 2)
          ctx.fill()
        }
      }
    }

    // Crisp painterly grass blade strokes
    for (let i = 0; i < 1600; i++) {
      const x = rng() * size
      const y = rng() * size
      const h = 7 + rng() * 14
      const dx = (rng() - 0.5) * 6
      ctx.strokeStyle = rng() > 0.44 ? '#A4E670' : '#4C8F30'
      ctx.globalAlpha = 0.28 + rng() * 0.34
      ctx.lineWidth = 1.2 + rng() * 1.8
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + dx, y - h)
      ctx.stroke()
    }

    // Subtle 3-leaf clover clusters & warm wildflower/pebble flecks
    for (let i = 0; i < 85; i++) {
      const cx = rng() * size
      const cy = rng() * size
      const r = 2.4 + rng() * 2.2
      ctx.fillStyle = rng() > 0.4 ? '#9BE268' : '#589E39'
      ctx.globalAlpha = 0.36
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI * 2 + rng() * 0.4
        ctx.beginPath()
        ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, r * 0.72, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    for (let i = 0; i < 140; i++) {
      ctx.fillStyle = rng() > 0.35 ? '#A68054' : '#F8E686'
      ctx.globalAlpha = 0.24
      ctx.beginPath()
      ctx.arc(rng() * size, rng() * size, 1.4 + rng() * 1.4, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1

    return finalizeTexture(canvas, { repeatX: repeat, repeatY: repeat, srgb: true })
  })
}

export function getPainterlyGrassBump(repeat = 6) {
  const key = `grassBump:${repeat}:v2`
  return cachedTexture(key, () => {
    const { canvas, ctx, size } = makeCanvas(512)
    const rng = seededRng(102)
    ctx.fillStyle = '#808080'
    ctx.fillRect(0, 0, size, size)
    for (let i = 0; i < 1800; i++) {
      const v = Math.floor(88 + rng() * 140)
      ctx.strokeStyle = `rgb(${v},${v},${v})`
      ctx.lineWidth = 1.6
      const x = rng() * size
      const y = rng() * size
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + (rng() - 0.5) * 5, y - 6 - rng() * 10)
      ctx.stroke()
    }
    return finalizeTexture(canvas, { repeatX: repeat, repeatY: repeat, srgb: false })
  })
}

function drawPointedLeaf(ctx, x, y, len, wid, ang) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(ang)
  ctx.beginPath()
  ctx.moveTo(-len * 0.5, 0)
  ctx.quadraticCurveTo(0, -wid, len * 0.5, 0)
  ctx.quadraticCurveTo(0, wid, -len * 0.5, 0)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}

export function getFoliageLeafTexture(baseHex = '#62AF44') {
  const key = `leaf:${baseHex}:v2`
  return cachedTexture(key, () => {
    const { canvas, ctx, size } = makeCanvas(512)
    const rng = seededRng(203)
    const base = new THREE.Color(baseHex)
    const light = base.clone().offsetHSL(0.025, 0.06, 0.16)
    const deep = base.clone().offsetHSL(-0.02, 0.05, -0.14)
    const mid = base.clone()

    ctx.fillStyle = `#${deep.getHexString()}`
    ctx.fillRect(0, 0, size, size)

    const palette = [
      `#${deep.getHexString()}`,
      `#${mid.getHexString()}`,
      `#${mid.getHexString()}`,
      `#${light.getHexString()}`,
    ]

    // Layered pointed leaf-cluster dabs wrapped seamlessly
    for (let i = 0; i < 620; i++) {
      const x = rng() * size
      const y = rng() * size
      const len = 18 + rng() * 26
      const wid = len * (0.42 + rng() * 0.18)
      const ang = rng() * Math.PI * 2
      ctx.fillStyle = palette[Math.floor(rng() * palette.length)]
      ctx.globalAlpha = 0.62 + rng() * 0.34
      for (const ox of [-size, 0, size]) {
        for (const oy of [-size, 0, size]) {
          if (x + ox + len < 0 || x + ox - len > size || y + oy + len < 0 || y + oy - len > size) continue
          drawPointedLeaf(ctx, x + ox, y + oy, len, wid, ang)
        }
      }
    }

    // Crisp sunlit leaf-tip highlights
    ctx.fillStyle = `#${light.clone().offsetHSL(0.02, 0.05, 0.1).getHexString()}`
    for (let i = 0; i < 160; i++) {
      const x = rng() * size
      const y = rng() * size
      const len = 10 + rng() * 14
      ctx.globalAlpha = 0.35 + rng() * 0.25
      drawPointedLeaf(ctx, x, y, len, len * 0.38, rng() * Math.PI * 2)
    }
    ctx.globalAlpha = 1
    return finalizeTexture(canvas, { repeatX: 2, repeatY: 2, srgb: true })
  })
}

export function getFoliageLeafBump(repeat = 2) {
  const key = `leafBump:${repeat}`
  return cachedTexture(key, () => {
    const { canvas, ctx, size } = makeCanvas(256)
    const rng = seededRng(204)
    ctx.fillStyle = '#686868'
    ctx.fillRect(0, 0, size, size)
    for (let i = 0; i < 420; i++) {
      const v = Math.floor(110 + rng() * 135)
      ctx.fillStyle = `rgb(${v},${v},${v})`
      ctx.globalAlpha = 0.55
      drawPointedLeaf(ctx, rng() * size, rng() * size, 10 + rng() * 14, 5 + rng() * 6, rng() * Math.PI * 2)
    }
    ctx.globalAlpha = 1
    return finalizeTexture(canvas, { repeatX: repeat, repeatY: repeat, srgb: false })
  })
}

// ---------------------------------------------------------------------------
// 3. Warm Honey/Oak Hand-Painted Wood Plank, Bark & Shingle Textures
// ---------------------------------------------------------------------------
export function getWoodPlankTexture(variant = 'plank', repeatX = 1, repeatY = 1) {
  const key = `wood:${variant}:${repeatX}:${repeatY}`
  return cachedTexture(key, () => {
    const { canvas, ctx, size } = makeCanvas(256)
    const rng = seededRng(variant === 'bark' ? 311 : variant === 'dark' ? 322 : 333)

    // Warm, bright mid-tone wood palettes (never muddy black when rendered with #ffffff)
    const baseColors = {
      plank: ['#D7A46A', '#C9945A', '#E3B67D', '#B8824A'],
      dark: ['#BA8856', '#A97748', '#C99867', '#98673A'],
      bark: ['#B6855A', '#A5744B', '#C6966B', '#92633D'],
      shingle: ['#CA935E', '#BA824E', '#D8A370', '#A8703F'],
    }
    const seamColors = {
      plank: '#7C512B',
      dark: '#6C4424',
      bark: '#6E482A',
      shingle: '#734926',
    }
    const cols = baseColors[variant] || baseColors.plank
    const seamCol = seamColors[variant] || seamColors.plank

    ctx.fillStyle = cols[0]
    ctx.fillRect(0, 0, size, size)

    if (variant === 'plank' || variant === 'shingle') {
      const rows = variant === 'shingle' ? 6 : 4
      const rowH = size / rows
      for (let r = 0; r < rows; r++) {
        ctx.fillStyle = cols[r % cols.length]
        ctx.fillRect(0, r * rowH, size, rowH)

        for (let s = 0; s < 36; s++) {
          ctx.strokeStyle = s % 3 === 0 ? cols[2] : cols[3]
          ctx.globalAlpha = 0.24 + rng() * 0.24
          ctx.lineWidth = 1 + rng() * 1.8
          const y = r * rowH + rng() * rowH
          ctx.beginPath()
          ctx.moveTo(0, y)
          ctx.bezierCurveTo(
            size * 0.33,
            y + (rng() - 0.5) * 6,
            size * 0.66,
            y + (rng() - 0.5) * 6,
            size,
            y + (rng() - 0.5) * 3
          )
          ctx.stroke()
        }

        if (rng() > 0.35) {
          const kx = 24 + rng() * (size - 48)
          const ky = r * rowH + rowH * (0.3 + rng() * 0.4)
          ctx.strokeStyle = cols[3]
          ctx.globalAlpha = 0.45
          ctx.lineWidth = 1.6
          ctx.beginPath()
          ctx.ellipse(kx, ky, 9, 4, 0, 0, Math.PI * 2)
          ctx.stroke()
        }

        // Crisp warm-brown plank seam line
        ctx.globalAlpha = 0.65
        ctx.fillStyle = seamCol
        ctx.fillRect(0, r * rowH, size, 2.5)

        const jx = Math.floor(((r * 0.43 + 0.22) % 1) * size)
        ctx.fillRect(jx, r * rowH, 2.2, rowH)
      }
    } else {
      for (let s = 0; s < 140; s++) {
        ctx.strokeStyle = cols[Math.floor(rng() * cols.length)]
        ctx.globalAlpha = 0.48 + rng() * 0.36
        ctx.lineWidth = 1.5 + rng() * 3.5
        const x = rng() * size
        ctx.beginPath()
        ctx.moveTo(x, 0)
        ctx.bezierCurveTo(
          x + (rng() - 0.5) * 14,
          size * 0.33,
          x + (rng() - 0.5) * 14,
          size * 0.66,
          x + (rng() - 0.5) * 8,
          size
        )
        ctx.stroke()
      }
      for (let c = 0; c < 26; c++) {
        ctx.strokeStyle = seamCol
        ctx.globalAlpha = 0.38
        ctx.lineWidth = 1.8
        const x = rng() * size
        const y0 = rng() * size
        ctx.beginPath()
        ctx.moveTo(x, y0)
        ctx.lineTo(x + (rng() - 0.5) * 6, y0 + 20 + rng() * 45)
        ctx.stroke()
      }
    }

    ctx.globalAlpha = 1
    return finalizeTexture(canvas, { repeatX, repeatY, srgb: true })
  })
}

export function getWoodBumpTexture(variant = 'plank', repeatX = 1, repeatY = 1) {
  const key = `woodBump:${variant}:${repeatX}:${repeatY}`
  return cachedTexture(key, () => {
    const { canvas, ctx, size } = makeCanvas(256)
    const rng = seededRng(399)
    ctx.fillStyle = '#888888'
    ctx.fillRect(0, 0, size, size)
    const horizontal = variant === 'plank' || variant === 'shingle'
    for (let i = 0; i < 160; i++) {
      const v = Math.floor(95 + rng() * 100)
      ctx.strokeStyle = `rgb(${v},${v},${v})`
      ctx.lineWidth = 1.5
      ctx.beginPath()
      if (horizontal) {
        const y = rng() * size
        ctx.moveTo(0, y)
        ctx.lineTo(size, y + (rng() - 0.5) * 4)
      } else {
        const x = rng() * size
        ctx.moveTo(x, 0)
        ctx.lineTo(x + (rng() - 0.5) * 5, size)
      }
      ctx.stroke()
    }
    if (horizontal) {
      const rows = variant === 'shingle' ? 6 : 4
      ctx.fillStyle = '#383838'
      for (let r = 0; r < rows; r++) {
        ctx.fillRect(0, (r * size) / rows, size, 3)
      }
    }
    return finalizeTexture(canvas, { repeatX, repeatY, srgb: false })
  })
}

// ---------------------------------------------------------------------------
// 4. Warm Sunlit Sandstone / Mossy Gray-Tan Stone & Earth Strata Textures
// ---------------------------------------------------------------------------
export function getMossyStoneTexture(variant = 'mossy', repeatX = 1, repeatY = 1) {
  const key = `stone:${variant}:${repeatX}:${repeatY}:v2`
  return cachedTexture(key, () => {
    const { canvas, ctx, size } = makeCanvas(512)
    const rng = seededRng(variant === 'carved' ? 405 : variant === 'soot' ? 419 : 431)

    // Warm sunlit limestone / sandstone base
    ctx.fillStyle = variant === 'soot' ? '#B2AFA0' : '#C8C4B4'
    ctx.fillRect(0, 0, size, size)

    // Crisp chiseled stone facet patches wrapped seamlessly
    const stoneTones = ['#D6D3C4', '#B9B5A4', '#A7A393', '#E0DDD0', '#B0AC9B']
    for (let i = 0; i < 480; i++) {
      const cx = rng() * size
      const cy = rng() * size
      const r = 8 + rng() * 24
      ctx.fillStyle = stoneTones[Math.floor(rng() * stoneTones.length)]
      ctx.globalAlpha = 0.24 + rng() * 0.28
      ctx.beginPath()
      const sides = 5
      const rot = rng() * Math.PI * 2
      for (let s = 0; s < sides; s++) {
        const a = rot + (s / sides) * Math.PI * 2
        const rr = r * (0.72 + rng() * 0.45)
        const px = cx + Math.cos(a) * rr
        const py = cy + Math.sin(a) * rr
        if (s === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
      ctx.closePath()
      ctx.fill()
    }

    // Fine stone grain speckling
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = rng() > 0.5 ? '#EAE7DA' : '#858173'
      ctx.globalAlpha = 0.16 + rng() * 0.18
      ctx.fillRect(rng() * size, rng() * size, 1.5 + rng() * 2, 1.5 + rng() * 2)
    }

    // Sharp rock fissure cracks with subtle sunlit bevel edge
    for (let i = 0; i < 36; i++) {
      let x = rng() * size
      let y = rng() * size
      const pts = [[x, y]]
      for (let s = 0; s < 5; s++) {
        x += (rng() - 0.5) * 44
        y += (rng() - 0.5) * 44
        pts.push([x, y])
      }
      ctx.strokeStyle = '#6E6B5E'
      ctx.globalAlpha = 0.48
      ctx.lineWidth = 1.6
      ctx.beginPath()
      pts.forEach(([px, py], idx) => (idx === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)))
      ctx.stroke()

      ctx.strokeStyle = '#EAE6D8'
      ctx.globalAlpha = 0.25
      ctx.lineWidth = 1.1
      ctx.beginPath()
      pts.forEach(([px, py], idx) => (idx === 0 ? ctx.moveTo(px + 1.4, py + 1.4) : ctx.lineTo(px + 1.4, py + 1.4)))
      ctx.stroke()
    }

    // Fine organic moss stipple clusters (no big round polka-dot ovals!)
    if (variant === 'mossy' || variant === 'carved') {
      const mossCols = ['#62A642', '#4F8F34', '#79BE52', '#8BD060']
      for (let c = 0; c < 42; c++) {
        const cx = rng() * size
        const cy = Math.pow(rng(), 1.35) * size * 0.72
        const dots = 12 + Math.floor(rng() * 14)
        for (let d = 0; d < dots; d++) {
          const a = rng() * Math.PI * 2
          const dist = Math.pow(rng(), 0.6) * (10 + rng() * 16)
          ctx.fillStyle = mossCols[Math.floor(rng() * mossCols.length)]
          ctx.globalAlpha = 0.35 + rng() * 0.38
          ctx.beginPath()
          ctx.arc(cx + Math.cos(a) * dist, cy + Math.sin(a) * dist, 1.4 + rng() * 3.0, 0, Math.PI * 2)
          ctx.fill()
        }
      }
    }

    if (variant === 'soot') {
      const grad = ctx.createLinearGradient(0, size * 0.5, 0, size)
      grad.addColorStop(0, 'rgba(65, 55, 48, 0)')
      grad.addColorStop(1, 'rgba(62, 52, 44, 0.38)')
      ctx.globalAlpha = 1
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, size, size)
    }

    ctx.globalAlpha = 1
    return finalizeTexture(canvas, { repeatX, repeatY, srgb: true })
  })
}

export function getStoneBumpTexture(repeatX = 1, repeatY = 1) {
  const key = `stoneBump:${repeatX}:${repeatY}`
  return cachedTexture(key, () => {
    const { canvas, ctx, size } = makeCanvas(256)
    const rng = seededRng(488)
    ctx.fillStyle = '#808080'
    ctx.fillRect(0, 0, size, size)
    for (let i = 0; i < 380; i++) {
      const v = Math.floor(75 + rng() * 125)
      ctx.fillStyle = `rgb(${v},${v},${v})`
      ctx.globalAlpha = 0.38
      ctx.beginPath()
      ctx.arc(rng() * size, rng() * size, 3 + rng() * 12, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1
    return finalizeTexture(canvas, { repeatX, repeatY, srgb: false })
  })
}

export function getEarthStrataTexture(repeatX = 4, repeatY = 1) {
  const key = `earth:${repeatX}:${repeatY}`
  return cachedTexture(key, () => {
    const { canvas, ctx, size } = makeCanvas(256)
    const rng = seededRng(512)
    const grad = ctx.createLinearGradient(0, 0, 0, size)
    grad.addColorStop(0, '#BC895C')
    grad.addColorStop(0.38, '#A6754B')
    grad.addColorStop(0.72, '#91623B')
    grad.addColorStop(1, '#7B5030')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, size, size)

    for (let i = 0; i < 24; i++) {
      ctx.strokeStyle = i % 2 === 0 ? '#CA996C' : '#7E5332'
      ctx.globalAlpha = 0.25 + rng() * 0.22
      ctx.lineWidth = 3 + rng() * 7
      const y = rng() * size
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.bezierCurveTo(size * 0.35, y + (rng() - 0.5) * 14, size * 0.7, y + (rng() - 0.5) * 14, size, y)
      ctx.stroke()
    }

    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = rng() > 0.3 ? '#BEB8A4' : '#855A38'
      ctx.globalAlpha = 0.42
      ctx.beginPath()
      ctx.ellipse(rng() * size, rng() * size, 2 + rng() * 6, 1.5 + rng() * 4, rng() * Math.PI, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1
    return finalizeTexture(canvas, { repeatX, repeatY, srgb: true })
  })
}

// ---------------------------------------------------------------------------
// 5. Water Caustics, Foam, Seabed Sand, Soil, Fabric & Hay Textures
// ---------------------------------------------------------------------------
export function getWaterCausticsTexture(repeatX = 3, repeatY = 3) {
  const key = `caustics:${repeatX}:${repeatY}`
  return cachedTexture(key, () => {
    const { canvas, ctx, size } = makeCanvas(256)
    const rng = seededRng(601)

    ctx.fillStyle = '#33D5E8'
    ctx.fillRect(0, 0, size, size)

    const pts = []
    for (let i = 0; i < 22; i++) {
      pts.push([rng() * size, rng() * size])
    }

    const img = ctx.getImageData(0, 0, size, size)
    const d = img.data
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        let d1 = 1e9
        let d2 = 1e9
        for (let i = 0; i < pts.length; i++) {
          let dx = Math.abs(x - pts[i][0])
          let dy = Math.abs(y - pts[i][1])
          if (dx > size * 0.5) dx = size - dx
          if (dy > size * 0.5) dy = size - dy
          const dist = Math.sqrt(dx * dx + dy * dy)
          if (dist < d1) {
            d2 = d1
            d1 = dist
          } else if (dist < d2) {
            d2 = dist
          }
        }
        const edge = Math.max(0, 1 - (d2 - d1) / 14)
        const ridge = Math.pow(edge, 2.2)
        const idx = (y * size + x) * 4
        d[idx + 0] = Math.min(255, Math.floor(51 + ridge * 195))
        d[idx + 1] = Math.min(255, Math.floor(213 + ridge * 42))
        d[idx + 2] = Math.min(255, Math.floor(232 + ridge * 23))
        d[idx + 3] = 255
      }
    }
    ctx.putImageData(img, 0, 0)
    return finalizeTexture(canvas, { repeatX, repeatY, srgb: true })
  })
}

export function getWaterFoamTexture(repeatX = 2, repeatY = 2) {
  const key = `foam:${repeatX}:${repeatY}`
  return cachedTexture(key, () => {
    const { canvas, ctx, size } = makeCanvas(256)
    const rng = seededRng(622)
    ctx.clearRect(0, 0, size, size)
    for (let i = 0; i < 160; i++) {
      const x = rng() * size
      const y = rng() * size
      const r = 4 + rng() * 14
      ctx.strokeStyle = 'rgba(238, 254, 255, 0.78)'
      ctx.lineWidth = 1.6 + rng() * 1.8
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.stroke()
    }
    return finalizeTexture(canvas, { repeatX, repeatY, srgb: true })
  })
}

export function getSandSeabedTexture(repeatX = 3, repeatY = 3) {
  const key = `sand:${repeatX}:${repeatY}`
  return cachedTexture(key, () => {
    const { canvas, ctx, size } = makeCanvas(256)
    const rng = seededRng(707)
    ctx.fillStyle = '#D9C394'
    ctx.fillRect(0, 0, size, size)
    for (let y = 0; y < size; y += 16) {
      ctx.strokeStyle = '#C4AC7B'
      ctx.globalAlpha = 0.42
      ctx.lineWidth = 4
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.bezierCurveTo(size * 0.3, y + 6, size * 0.7, y - 6, size, y)
      ctx.stroke()
    }
    for (let i = 0; i < 200; i++) {
      ctx.fillStyle = rng() > 0.5 ? '#EAD7AE' : '#B2996B'
      ctx.globalAlpha = 0.5
      ctx.fillRect(rng() * size, rng() * size, 2, 2)
    }
    ctx.globalAlpha = 1
    return finalizeTexture(canvas, { repeatX, repeatY, srgb: true })
  })
}

export function getTilledSoilTexture(repeatX = 2, repeatY = 2) {
  const key = `soil:${repeatX}:${repeatY}`
  return cachedTexture(key, () => {
    const { canvas, ctx, size } = makeCanvas(256)
    const rng = seededRng(808)
    ctx.fillStyle = '#865D3E'
    ctx.fillRect(0, 0, size, size)
    for (let y = 0; y < size; y += 22) {
      ctx.fillStyle = '#6E4A2F'
      ctx.fillRect(0, y, size, 6)
      ctx.fillStyle = '#996D4B'
      ctx.fillRect(0, y + 8, size, 8)
    }
    for (let i = 0; i < 300; i++) {
      ctx.fillStyle = rng() > 0.5 ? '#5E3E26' : '#A67A56'
      ctx.globalAlpha = 0.36
      ctx.fillRect(rng() * size, rng() * size, 2.5, 2.5)
    }
    ctx.globalAlpha = 1
    return finalizeTexture(canvas, { repeatX, repeatY, srgb: true })
  })
}

export function getStrawHayTexture(repeatX = 2, repeatY = 2) {
  const key = `hay:${repeatX}:${repeatY}`
  return cachedTexture(key, () => {
    const { canvas, ctx, size } = makeCanvas(256)
    const rng = seededRng(909)
    ctx.fillStyle = '#E4BA5E'
    ctx.fillRect(0, 0, size, size)
    const cols = ['#F2CF78', '#CFA248', '#F6DA8E', '#BC8F38']
    for (let i = 0; i < 380; i++) {
      ctx.strokeStyle = cols[Math.floor(rng() * cols.length)]
      ctx.lineWidth = 1.4 + rng() * 1.4
      ctx.globalAlpha = 0.72
      const x = rng() * size
      const y = rng() * size
      const ang = (rng() - 0.5) * 0.7
      const len = 10 + rng() * 20
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len)
      ctx.stroke()
    }
    ctx.globalAlpha = 1
    return finalizeTexture(canvas, { repeatX, repeatY, srgb: true })
  })
}

export function getCanvasFabricTexture(baseHex = '#5A9BCE', stitchHex = '#DCEDFB') {
  const key = `fabric:${baseHex}:${stitchHex}`
  return cachedTexture(key, () => {
    const { canvas, ctx, size } = makeCanvas(256)
    const rng = seededRng(955)
    ctx.fillStyle = baseHex
    ctx.fillRect(0, 0, size, size)

    ctx.strokeStyle = 'rgba(255,255,255,0.1)'
    ctx.lineWidth = 1
    for (let i = 0; i < size; i += 6) {
      ctx.beginPath()
      ctx.moveTo(i, 0)
      ctx.lineTo(i, size)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(0, i)
      ctx.lineTo(size, i)
      ctx.stroke()
    }

    ctx.fillStyle = 'rgba(255,255,255,0.11)'
    ctx.fillRect(36, 48, 86, 68)
    ctx.fillStyle = 'rgba(0,0,0,0.06)'
    ctx.fillRect(138, 128, 78, 72)

    ctx.strokeStyle = stitchHex
    ctx.globalAlpha = 0.68
    ctx.lineWidth = 2
    ctx.setLineDash([6, 5])
    ctx.strokeRect(36, 48, 86, 68)
    ctx.strokeRect(138, 128, 78, 72)
    ctx.setLineDash([])

    for (let i = 0; i < 80; i++) {
      ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(18,32,48,0.06)'
      ctx.fillRect(rng() * size, rng() * size, 3, 3)
    }
    ctx.globalAlpha = 1
    return finalizeTexture(canvas, { repeatX: 1, repeatY: 1, srgb: true })
  })
}

// ---------------------------------------------------------------------------
// 6. Warm Matte Stylized PBR Material Builder (metalness: 0, roughness: 0.75-0.92)
// ---------------------------------------------------------------------------
export function createPainterlyToonMaterial({
  color = '#ffffff',
  map = null,
  bumpMap = null,
  bumpScale = 0.035,
  roughness = 0.84,
  metalness = 0,
  emissive = '#000000',
  emissiveIntensity = 0,
  transparent = false,
  opacity = 1,
  side = THREE.FrontSide,
  vertexColors = false,
  flatShading = false,
} = {}) {
  // Never multiply a colored diffuse CanvasTexture by a dark tint
  const resolvedColor = map && color === undefined ? '#ffffff' : color
  return new THREE.MeshStandardMaterial({
    color: resolvedColor,
    map,
    bumpMap,
    bumpScale,
    roughness,
    metalness,
    emissive,
    emissiveIntensity,
    transparent,
    opacity,
    side,
    vertexColors,
    flatShading,
  })
}

export function getOutlineMaterial(color = '#3A2C21') {
  const key = `outline:${color}`
  if (_materialCache.has(key)) return _materialCache.get(key)
  const mat = new THREE.MeshBasicMaterial({
    color,
    side: THREE.BackSide,
  })
  _materialCache.set(key, mat)
  return mat
}
