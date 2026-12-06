import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import {
  getWoodPlankTexture,
  getWoodBumpTexture,
  getMossyStoneTexture,
  getStoneBumpTexture,
  getFoliageLeafTexture,
  getStrawHayTexture,
  getCanvasFabricTexture,
} from '../utils/stylizedMaterials';

// ---------------------------------------------------------------------------
// Cached Procedural Textures & Sculpted Geometries (created once lazily)
// ---------------------------------------------------------------------------
const _localTexCache = new Map();
const _localGeoCache = new Map();

function seededRng(seed = 1) {
  let a = (Math.floor(seed * 9973) + 0x9e3779b9) >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Radial warm packed-earth clearing pad texture (~4.4m diameter) with subtle
 * central ash halo, sandy grit, and an organic alpha-feathered grass transition.
 */
function getCampfireClearingTexture() {
  if (_localTexCache.has('clearingPad')) return _localTexCache.get('clearingPad');
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;
  const rng = seededRng(642);

  // Base warm sunlit packed earth fill (fully opaque canvas before alpha mask)
  const baseGrad = ctx.createRadialGradient(cx, cy, size * 0.04, cx, cy, size * 0.48);
  baseGrad.addColorStop(0.0, '#9E7B58');
  baseGrad.addColorStop(0.16, '#BD8F5C');
  baseGrad.addColorStop(0.36, '#D0A26B');
  baseGrad.addColorStop(0.62, '#C89962');
  baseGrad.addColorStop(0.76, '#B48D52');
  baseGrad.addColorStop(0.86, '#7DB64B');
  baseGrad.addColorStop(1.0, '#6AA63E');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  // Soft painterly packed-earth blotches across the interior clearing
  const earthTones = ['#DCAD76', '#C29159', '#B3824C', '#E2BA84', '#A87A4B'];
  for (let i = 0; i < 480; i++) {
    const ang = rng() * Math.PI * 2;
    const dist = Math.sqrt(rng()) * size * 0.37;
    const x = cx + Math.cos(ang) * dist;
    const y = cy + Math.sin(ang) * dist;
    ctx.fillStyle = earthTones[Math.floor(rng() * earthTones.length)];
    ctx.globalAlpha = 0.22 + rng() * 0.26;
    ctx.beginPath();
    ctx.ellipse(x, y, 6 + rng() * 20, 4 + rng() * 14, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle warm ash & charcoal ring immediately around the fire pit
  const ashGrad = ctx.createRadialGradient(cx, cy, size * 0.05, cx, cy, size * 0.19);
  ashGrad.addColorStop(0.0, 'rgba(62, 48, 38, 0.55)');
  ashGrad.addColorStop(0.55, 'rgba(98, 76, 58, 0.32)');
  ashGrad.addColorStop(1.0, 'rgba(140, 106, 74, 0)');
  ctx.globalAlpha = 1;
  ctx.fillStyle = ashGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.2, 0, Math.PI * 2);
  ctx.fill();

  // Feathered olive-green grass & moss dabs along the perimeter ring (r = 0.33..0.48)
  const grassTones = ['#82C14E', '#6EA83F', '#90CC5A', '#5E9836', '#9A8C4E'];
  for (let i = 0; i < 520; i++) {
    const ang = rng() * Math.PI * 2;
    const edgeWobble = Math.sin(ang * 5 + 0.6) * 0.02 + Math.cos(ang * 9 - 1.1) * 0.012;
    const dist = size * (0.33 + edgeWobble + rng() * 0.14);
    const x = cx + Math.cos(ang) * dist;
    const y = cy + Math.sin(ang) * dist;
    ctx.fillStyle = grassTones[Math.floor(rng() * grassTones.length)];
    ctx.globalAlpha = 0.35 + rng() * 0.45;
    ctx.beginPath();
    ctx.ellipse(x, y, 5 + rng() * 14, 3 + rng() * 8, ang + Math.PI / 2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine sandy grit, tiny pebbles & dried pine needles
  for (let i = 0; i < 650; i++) {
    const ang = rng() * Math.PI * 2;
    const dist = Math.sqrt(rng()) * size * 0.41;
    const x = cx + Math.cos(ang) * dist;
    const y = cy + Math.sin(ang) * dist;
    ctx.fillStyle = rng() > 0.4 ? '#E8CA9C' : '#8A623C';
    ctx.globalAlpha = 0.28 + rng() * 0.3;
    ctx.fillRect(x, y, 1.8 + rng() * 1.8, 1.8 + rng() * 1.8);
  }
  ctx.globalAlpha = 1;

  // Apply smooth organic radial alpha feathering so outer edge blends invisibly into meadow grass
  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const dx = (px - cx) / (size * 0.5);
      const dy = (py - cy) / (size * 0.5);
      const r = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      const wobble =
        Math.sin(ang * 5 + 0.6) * 0.045 +
        Math.cos(ang * 8 - 1.2) * 0.028 +
        Math.sin(ang * 13 + 2.1) * 0.014;
      const rNorm = r + wobble;
      // Fully opaque up to 0.72, smoothly feathered to 0 at 0.97
      let alpha = 1;
      if (rNorm > 0.72) {
        const t = Math.min(1, Math.max(0, (rNorm - 0.72) / 0.25));
        alpha = 1 - t * t * (3 - 2 * t);
      }
      const idx = (py * size + px) * 4;
      d[idx + 3] = Math.round(d[idx + 3] * alpha);
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  _localTexCache.set('clearingPad', tex);
  return tex;
}

function getCampfireClearingBumpTexture() {
  if (_localTexCache.has('clearingBump')) return _localTexCache.get('clearingBump');
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rng = seededRng(643);

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 600; i++) {
    const v = Math.floor(88 + rng() * 100);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.arc(rng() * size, rng() * size, 1.5 + rng() * 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  _localTexCache.set('clearingBump', tex);
  return tex;
}

function getWoodEndGrainTexture() {
  if (_localTexCache.has('endGrain')) return _localTexCache.get('endGrain');
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;
  const rng = seededRng(771);

  // Outer warm bark collar + pale honey sapwood fill
  ctx.fillStyle = '#6B4427';
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = '#E6C694';
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.455, 0, Math.PI * 2);
  ctx.fill();

  // Warm honey heartwood core gradient
  const heartGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, size * 0.44);
  heartGrad.addColorStop(0, '#C0884E');
  heartGrad.addColorStop(0.42, '#D4A56D');
  heartGrad.addColorStop(0.84, '#EAD09F');
  heartGrad.addColorStop(1, '#D6AD78');
  ctx.fillStyle = heartGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.445, 0, Math.PI * 2);
  ctx.fill();

  // Crisp concentric organic growth rings
  for (let r = 11; r < size * 0.43; r += 10.5 + rng() * 4.5) {
    ctx.strokeStyle = r < size * 0.21 ? '#8E5A2E' : '#A6713E';
    ctx.lineWidth = 1.8 + rng() * 1.3;
    ctx.globalAlpha = 0.58 + rng() * 0.25;
    ctx.beginPath();
    const steps = 44;
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const wobble = Math.sin(a * 3 + r * 0.1) * 2.1 + Math.cos(a * 5 - r * 0.05) * 1.2;
      const px = cx + Math.cos(a) * (r + wobble);
      const py = cy + Math.sin(a) * (r + wobble);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
  }

  // Subtle radial seasoning checks
  ctx.globalAlpha = 0.52;
  ctx.strokeStyle = '#613C20';
  for (let c = 0; c < 4; c++) {
    const a = rng() * Math.PI * 2;
    const r0 = 7 + rng() * 14;
    const r1 = r0 + 26 + rng() * 46;
    ctx.lineWidth = 1.6 + rng() * 1.1;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a + 0.05) * r1, cy + Math.sin(a + 0.05) * r1);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  _localTexCache.set('endGrain', tex);
  return tex;
}

function getCrackedEmberTexture() {
  if (_localTexCache.has('emberBed')) return _localTexCache.get('emberBed');
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rng = seededRng(541);

  // Fiery glowing core base
  const rad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size * 0.5);
  rad.addColorStop(0, '#FFD452');
  rad.addColorStop(0.42, '#FF721C');
  rad.addColorStop(0.76, '#B8340E');
  rad.addColorStop(1, '#3A2B24');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, size, size);

  // Charred charcoal plates leaving glowing cracks between them
  for (let i = 0; i < 95; i++) {
    const x = size * 0.1 + rng() * size * 0.8;
    const y = size * 0.1 + rng() * size * 0.8;
    const rx = 8 + rng() * 19;
    const ry = 6 + rng() * 15;
    ctx.fillStyle = rng() > 0.35 ? '#2B211E' : '#3E302A';
    ctx.globalAlpha = 0.84;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // Hot glowing crack lines across charcoal plates
  ctx.globalAlpha = 0.94;
  for (let i = 0; i < 26; i++) {
    let x = size * 0.18 + rng() * size * 0.64;
    let y = size * 0.18 + rng() * size * 0.64;
    ctx.strokeStyle = i % 3 === 0 ? '#FFE878' : '#FF751F';
    ctx.lineWidth = 1.8 + rng() * 2.1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 4; s++) {
      x += (rng() - 0.5) * 30;
      y += (rng() - 0.5) * 30;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  _localTexCache.set('emberBed', tex);
  return tex;
}

function getEnamelSpeckleTexture(baseHex = '#7F97A6') {
  const key = `enamel:${baseHex}`;
  if (_localTexCache.has(key)) return _localTexCache.get(key);
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rng = seededRng(883);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 160; i++) {
    ctx.fillStyle = rng() > 0.35 ? '#EFF4F7' : '#4E626E';
    ctx.globalAlpha = 0.35 + rng() * 0.45;
    const r = 0.8 + rng() * 1.7;
    ctx.beginPath();
    ctx.arc(rng() * size, rng() * size, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  _localTexCache.set(key, tex);
  return tex;
}

function getRiverStoneGeometry(variant = 0) {
  const key = `riverStone:${variant}`;
  if (_localGeoCache.has(key)) return _localGeoCache.get(key);

  const geo = new THREE.DodecahedronGeometry(1, 1);
  const pos = geo.attributes.position;
  const seedBase = (variant + 1) * 17.37;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const h1 = Math.sin(x * 5.2 + y * 3.7 + seedBase) * Math.cos(z * 4.9 - seedBase);
    const h2 = Math.cos(y * 7.1 - z * 5.3 + seedBase * 1.4);
    const disp = 1.0 + h1 * 0.13 + h2 * 0.07;

    x *= disp;
    y *= disp;
    z *= disp;

    // Gently flatten bottom & top slightly for chunky river stone look
    if (y < -0.35) {
      y = -0.35 + (y + 0.35) * 0.38;
    }
    if (y > 0.58) {
      y = 0.58 + (y - 0.58) * 0.55;
    }
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  _localGeoCache.set(key, geo);
  return geo;
}

/**
 * Sculpted horizontal sitting log with organic bark ridges, gentle bottom flattening,
 * and a smoothly carved top seating saddle (no boxy slabs).
 */
function getNotchedLogGeometry(radius = 0.21, length = 1.55) {
  const key = `notchedLog:${radius}:${length}`;
  if (_localGeoCache.has(key)) return _localGeoCache.get(key);

  const geo = new THREE.CylinderGeometry(radius * 0.98, radius, length, 24, 24, true);
  geo.rotateZ(Math.PI / 2); // Align log along X axis

  const pos = geo.attributes.position;
  const halfLen = length * 0.5;
  const notchHalf = length * 0.33;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const ang = Math.atan2(z, y);
    // Organic longitudinal bark ridges & natural swell
    const barkWave =
      Math.sin(ang * 7 + x * 1.4) * 0.0075 +
      Math.cos(ang * 12 - x * 2.1) * 0.004;
    const swell = 1.0 + Math.sin((x / halfLen) * Math.PI * 0.8) * 0.022;

    y = y * swell + Math.cos(ang) * barkWave;
    z = z * swell + Math.sin(ang) * barkWave;

    // Smooth carved top seating notch across middle 66% of log
    const absX = Math.abs(x);
    if (absX < notchHalf && y > radius * 0.55) {
      const u = absX / notchHalf;
      const xBlend = 1 - u * u * (3 - 2 * u); // 1 at center, 0 at notch ends
      const targetTop = radius * 0.8;
      if (y > targetTop) {
        const excess = y - targetTop;
        y -= excess * 0.72 * xBlend;
      }
    }

    // Subtle ground-contact flattening on bottom
    if (y < -radius * 0.9) {
      y = -radius * 0.9 + (y + radius * 0.9) * 0.35;
    }

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  _localGeoCache.set(key, geo);
  return geo;
}

/**
 * Sculpted tree stump with smooth organic flared root buttresses at y = 0.
 */
function getSculptedStumpGeometry() {
  if (_localGeoCache.has('sculptedStump')) return _localGeoCache.get('sculptedStump');

  const height = 0.54;
  const geo = new THREE.CylinderGeometry(0.255, 0.33, height, 28, 12, true);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const tBottom = Math.max(0, 1 - (y + height * 0.5) / (height * 0.62));
    const ang = Math.atan2(z, x);

    // 5 smooth flared root lobes descending to y = 0
    const rootWave = Math.pow(0.5 + 0.5 * Math.cos(ang * 5 + 0.4), 2.2);
    const barkGroove = Math.sin(ang * 11 + y * 2.5) * 0.008;
    const flare = 1.0 + tBottom * tBottom * (0.24 * rootWave + 0.05) + barkGroove;

    x *= flare;
    z *= flare;
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  _localGeoCache.set('sculptedStump', geo);
  return geo;
}

function getFlameTongueGeometry() {
  if (_localGeoCache.has('flameTongue')) return _localGeoCache.get('flameTongue');
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.76, 0.12),
    new THREE.Vector2(0.96, 0.36),
    new THREE.Vector2(0.84, 0.74),
    new THREE.Vector2(0.54, 1.18),
    new THREE.Vector2(0.27, 1.56),
    new THREE.Vector2(0.08, 1.82),
    new THREE.Vector2(0.0, 1.96),
  ];
  const geo = new THREE.LatheGeometry(pts, 12);
  _localGeoCache.set('flameTongue', geo);
  return geo;
}

function getAxeHeadGeometry() {
  if (_localGeoCache.has('axeHead')) return _localGeoCache.get('axeHead');
  const shape = new THREE.Shape();
  shape.moveTo(-0.092, 0.058);
  shape.lineTo(-0.02, 0.065);
  shape.quadraticCurveTo(0.055, 0.082, 0.11, 0.11);
  shape.quadraticCurveTo(0.142, 0.02, 0.114, -0.09);
  shape.quadraticCurveTo(0.036, -0.052, -0.025, -0.045);
  shape.lineTo(-0.092, -0.04);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.038,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.006,
    bevelThickness: 0.006,
  });
  geo.center();
  _localGeoCache.set('axeHead', geo);
  return geo;
}

// ---------------------------------------------------------------------------
// Precomputed Campfire Layout Constants
// ---------------------------------------------------------------------------
// 14 chunky irregular faceted river stones around r ≈ 0.67m
const STONE_RING = [
  { angle: 0.0, r: 0.67, sx: 0.21, sy: 0.15, sz: 0.17, rotY: 0.3, moss: true, variant: 0 },
  { angle: 0.45, r: 0.69, sx: 0.18, sy: 0.13, sz: 0.16, rotY: 1.1, moss: false, variant: 1 },
  { angle: 0.9, r: 0.66, sx: 0.22, sy: 0.16, sz: 0.18, rotY: 2.0, moss: true, variant: 2 },
  { angle: 1.35, r: 0.68, sx: 0.19, sy: 0.14, sz: 0.16, rotY: 0.7, moss: false, variant: 0 },
  { angle: 1.8, r: 0.67, sx: 0.23, sy: 0.16, sz: 0.17, rotY: 1.5, moss: true, variant: 1 },
  { angle: 2.25, r: 0.7, sx: 0.18, sy: 0.13, sz: 0.15, rotY: 2.6, moss: false, variant: 2 },
  { angle: 2.7, r: 0.65, sx: 0.21, sy: 0.15, sz: 0.18, rotY: 0.2, moss: true, variant: 0 },
  { angle: 3.15, r: 0.68, sx: 0.2, sy: 0.15, sz: 0.16, rotY: 1.9, moss: false, variant: 1 },
  { angle: 3.6, r: 0.67, sx: 0.19, sy: 0.14, sz: 0.17, rotY: 2.8, moss: true, variant: 2 },
  { angle: 4.05, r: 0.69, sx: 0.22, sy: 0.16, sz: 0.18, rotY: 0.9, moss: false, variant: 0 },
  { angle: 4.5, r: 0.66, sx: 0.18, sy: 0.13, sz: 0.15, rotY: 1.4, moss: true, variant: 1 },
  { angle: 4.95, r: 0.68, sx: 0.21, sy: 0.15, sz: 0.17, rotY: 2.3, moss: false, variant: 2 },
  { angle: 5.4, r: 0.67, sx: 0.19, sy: 0.14, sz: 0.16, rotY: 0.5, moss: true, variant: 0 },
  { angle: 5.85, r: 0.69, sx: 0.2, sy: 0.14, sz: 0.16, rotY: 1.8, moss: false, variant: 1 },
];

// Crossed charred campfire logs
const FIRE_LOGS = [
  { pos: [0.06, 0.115, 0.04], rot: [0.35, 0.25, 1.05], len: 0.68, r: 0.065 },
  { pos: [-0.07, 0.125, -0.04], rot: [-0.32, 1.4, 1.08], len: 0.72, r: 0.062 },
  { pos: [0.02, 0.135, -0.08], rot: [0.38, -0.95, 1.12], len: 0.66, r: 0.058 },
  { pos: [-0.05, 0.105, 0.08], rot: [-0.28, 2.35, 1.18], len: 0.64, r: 0.055 },
  { pos: [0.0, 0.165, 0.0], rot: [0.18, 0.75, 0.95], len: 0.58, r: 0.052 },
];

// Multi-layered additive & emissive flame tongues (warm orange outer + golden-cream inner core)
const FLAME_TONGUES = [
  { pos: [0, 0.08, 0], baseScale: [0.25, 0.46, 0.25], color: '#FF5818', speed: 7.2, phase: 0.0, leanX: 0.06, leanZ: -0.04, opacity: 0.8 },
  { pos: [0.09, 0.07, 0.05], baseScale: [0.18, 0.37, 0.18], color: '#FF7424', speed: 8.6, phase: 1.3, leanX: -0.08, leanZ: 0.05, opacity: 0.76 },
  { pos: [-0.09, 0.07, 0.04], baseScale: [0.17, 0.35, 0.17], color: '#FF6826', speed: 9.1, phase: 2.4, leanX: 0.07, leanZ: 0.07, opacity: 0.76 },
  { pos: [0.03, 0.08, -0.08], baseScale: [0.18, 0.39, 0.18], color: '#FF9630', speed: 7.9, phase: 3.7, leanX: -0.05, leanZ: -0.08, opacity: 0.8 },
  { pos: [0.0, 0.09, 0.01], baseScale: [0.15, 0.34, 0.15], color: '#FFB43B', speed: 10.2, phase: 0.8, leanX: 0.04, leanZ: 0.04, opacity: 0.88 },
  { pos: [-0.03, 0.09, -0.02], baseScale: [0.115, 0.27, 0.115], color: '#FFD862', speed: 11.4, phase: 4.1, leanX: -0.04, leanZ: 0.03, opacity: 0.92 },
  { pos: [0.02, 0.085, 0.02], baseScale: [0.09, 0.22, 0.09], color: '#FFF5B8', speed: 12.1, phase: 5.2, leanX: 0.03, leanZ: -0.03, opacity: 0.96 },
];

// Rising ember sparks (zero allocation in useFrame)
const EMBER_SPARKS = Array.from({ length: 18 }, (_, i) => ({
  angle: (i / 18) * Math.PI * 2 + (i % 3) * 0.4,
  radius: 0.05 + (i % 5) * 0.042,
  speed: 0.42 + (i % 5) * 0.1,
  phase: i * 0.67,
  swirl: (i % 2 === 0 ? 1 : -1) * (1.2 + (i % 3) * 0.45),
  scale: 0.015 + (i % 3) * 0.006,
}));

// Glowing ember coals in fire bed
const EMBER_COALS = [
  [0.0, 0.048, 0.0, 0.14],
  [0.14, 0.042, 0.08, 0.09],
  [-0.13, 0.042, 0.09, 0.1],
  [0.09, 0.042, -0.14, 0.09],
  [-0.12, 0.042, -0.11, 0.085],
  [0.02, 0.052, 0.16, 0.075],
  [-0.03, 0.052, -0.17, 0.075],
  [0.18, 0.038, -0.03, 0.065],
];

// Stew bubbles & rising steam puffs
const STEW_BUBBLES = [
  { x: -0.055, z: 0.035, speed: 2.3, phase: 0.1, maxR: 0.019 },
  { x: 0.048, z: 0.045, speed: 2.8, phase: 1.4, maxR: 0.017 },
  { x: 0.015, z: -0.062, speed: 2.1, phase: 2.6, maxR: 0.021 },
  { x: -0.062, z: -0.04, speed: 3.1, phase: 3.7, maxR: 0.015 },
  { x: 0.072, z: -0.012, speed: 2.5, phase: 4.8, maxR: 0.016 },
  { x: -0.008, z: 0.015, speed: 2.9, phase: 5.5, maxR: 0.022 },
];

const POT_STEAM_PUFFS = [
  { x: -0.03, z: 0.02, speed: 0.55, phase: 0.0 },
  { x: 0.04, z: -0.02, speed: 0.62, phase: 0.25 },
  { x: 0.0, z: 0.03, speed: 0.5, phase: 0.5 },
  { x: -0.02, z: -0.03, speed: 0.58, phase: 0.75 },
];

// Scattered pebbles & small twigs framing the warm dirt clearing
const GROUND_PEBBLES = [
  [-1.08, 0.56, 0.08, 0.048, 0.07],
  [-0.95, 0.42, 0.06, 0.038, 0.05],
  [0.45, 1.38, 0.11, 0.055, 0.09],
  [0.62, 1.48, 0.07, 0.04, 0.06],
  [-0.45, 1.42, 0.09, 0.045, 0.08],
  [-1.55, 0.85, 0.08, 0.045, 0.07],
  [1.45, -0.45, 0.09, 0.05, 0.08],
  [1.65, 0.65, 0.07, 0.04, 0.06],
  [-0.65, -1.55, 0.08, 0.045, 0.07],
  [0.55, -1.45, 0.07, 0.04, 0.06],
  [-1.82, -0.35, 0.075, 0.042, 0.065],
  [0.12, 1.88, 0.12, 0.052, 0.095],
  [-0.18, 1.94, 0.07, 0.038, 0.06],
];

const GROUND_TWIGS = [
  [-1.78, 0.74, 0.52, 0.28, 0.012],
  [-1.94, 0.14, -0.35, 0.24, 0.011],
  [-0.82, 1.56, 1.15, 0.26, 0.011],
  [0.78, 1.62, -0.78, 0.22, 0.01],
  [1.68, -0.82, 0.44, 0.26, 0.011],
  [-0.88, -1.52, -0.58, 0.24, 0.011],
];

// Soft grass tufts & tiny clover buds around the feathered perimeter
const GRASS_TUFTS = [
  [-1.85, 1.35, 0.2],
  [-2.05, -0.55, 1.1],
  [-0.85, 2.02, 0.6],
  [0.82, 1.96, 2.1],
  [2.04, 0.92, 0.9],
  [1.92, -1.15, 1.8],
  [0.65, -2.08, 2.5],
  [-1.05, -1.98, 0.4],
];

/**
 * Cozy campfire sitting log (~0.42m tall) with sculpted bark ridges, smooth carved top saddle,
 * and crisp concentric growth-ring end caps.
 */
function SittingLog({ position, rotation, length = 1.55 }) {
  const radius = 0.21;

  const { logGeo, barkMap, barkBump, endGrainMap } = useMemo(
    () => ({
      logGeo: getNotchedLogGeometry(radius, length),
      barkMap: getWoodPlankTexture('bark', 2, 2),
      barkBump: getWoodBumpTexture('bark', 2, 2),
      endGrainMap: getWoodEndGrainTexture(),
    }),
    [length]
  );

  return (
    <group position={position} rotation={rotation}>
      <mesh geometry={logGeo} position={[0, radius, 0]} castShadow receiveShadow>
        <meshStandardMaterial
          color="#FFFFFF"
          map={barkMap}
          bumpMap={barkBump}
          bumpScale={0.032}
          roughness={0.82}
          metalness={0}
        />
      </mesh>

      {/* Left & right cut wood end caps with concentric growth-ring texture */}
      {[-1, 1].map((side) => (
        <mesh
          key={side}
          position={[(side * length) / 2 + side * 0.001, radius, 0]}
          rotation={[0, (side * Math.PI) / 2, 0]}
          castShadow
          receiveShadow
        >
          <circleGeometry args={[radius * 0.98, 20]} />
          <meshStandardMaterial
            color="#FFFFFF"
            map={endGrainMap}
            roughness={0.82}
            metalness={0}
          />
        </mesh>
      ))}
    </group>
  );
}

/**
 * Split firewood stack grounded cleanly at y >= 0 with bark outer shells,
 * flat split honey-wood faces, and concentric end-grain caps.
 */
function FirewoodPile({ position, rotation }) {
  const { barkMap, barkBump, plankMap, endGrainMap } = useMemo(
    () => ({
      barkMap: getWoodPlankTexture('bark', 1, 1),
      barkBump: getWoodBumpTexture('bark', 1, 1),
      plankMap: getWoodPlankTexture('plank', 1, 1),
      endGrainMap: getWoodEndGrainTexture(),
    }),
    []
  );

  // For split billets: half-cylinder curved shell is in +X; roll = +Math.PI/2 puts flat face on y = 0, arch upward.
  const logs = useMemo(
    () => [
      // Tier 1 (grounded cleanly at y >= 0)
      { pos: [-0.21, 0.068, 0.0], r: 0.068, len: 0.64, rotY: 0.04, split: false, roll: 0 },
      { pos: [-0.07, 0.004, 0.02], r: 0.074, len: 0.68, rotY: -0.02, split: true, roll: Math.PI / 2 },
      { pos: [0.07, 0.068, -0.01], r: 0.068, len: 0.65, rotY: 0.03, split: false, roll: 0 },
      { pos: [0.21, 0.004, 0.01], r: 0.072, len: 0.62, rotY: -0.04, split: true, roll: Math.PI / 2 },
      // Tier 2
      { pos: [-0.14, 0.125, 0.01], r: 0.068, len: 0.63, rotY: -0.03, split: true, roll: 0.72 },
      { pos: [0.0, 0.142, -0.02], r: 0.067, len: 0.67, rotY: 0.02, split: false, roll: 0 },
      { pos: [0.14, 0.125, 0.01], r: 0.068, len: 0.61, rotY: -0.02, split: true, roll: Math.PI - 0.72 },
      // Tier 3
      { pos: [-0.07, 0.255, 0.0], r: 0.063, len: 0.64, rotY: 0.03, split: false, roll: 0 },
      { pos: [0.07, 0.205, -0.01], r: 0.068, len: 0.62, rotY: -0.03, split: true, roll: Math.PI / 2 },
      // Tier 4
      { pos: [0.0, 0.305, 0.01], r: 0.066, len: 0.63, rotY: 0.01, split: true, roll: Math.PI / 2 },
    ],
    []
  );

  return (
    <group position={position} rotation={rotation}>
      {logs.map((l, idx) =>
        l.split ? (
          <group key={idx} position={l.pos} rotation={[0, l.rotY, l.roll]}>
            <mesh rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[l.r, l.r * 1.03, l.len, 10, 1, false, 0, Math.PI]} />
              <meshStandardMaterial
                color={idx % 2 === 0 ? '#FFFFFF' : '#F8EFE4'}
                map={barkMap}
                bumpMap={barkBump}
                bumpScale={0.024}
                roughness={0.82}
                metalness={0}
              />
            </mesh>
            {/* Pale split wood flat face */}
            <mesh position={[0, 0, 0]} castShadow receiveShadow>
              <boxGeometry args={[0.008, l.r * 1.98, l.len * 0.995]} />
              <meshStandardMaterial color="#FFFFFF" map={plankMap} roughness={0.82} metalness={0} />
            </mesh>
            {/* Front & back semicircle end-grain caps */}
            <mesh position={[0, 0, l.len / 2 + 0.0015]}>
              <circleGeometry args={[l.r * 0.98, 12, -Math.PI / 2, Math.PI]} />
              <meshStandardMaterial color="#FFFFFF" map={endGrainMap} roughness={0.82} metalness={0} />
            </mesh>
            <mesh position={[0, 0, -l.len / 2 - 0.0015]} rotation={[Math.PI, 0, 0]}>
              <circleGeometry args={[l.r * 0.98, 12, -Math.PI / 2, Math.PI]} />
              <meshStandardMaterial color="#FFFFFF" map={endGrainMap} roughness={0.82} metalness={0} />
            </mesh>
          </group>
        ) : (
          <group key={idx} position={l.pos} rotation={[0, l.rotY, 0]}>
            <mesh rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[l.r, l.r * 1.03, l.len, 10]} />
              <meshStandardMaterial
                color={idx % 2 === 0 ? '#FFFFFF' : '#F8EFE4'}
                map={barkMap}
                bumpMap={barkBump}
                bumpScale={0.024}
                roughness={0.82}
                metalness={0}
              />
            </mesh>
            {[-1, 1].map((s) => (
              <mesh
                key={s}
                position={[0, 0, (s * l.len) / 2 + s * 0.0015]}
                rotation={[0, s === 1 ? 0 : Math.PI, 0]}
              >
                <circleGeometry args={[l.r * 0.95, 12]} />
                <meshStandardMaterial color="#FFFFFF" map={endGrainMap} roughness={0.82} metalness={0} />
              </mesh>
            ))}
          </group>
        )
      )}
    </group>
  );
}

/**
 * Wide tree chopping stump with sculpted flared roots, crisp growth-ring top, and forged axe embedded on top.
 */
function ChoppingStumpAndAxe({ position, rotation }) {
  const { stumpGeo, barkMap, barkBump, plankMap, endGrainMap, axeHeadGeo } = useMemo(
    () => ({
      stumpGeo: getSculptedStumpGeometry(),
      barkMap: getWoodPlankTexture('bark', 2, 2),
      barkBump: getWoodBumpTexture('bark', 2, 2),
      plankMap: getWoodPlankTexture('plank', 1, 1),
      endGrainMap: getWoodEndGrainTexture(),
      axeHeadGeo: getAxeHeadGeometry(),
    }),
    []
  );

  return (
    <group position={position} rotation={rotation}>
      {/* Sculpted flared-root stump trunk (height 0.54m, bottom at y = 0) */}
      <mesh geometry={stumpGeo} position={[0, 0.27, 0]} castShadow receiveShadow>
        <meshStandardMaterial
          color="#FFFFFF"
          map={barkMap}
          bumpMap={barkBump}
          bumpScale={0.032}
          roughness={0.84}
          metalness={0}
        />
      </mesh>

      {/* Pale cut top with concentric growth-ring texture */}
      <mesh position={[0, 0.541, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[0.258, 22]} />
        <meshStandardMaterial color="#FFFFFF" map={endGrainMap} roughness={0.82} metalness={0} />
      </mesh>

      {/* Axe kerf notch */}
      <mesh position={[0.01, 0.543, 0]} rotation={[0, 0.22, 0]}>
        <boxGeometry args={[0.026, 0.008, 0.21]} />
        <meshStandardMaterial color="#5E3E26" roughness={0.88} metalness={0} />
      </mesh>

      {/* Fresh split wood chips near stump base */}
      {[
        [0.37, 0.012, 0.18, 0.4],
        [0.43, 0.01, 0.06, -0.7],
        [-0.36, 0.012, 0.22, 1.1],
      ].map(([cx, cy, cz, ry], idx) => (
        <mesh key={idx} position={[cx, cy, cz]} rotation={[0.06, ry, 0.08]} castShadow receiveShadow>
          <boxGeometry args={[0.08, 0.016, 0.035]} />
          <meshStandardMaterial color="#FFFFFF" map={plankMap} roughness={0.82} metalness={0} />
        </mesh>
      ))}

      {/* Embedded Forged Iron & Hickory Woodcutter Axe */}
      <group position={[0.02, 0.54, 0.0]} rotation={[0.08, 0.25, -0.46]}>
        <mesh
          geometry={axeHeadGeo}
          position={[0, 0.042, 0]}
          rotation={[0, Math.PI / 2, -Math.PI / 2]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial color="#5C6670" metalness={0.62} roughness={0.42} />
        </mesh>
        {/* Polished forged steel cutting bevel */}
        <mesh position={[0, -0.028, 0.016]} rotation={[0.12, 0, 0]} castShadow>
          <boxGeometry args={[0.018, 0.048, 0.19]} />
          <meshStandardMaterial color="#BDC7D0" metalness={0.75} roughness={0.26} />
        </mesh>

        {/* Curved hickory wooden handle sweeping upward */}
        <mesh position={[0, 0.24, -0.04]} rotation={[-0.12, 0, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.024, 0.028, 0.36, 10]} />
          <meshStandardMaterial color="#FFFFFF" map={plankMap} roughness={0.82} metalness={0} />
        </mesh>
        <mesh position={[0, 0.48, -0.075]} rotation={[-0.22, 0, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.027, 0.024, 0.22, 10]} />
          <meshStandardMaterial color="#FFFFFF" map={plankMap} roughness={0.82} metalness={0} />
        </mesh>
        {/* Leather grip wrap */}
        <mesh position={[0, 0.52, -0.084]} rotation={[-0.23, 0, 0]} castShadow>
          <cylinderGeometry args={[0.029, 0.028, 0.08, 10]} />
          <meshStandardMaterial color="#96613A" roughness={0.84} metalness={0} />
        </mesh>
        <mesh position={[0, 0.59, -0.102]} rotation={[-0.25, 0, 0]} castShadow>
          <boxGeometry args={[0.045, 0.055, 0.065]} />
          <meshStandardMaterial color="#FFFFFF" map={plankMap} roughness={0.82} metalness={0} />
        </mesh>
      </group>
    </group>
  );
}

/**
 * Rustic barked branch A-frame tripod with blackened iron pot containing animated bubbling stew.
 */
function BranchTripodAndPot({ position, rotation, isLit }) {
  const potPivotRef = useRef();
  const bubbleRefs = useRef([]);
  const steamRefs = useRef([]);

  const { barkMap, barkBump, twineMap, stoneMap, stoneGeo } = useMemo(
    () => ({
      barkMap: getWoodPlankTexture('bark', 1, 2),
      barkBump: getWoodBumpTexture('bark', 1, 2),
      twineMap: getStrawHayTexture(1, 1),
      stoneMap: getMossyStoneTexture('mossy', 1, 1),
      stoneGeo: getRiverStoneGeometry(0),
    }),
    []
  );

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (potPivotRef.current) {
      potPivotRef.current.rotation.z = Math.sin(t * 1.15) * 0.045;
      potPivotRef.current.rotation.x = Math.cos(t * 0.85) * 0.02;
    }

    for (let i = 0; i < STEW_BUBBLES.length; i++) {
      const b = bubbleRefs.current[i];
      if (!b) continue;
      const cfg = STEW_BUBBLES[i];
      if (!isLit) {
        b.visible = false;
        continue;
      }
      b.visible = true;
      const cycle = (t * cfg.speed * 0.45 + cfg.phase) % 1.0;
      const pop = Math.sin(cycle * Math.PI);
      b.scale.setScalar(Math.max(0.001, cfg.maxR * (0.4 + pop * 0.9)));
      b.position.y = 0.114 + cycle * 0.015;
    }

    for (let i = 0; i < POT_STEAM_PUFFS.length; i++) {
      const s = steamRefs.current[i];
      if (!s) continue;
      if (!isLit) {
        s.visible = false;
        continue;
      }
      s.visible = true;
      const cfg = POT_STEAM_PUFFS[i];
      const life = (t * cfg.speed + cfg.phase) % 1.0;
      s.position.set(
        cfg.x + Math.sin(t * 2.1 + i) * 0.025,
        0.16 + life * 0.34,
        cfg.z + Math.cos(t * 1.8 + i) * 0.02
      );
      const puffScale = 0.025 + Math.sin(life * Math.PI) * 0.042;
      s.scale.setScalar(puffScale);
    }
  });

  const endOffsets = [-0.54, 0.54];
  return (
    <group position={position} rotation={rotation}>
      {endOffsets.map((xOff, idx) => (
        <group key={idx} position={[xOff, 0, 0]}>
          {/* Front leg of A-frame */}
          <mesh position={[0, 0.67, 0.24]} rotation={[-0.36, 0, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.025, 0.038, 1.44, 8]} />
            <meshStandardMaterial
              color="#FFFFFF"
              map={barkMap}
              bumpMap={barkBump}
              bumpScale={0.025}
              roughness={0.84}
              metalness={0}
            />
          </mesh>
          {/* Back leg of A-frame */}
          <mesh position={[0, 0.67, -0.24]} rotation={[0.36, 0, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.025, 0.038, 1.44, 8]} />
            <meshStandardMaterial
              color="#F8EFE4"
              map={barkMap}
              bumpMap={barkBump}
              bumpScale={0.025}
              roughness={0.84}
              metalness={0}
            />
          </mesh>
          {/* Hemp twine lashing at intersection */}
          <mesh position={[0, 1.29, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.052, 0.052, 0.095, 10]} />
            <meshStandardMaterial color="#FFFFFF" map={twineMap} roughness={0.88} metalness={0} />
          </mesh>
        </group>
      ))}

      {/* Horizontal ridge branch */}
      <mesh position={[0, 1.29, 0]} rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
        <cylinderGeometry args={[0.028, 0.034, 1.54, 9]} />
        <meshStandardMaterial
          color="#FFFFFF"
          map={barkMap}
          bumpMap={barkBump}
          bumpScale={0.025}
          roughness={0.84}
          metalness={0}
        />
      </mesh>
      {/* Small stub twig on ridge end */}
      <mesh position={[0.64, 1.34, 0.04]} rotation={[0.4, 0, -0.6]} castShadow>
        <cylinderGeometry args={[0.014, 0.02, 0.16, 6]} />
        <meshStandardMaterial color="#FFFFFF" map={barkMap} roughness={0.84} metalness={0} />
      </mesh>

      {/* Hanging blackened iron cooking pot with pendulum pivot */}
      <group ref={potPivotRef} position={[0, 1.29, 0]}>
        {[0, 1, 2, 3, 4].map((ci) => (
          <mesh
            key={ci}
            position={[0, -0.055 - ci * 0.068, 0]}
            rotation={[0, (ci % 2) * (Math.PI / 2), 0]}
            castShadow
          >
            <torusGeometry args={[0.018, 0.0055, 6, 10]} />
            <meshStandardMaterial color="#383B40" metalness={0.62} roughness={0.46} />
          </mesh>
        ))}
        <mesh position={[0, -0.37, 0]} castShadow>
          <torusGeometry args={[0.024, 0.007, 6, 12]} />
          <meshStandardMaterial color="#2D3035" metalness={0.65} roughness={0.42} />
        </mesh>

        {/* Curved iron bail handle */}
        <mesh position={[0, -0.5, 0]} castShadow>
          <torusGeometry args={[0.165, 0.009, 6, 18, Math.PI]} />
          <meshStandardMaterial color="#26292E" metalness={0.65} roughness={0.4} />
        </mesh>

        {/* Blackened cast-iron cooking pot body */}
        <group position={[0, -0.61, 0]}>
          <mesh position={[0, 0.02, 0]} scale={[1, 0.78, 1]} castShadow receiveShadow>
            <sphereGeometry args={[0.175, 18, 14]} />
            <meshStandardMaterial color="#22252A" metalness={0.55} roughness={0.48} />
          </mesh>
          <mesh position={[0, 0.075, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.168, 0.17, 0.11, 18]} />
            <meshStandardMaterial color="#26292F" metalness={0.55} roughness={0.46} />
          </mesh>
          <mesh position={[0, 0.13, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <torusGeometry args={[0.168, 0.014, 8, 22]} />
            <meshStandardMaterial color="#33373E" metalness={0.6} roughness={0.38} />
          </mesh>

          {/* Simmering stew surface inside */}
          <mesh position={[0, 0.114, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.153, 18]} />
            <meshStandardMaterial
              color="#C4652C"
              emissive={isLit ? '#752E0D' : '#000000'}
              emissiveIntensity={isLit ? 0.48 : 0}
              roughness={0.28}
              metalness={0}
            />
          </mesh>

          {/* Hearty stew chunks (carrots, potatoes, herbs) */}
          <mesh position={[-0.04, 0.115, 0.05]} scale={[1.2, 0.6, 1]}>
            <dodecahedronGeometry args={[0.018, 0]} />
            <meshStandardMaterial color="#E68332" roughness={0.78} metalness={0} />
          </mesh>
          <mesh position={[0.06, 0.115, -0.03]} scale={[1.1, 0.6, 1.2]}>
            <dodecahedronGeometry args={[0.02, 0]} />
            <meshStandardMaterial color="#E6CF8E" roughness={0.78} metalness={0} />
          </mesh>
          <mesh position={[-0.06, 0.116, -0.04]} scale={[1.3, 0.5, 0.9]}>
            <dodecahedronGeometry args={[0.014, 0]} />
            <meshStandardMaterial color="#589E3C" roughness={0.78} metalness={0} />
          </mesh>

          {/* Animated bubbling stew domes */}
          {STEW_BUBBLES.map((b, i) => (
            <mesh
              key={i}
              ref={(el) => {
                bubbleRefs.current[i] = el;
              }}
              position={[b.x, 0.114, b.z]}
              scale={0.015}
            >
              <sphereGeometry args={[1, 8, 8]} />
              <meshStandardMaterial
                color="#D97B38"
                emissive="#8F3B0E"
                emissiveIntensity={0.35}
                roughness={0.22}
                metalness={0}
              />
            </mesh>
          ))}

          {/* Rising steam puffs above pot */}
          {POT_STEAM_PUFFS.map((_, i) => (
            <mesh
              key={i}
              ref={(el) => {
                steamRefs.current[i] = el;
              }}
              position={[0, 0.18, 0]}
              scale={0.03}
            >
              <sphereGeometry args={[1, 8, 8]} />
              <meshBasicMaterial color="#F2EFE8" transparent opacity={0.22} depthWrite={false} />
            </mesh>
          ))}
        </group>
      </group>

      {/* Spare kindling sticks neatly resting on small hearth stones below right side of rack */}
      <group position={[0.28, 0, 0.05]} rotation={[0, 0.25, 0]}>
        {[
          [-0.18, 0.08],
          [0.18, -0.08],
          [0.0, 0.16],
          [-0.05, -0.15],
        ].map(([sx, sz], i) => (
          <mesh
            key={i}
            geometry={stoneGeo}
            position={[sx, 0.03, sz]}
            rotation={[0.1, i * 1.3, 0]}
            scale={[0.075, 0.042, 0.065]}
            castShadow
            receiveShadow
          >
            <meshStandardMaterial color="#FFFFFF" map={stoneMap} roughness={0.86} metalness={0} />
          </mesh>
        ))}
        {[
          [-0.08, 0.036, 0.02, 0.08],
          [0.0, 0.036, -0.02, -0.05],
          [0.08, 0.036, 0.01, 0.04],
          [-0.04, 0.08, 0.0, -0.04],
          [0.05, 0.08, 0.01, 0.06],
        ].map(([x, y, z, rz], idx) => (
          <mesh
            key={idx}
            position={[x, y, z]}
            rotation={[Math.PI / 2, rz, 0]}
            castShadow
            receiveShadow
          >
            <cylinderGeometry args={[0.024, 0.028, 0.56, 8]} />
            <meshStandardMaterial
              color={idx % 2 === 0 ? '#FFFFFF' : '#F8EFE4'}
              map={barkMap}
              roughness={0.82}
              metalness={0}
            />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/**
 * Forked wooden spit holding a skewered sculpted fish roasting over glowing coals.
 */
function RoastingFishSpit({ position, rotation, isLit }) {
  const fishPivotRef = useRef();
  const coalBedMatRef = useRef();

  const { barkMap, plankMap, emberBedMap, stoneMap, stoneGeo } = useMemo(
    () => ({
      barkMap: getWoodPlankTexture('bark', 1, 1),
      plankMap: getWoodPlankTexture('plank', 1, 1),
      emberBedMap: getCrackedEmberTexture(),
      stoneMap: getMossyStoneTexture('soot', 1, 1),
      stoneGeo: getRiverStoneGeometry(1),
    }),
    []
  );

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (fishPivotRef.current) {
      fishPivotRef.current.rotation.x = Math.sin(t * 0.9) * 0.06;
    }
    if (coalBedMatRef.current) {
      coalBedMatRef.current.emissiveIntensity = isLit
        ? 1.15 + Math.sin(t * 4.2) * 0.25
        : 0;
    }
  });

  return (
    <group position={position} rotation={rotation}>
      {/* Glowing coal & stone mini-hearth directly beneath roasting fish */}
      <mesh position={[0, 0.022, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[0.3, 16]} />
        <meshStandardMaterial
          ref={coalBedMatRef}
          color={isLit ? '#FFFFFF' : '#584E49'}
          map={emberBedMap}
          emissiveMap={emberBedMap}
          emissive="#FF5A10"
          emissiveIntensity={isLit ? 1.15 : 0}
          roughness={0.86}
          metalness={0}
        />
      </mesh>
      {[
        [-0.24, 0.08],
        [0.24, -0.09],
        [0.08, 0.22],
        [-0.1, -0.21],
        [0.21, 0.14],
        [-0.22, -0.12],
      ].map(([sx, sz], idx) => (
        <mesh
          key={idx}
          geometry={stoneGeo}
          position={[sx, 0.032, sz]}
          rotation={[0.1, idx * 1.1, 0]}
          scale={[0.075, 0.045, 0.065]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial color="#FFFFFF" map={stoneMap} roughness={0.86} metalness={0} />
        </mesh>
      ))}

      {/* Left & right forked Y-stakes grounded at y = 0 */}
      {[-0.45, 0.45].map((xPos, i) => (
        <group key={i} position={[xPos, 0, 0]}>
          <mesh position={[0, 0.29, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.02, 0.026, 0.58, 8]} />
            <meshStandardMaterial color="#FFFFFF" map={barkMap} roughness={0.84} metalness={0} />
          </mesh>
          <mesh position={[0, 0.59, 0.028]} rotation={[0.45, 0, 0]} castShadow>
            <cylinderGeometry args={[0.012, 0.016, 0.11, 6]} />
            <meshStandardMaterial color="#FFFFFF" map={barkMap} roughness={0.84} metalness={0} />
          </mesh>
          <mesh position={[0, 0.59, -0.028]} rotation={[-0.45, 0, 0]} castShadow>
            <cylinderGeometry args={[0.012, 0.016, 0.11, 6]} />
            <meshStandardMaterial color="#FFFFFF" map={barkMap} roughness={0.84} metalness={0} />
          </mesh>
        </group>
      ))}

      {/* Horizontal wooden spit skewer + sculpted fish */}
      <group ref={fishPivotRef} position={[0, 0.57, 0]}>
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.01, 0.011, 1.06, 8]} />
          <meshStandardMaterial color="#FFFFFF" map={plankMap} roughness={0.82} metalness={0} />
        </mesh>

        {/* Sculpted Roasting Fish */}
        <group position={[0, 0, 0]}>
          <mesh scale={[1.65, 0.85, 0.55]} castShadow receiveShadow>
            <sphereGeometry args={[0.125, 16, 12]} />
            <meshStandardMaterial color="#D68E54" roughness={0.62} metalness={0} />
          </mesh>
          <mesh position={[0.02, -0.025, 0]} scale={[1.35, 0.65, 0.46]}>
            <sphereGeometry args={[0.11, 12, 10]} />
            <meshStandardMaterial color="#EDC494" roughness={0.64} metalness={0} />
          </mesh>
          {[-0.06, 0.0, 0.06].map((gx, gi) => (
            <mesh key={gi} position={[gx, 0.015, 0]} rotation={[0, 0, 0.25]} scale={[0.12, 0.72, 0.58]}>
              <sphereGeometry args={[0.1, 8, 8]} />
              <meshStandardMaterial color="#734222" roughness={0.78} metalness={0} />
            </mesh>
          ))}
          <mesh position={[0.23, 0, 0]} rotation={[0, 0, -Math.PI / 2]} castShadow>
            <coneGeometry args={[0.065, 0.13, 8]} />
            <meshStandardMaterial color="#C27A48" roughness={0.68} metalness={0} />
          </mesh>
          <mesh position={[0.28, 0.038, 0]} rotation={[0, 0, -0.52]} scale={[0.9, 1.3, 0.25]} castShadow>
            <coneGeometry args={[0.036, 0.09, 6]} />
            <meshStandardMaterial color="#A8663A" roughness={0.72} metalness={0} />
          </mesh>
          <mesh position={[0.28, -0.038, 0]} rotation={[0, 0, -Math.PI + 0.52]} scale={[0.9, 1.3, 0.25]} castShadow>
            <coneGeometry args={[0.036, 0.09, 6]} />
            <meshStandardMaterial color="#A8663A" roughness={0.72} metalness={0} />
          </mesh>
          <mesh position={[0.02, 0.115, 0]} rotation={[0, 0, -0.35]} scale={[1.2, 1, 0.25]} castShadow>
            <coneGeometry args={[0.045, 0.09, 6]} />
            <meshStandardMaterial color="#B27042" roughness={0.7} metalness={0} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh
              key={s}
              position={[-0.06, -0.02, s * 0.065]}
              rotation={[s * 0.55, 0, 0.45]}
              scale={[1, 0.8, 0.2]}
              castShadow
            >
              <coneGeometry args={[0.032, 0.07, 5]} />
              <meshStandardMaterial color="#C28250" roughness={0.7} metalness={0} />
            </mesh>
          ))}
          {[-1, 1].map((s) => (
            <mesh key={s} position={[-0.145, 0.025, s * 0.042]}>
              <sphereGeometry args={[0.013, 8, 8]} />
              <meshStandardMaterial color="#261F1B" roughness={0.4} metalness={0} />
            </mesh>
          ))}
        </group>
      </group>
    </group>
  );
}

/**
 * Mossy boulder mound with a glowing brass & glass oil lantern perched on top.
 */
function MossyLanternMound({ position, isLit }) {
  const lanternLightRef = useRef();

  const { stoneMap, stoneBump, mossMap, stoneGeo0, stoneGeo1, stoneGeo2 } = useMemo(
    () => ({
      stoneMap: getMossyStoneTexture('mossy', 1, 1),
      stoneBump: getStoneBumpTexture(1, 1),
      mossMap: getFoliageLeafTexture('#65AE44'),
      stoneGeo0: getRiverStoneGeometry(0),
      stoneGeo1: getRiverStoneGeometry(1),
      stoneGeo2: getRiverStoneGeometry(2),
    }),
    []
  );

  useFrame(({ clock }) => {
    if (!lanternLightRef.current) return;
    const t = clock.getElapsedTime();
    const base = isLit ? 1.35 : 0.48;
    lanternLightRef.current.intensity = base + Math.sin(t * 7.5) * 0.14;
  });

  return (
    <group position={position}>
      {/* Main mossy pedestal boulder */}
      <mesh
        geometry={stoneGeo0}
        position={[0, 0.205, 0]}
        scale={[0.36, 0.27, 0.33]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial
          color="#FFFFFF"
          map={stoneMap}
          bumpMap={stoneBump}
          bumpScale={0.035}
          roughness={0.86}
          metalness={0}
        />
      </mesh>
      {/* Soft moss cushion nestled on boulder shoulder */}
      <mesh
        geometry={stoneGeo2}
        position={[-0.1, 0.33, 0.08]}
        scale={[0.21, 0.06, 0.19]}
        receiveShadow
      >
        <meshStandardMaterial color="#FFFFFF" map={mossMap} roughness={0.86} metalness={0} />
      </mesh>
      {/* Secondary side boulders */}
      <mesh
        geometry={stoneGeo1}
        position={[0.28, 0.115, 0.18]}
        rotation={[0.2, 0.9, 0.1]}
        scale={[0.21, 0.145, 0.18]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial color="#F8F4EC" map={stoneMap} bumpMap={stoneBump} bumpScale={0.03} roughness={0.86} metalness={0} />
      </mesh>
      <mesh
        geometry={stoneGeo2}
        position={[-0.24, 0.105, 0.2]}
        rotation={[0.4, 1.5, 0.2]}
        scale={[0.16, 0.12, 0.15]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial color="#FFFFFF" map={stoneMap} bumpMap={stoneBump} bumpScale={0.03} roughness={0.86} metalness={0} />
      </mesh>
      <mesh
        geometry={stoneGeo0}
        position={[0.18, 0.085, -0.22]}
        rotation={[0.1, 2.1, 0.3]}
        scale={[0.14, 0.1, 0.13]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial color="#F8F4EC" map={stoneMap} roughness={0.86} metalness={0} />
      </mesh>

      {/* Brass & Glass Oil Lantern perched cleanly on rock shelf */}
      <group position={[0.02, 0.415, -0.02]}>
        <mesh position={[0, 0.022, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.1, 0.115, 0.044, 14]} />
          <meshStandardMaterial color="#AE7D36" metalness={0.64} roughness={0.36} />
        </mesh>
        <mesh position={[0, 0.055, 0]} castShadow>
          <cylinderGeometry args={[0.082, 0.098, 0.032, 14]} />
          <meshStandardMaterial color="#C89648" metalness={0.68} roughness={0.32} />
        </mesh>

        {/* Translucent outer glass globe */}
        <mesh position={[0, 0.145, 0]}>
          <cylinderGeometry args={[0.073, 0.076, 0.15, 16]} />
          <meshStandardMaterial
            color="#FFF5CC"
            emissive="#FFB84D"
            emissiveIntensity={isLit ? 1.55 : 0.75}
            transparent
            opacity={0.84}
            roughness={0.16}
          />
        </mesh>

        {/* Inner glowing flame bead */}
        <mesh position={[0, 0.135, 0]}>
          <coneGeometry args={[0.024, 0.06, 8]} />
          <meshBasicMaterial color="#FFF9D6" toneMapped={false} />
        </mesh>

        {/* 4 Brass protective wire cage struts */}
        {[0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2].map((ang, i) => (
          <mesh
            key={i}
            position={[Math.cos(ang) * 0.084, 0.145, Math.sin(ang) * 0.084]}
            castShadow
          >
            <cylinderGeometry args={[0.006, 0.006, 0.165, 6]} />
            <meshStandardMaterial color="#805A24" metalness={0.65} roughness={0.38} />
          </mesh>
        ))}

        {/* Vented brass cap & chimney */}
        <mesh position={[0, 0.235, 0]} castShadow>
          <cylinderGeometry args={[0.062, 0.095, 0.036, 14]} />
          <meshStandardMaterial color="#AE7D36" metalness={0.64} roughness={0.36} />
        </mesh>
        <mesh position={[0, 0.27, 0]} castShadow>
          <cylinderGeometry args={[0.042, 0.052, 0.04, 14]} />
          <meshStandardMaterial color="#8F652A" metalness={0.6} roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.295, 0]} castShadow>
          <cylinderGeometry args={[0.055, 0.044, 0.018, 14]} />
          <meshStandardMaterial color="#C89648" metalness={0.68} roughness={0.32} />
        </mesh>

        {/* Curved wire bail handle */}
        <mesh position={[0, 0.305, 0]} castShadow>
          <torusGeometry args={[0.075, 0.006, 6, 18, Math.PI]} />
          <meshStandardMaterial color="#805A24" metalness={0.65} roughness={0.38} />
        </mesh>

        <pointLight
          ref={lanternLightRef}
          position={[0, 0.16, 0]}
          color="#FFBA59"
          intensity={isLit ? 1.35 : 0.48}
          distance={4.8}
          decay={2}
        />
      </group>
    </group>
  );
}

/**
 * Enameled speckled tin camping mug grounded cleanly at y = 0.
 */
function TinMug({ position, rotation, tint = '#8DA4B2' }) {
  const enamelMap = useMemo(() => getEnamelSpeckleTexture(tint), [tint]);

  return (
    <group position={position} rotation={rotation}>
      <mesh position={[0, 0.055, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.052, 0.05, 0.11, 14]} />
        <meshStandardMaterial color="#FFFFFF" map={enamelMap} roughness={0.38} metalness={0.18} />
      </mesh>
      <mesh position={[0, 0.108, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.051, 0.0055, 6, 14]} />
        <meshStandardMaterial color="#2D3C46" roughness={0.32} metalness={0.25} />
      </mesh>
      <mesh position={[0, 0.098, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.046, 12]} />
        <meshStandardMaterial color="#3A2214" roughness={0.22} metalness={0} />
      </mesh>
      <mesh position={[0.052, 0.056, 0]} rotation={[0, 0, -Math.PI / 2]} castShadow>
        <torusGeometry args={[0.028, 0.006, 6, 12, Math.PI]} />
        <meshStandardMaterial color={tint} roughness={0.38} metalness={0.18} />
      </mesh>
    </group>
  );
}

/**
 * Stitched leather backpack with brass buckles & rolled wool bedroll leaning against a sitting log.
 */
function LeatherBackpack({ position, rotation }) {
  const { leatherMap, flapMap, bedrollMap } = useMemo(
    () => ({
      leatherMap: getCanvasFabricTexture('#A66E44', '#ECCB9C'),
      flapMap: getCanvasFabricTexture('#B87F52', '#F2D4A6'),
      bedrollMap: getCanvasFabricTexture('#628858', '#BCD8AC'),
    }),
    []
  );

  return (
    <group position={position} rotation={rotation}>
      {/* Pivot lifted slightly so back-bottom edge stays cleanly >= y = 0 while leaning */}
      <group position={[0, 0.032, 0]} rotation={[-0.24, 0, 0]}>
        {/* Main stitched leather pack body */}
        <mesh position={[0, 0.21, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.34, 0.4, 0.2]} />
          <meshStandardMaterial color="#FFFFFF" map={leatherMap} roughness={0.78} metalness={0} />
        </mesh>
        {/* Rounded top dome */}
        <mesh position={[0, 0.39, 0]} rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
          <cylinderGeometry args={[0.1, 0.1, 0.34, 12]} />
          <meshStandardMaterial color="#FFFFFF" map={leatherMap} roughness={0.78} metalness={0} />
        </mesh>

        {/* Top overhanging stitched leather flap */}
        <mesh position={[0, 0.34, 0.055]} rotation={[0.14, 0, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.355, 0.18, 0.13]} />
          <meshStandardMaterial color="#FFFFFF" map={flapMap} roughness={0.76} metalness={0} />
        </mesh>

        {/* Front gusseted storage pocket */}
        <mesh position={[0, 0.125, 0.115]} castShadow receiveShadow>
          <boxGeometry args={[0.25, 0.17, 0.065]} />
          <meshStandardMaterial color="#FFFFFF" map={flapMap} roughness={0.76} metalness={0} />
        </mesh>

        {/* Twin vertical leather straps + brass buckles */}
        {[-0.085, 0.085].map((xOff, i) => (
          <group key={i} position={[xOff, 0, 0]}>
            <mesh position={[0, 0.25, 0.125]} castShadow>
              <boxGeometry args={[0.032, 0.27, 0.016]} />
              <meshStandardMaterial color="#583520" roughness={0.8} metalness={0} />
            </mesh>
            <mesh position={[0, 0.21, 0.134]} castShadow>
              <boxGeometry args={[0.044, 0.038, 0.014]} />
              <meshStandardMaterial color="#DFB052" metalness={0.75} roughness={0.26} />
            </mesh>
          </group>
        ))}

        {/* Lower pocket strap & brass buckle */}
        <mesh position={[0, 0.13, 0.15]} castShadow>
          <boxGeometry args={[0.028, 0.11, 0.012]} />
          <meshStandardMaterial color="#583520" roughness={0.8} metalness={0} />
        </mesh>
        <mesh position={[0, 0.1, 0.157]} castShadow>
          <boxGeometry args={[0.036, 0.028, 0.012]} />
          <meshStandardMaterial color="#DFB052" metalness={0.75} roughness={0.26} />
        </mesh>

        {/* Rolled wool bedroll strapped across the top */}
        <group position={[0, 0.49, -0.02]} rotation={[0, 0, Math.PI / 2]}>
          <mesh castShadow receiveShadow>
            <cylinderGeometry args={[0.072, 0.072, 0.4, 14]} />
            <meshStandardMaterial color="#FFFFFF" map={bedrollMap} roughness={0.86} metalness={0} />
          </mesh>
          {[-1, 1].map((side) => (
            <group key={side} position={[0, side * 0.201, 0]} rotation={[side === 1 ? -Math.PI / 2 : Math.PI / 2, 0, 0]}>
              <mesh>
                <circleGeometry args={[0.068, 14]} />
                <meshStandardMaterial color="#DFD4B4" roughness={0.86} metalness={0} />
              </mesh>
              <mesh position={[0, 0, 0.001]}>
                <ringGeometry args={[0.032, 0.048, 14]} />
                <meshStandardMaterial color="#4D6E46" roughness={0.86} metalness={0} />
              </mesh>
              <mesh position={[0, 0, 0.002]}>
                <circleGeometry args={[0.018, 10]} />
                <meshStandardMaterial color="#4D6E46" roughness={0.86} metalness={0} />
              </mesh>
            </group>
          ))}
          {[-0.105, 0.105].map((yOff, bi) => (
            <group key={bi} position={[0, yOff, 0]}>
              <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
                <torusGeometry args={[0.074, 0.008, 6, 16]} />
                <meshStandardMaterial color="#583520" roughness={0.8} metalness={0} />
              </mesh>
              <mesh position={[0.048, 0, 0.06]} castShadow>
                <boxGeometry args={[0.024, 0.028, 0.016]} />
                <meshStandardMaterial color="#DFB052" metalness={0.75} roughness={0.26} />
              </mesh>
            </group>
          ))}
        </group>

        {/* Top leather carry loop */}
        <mesh position={[0, 0.48, -0.1]} castShadow>
          <torusGeometry args={[0.038, 0.01, 6, 12, Math.PI]} />
          <meshStandardMaterial color="#583520" roughness={0.8} metalness={0} />
        </mesh>

        {/* Back shoulder straps */}
        {[-0.09, 0.09].map((xOff, i) => (
          <mesh key={i} position={[xOff, 0.22, -0.11]} castShadow>
            <boxGeometry args={[0.045, 0.34, 0.022]} />
            <meshStandardMaterial color="#5E3A24" roughness={0.8} metalness={0} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/**
 * Central Meadow & Campfire Zone (~4.4m warm packed-earth clearing, grounded cleanly at y = 0).
 */
export function CampfireZone({ isLit = true, children, ...props }) {
  const flameRefs = useRef([]);
  const sparkRefs = useRef([]);
  const fireLightRef = useRef();
  const emberMatRefs = useRef([]);
  const fireLogMatRefs = useRef([]);
  const smokeRefs = useRef([]);
  const emberBedMatRef = useRef();

  const {
    clearingMap,
    clearingBump,
    sootStoneMap,
    stoneBump,
    mossMap,
    barkMap,
    barkBump,
    emberBedMap,
    stoneGeos,
    flameGeo,
    smokeTex,
  } = useMemo(
    () => {
      const sCanvas = document.createElement('canvas');
      sCanvas.width = 64;
      sCanvas.height = 64;
      const sCtx = sCanvas.getContext('2d');
      const g = sCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
      g.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
      g.addColorStop(0.45, 'rgba(245, 240, 234, 0.45)');
      g.addColorStop(1, 'rgba(245, 240, 234, 0)');
      sCtx.fillStyle = g;
      sCtx.fillRect(0, 0, 64, 64);
      const sTex = new THREE.CanvasTexture(sCanvas);
      sTex.needsUpdate = true;

      return {
        clearingMap: getCampfireClearingTexture(),
        clearingBump: getCampfireClearingBumpTexture(),
        sootStoneMap: getMossyStoneTexture('soot', 1, 1),
        stoneBump: getStoneBumpTexture(1, 1),
        mossMap: getFoliageLeafTexture('#65AE44'),
        barkMap: getWoodPlankTexture('bark', 1, 1),
        barkBump: getWoodBumpTexture('bark', 1, 1),
        emberBedMap: getCrackedEmberTexture(),
        stoneGeos: [
          getRiverStoneGeometry(0),
          getRiverStoneGeometry(1),
          getRiverStoneGeometry(2),
        ],
        flameGeo: getFlameTongueGeometry(),
        smokeTex: sTex,
      };
    },
    []
  );

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();

    if (fireLightRef.current) {
      if (isLit) {
        fireLightRef.current.intensity =
          3.6 + Math.sin(t * 9.5) * 0.45 + Math.cos(t * 15.2) * 0.28;
      } else {
        fireLightRef.current.intensity = 0;
      }
    }

    if (emberBedMatRef.current) {
      emberBedMatRef.current.emissiveIntensity = isLit
        ? 1.45 + Math.sin(t * 3.4) * 0.3
        : 0;
    }

    // Flickering multi-layered additive flame tongues (zero allocation)
    for (let i = 0; i < FLAME_TONGUES.length; i++) {
      const mesh = flameRefs.current[i];
      if (!mesh) continue;
      if (!isLit) {
        mesh.visible = false;
        continue;
      }
      mesh.visible = true;
      const cfg = FLAME_TONGUES[i];
      const wave1 = Math.sin(t * cfg.speed + cfg.phase);
      const wave2 = Math.cos(t * (cfg.speed * 1.43) + cfg.phase * 1.7);
      const sy = 1.0 + wave1 * 0.22 + wave2 * 0.1;
      const sxz = 1.0 - wave1 * 0.08 + wave2 * 0.06;

      mesh.scale.set(
        cfg.baseScale[0] * sxz,
        cfg.baseScale[1] * sy,
        cfg.baseScale[2] * sxz
      );
      mesh.rotation.z = cfg.leanX + wave2 * 0.14;
      mesh.rotation.x = cfg.leanZ + wave1 * 0.12;
      mesh.position.y = cfg.pos[1] + (sy - 1.0) * cfg.baseScale[1] * 0.3;
    }

    // Rising spiraling ember sparks (zero allocation)
    for (let i = 0; i < EMBER_SPARKS.length; i++) {
      const spark = sparkRefs.current[i];
      if (!spark) continue;
      if (!isLit) {
        spark.visible = false;
        continue;
      }
      spark.visible = true;
      const cfg = EMBER_SPARKS[i];
      const life = (t * cfg.speed + cfg.phase) % 1.0;
      const y = 0.22 + life * 1.25;
      const r = cfg.radius + life * 0.24;
      const ang = cfg.angle + life * cfg.swirl;
      spark.position.set(Math.cos(ang) * r, y, Math.sin(ang) * r);
      const fadeScale = cfg.scale * Math.sin(life * Math.PI);
      spark.scale.setScalar(Math.max(0.001, fadeScale));
    }

    // Soft rising campfire smoke wisps
    for (let i = 0; i < 6; i++) {
      const sm = smokeRefs.current[i];
      if (!sm) continue;
      if (!isLit) {
        sm.visible = false;
        continue;
      }
      sm.visible = true;
      const life = (t * 0.24 + i / 6) % 1.0;
      sm.position.set(
        Math.sin(t * 0.8 + i * 1.3) * 0.14 + life * 0.26,
        1.1 + life * 2.3,
        Math.cos(t * 0.7 + i * 1.7) * 0.12
      );
      const s = 0.28 + Math.sin(life * Math.PI) * 0.42;
      sm.scale.set(s, s, 1);
      sm.material.opacity = Math.sin(life * Math.PI) * 0.24;
    }

    // Pulsing ember coals
    for (let i = 0; i < emberMatRefs.current.length; i++) {
      const mat = emberMatRefs.current[i];
      if (!mat) continue;
      if (isLit) {
        mat.emissiveIntensity = 1.35 + Math.sin(t * 3.8 + i * 1.1) * 0.35;
      } else {
        mat.emissiveIntensity = 0;
      }
    }

    // Gently pulsing glow on charred firepit logs
    for (let i = 0; i < fireLogMatRefs.current.length; i++) {
      const mat = fireLogMatRefs.current[i];
      if (!mat) continue;
      if (isLit) {
        mat.emissiveIntensity = 0.48 + Math.sin(t * 4.2 + i * 1.35) * 0.16;
      } else {
        mat.emissiveIntensity = 0;
      }
    }
  });

  return (
    <group {...props}>
      {/* Distinct Warm Packed-Earth Clearing Pad (~5.1m diameter) with smooth feathered grass transition */}
      <mesh position={[0, 0.008, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[2.55, 56]} />
        <meshStandardMaterial
          color="#FFFFFF"
          map={clearingMap}
          bumpMap={clearingBump}
          bumpScale={0.02}
          roughness={0.9}
          metalness={0}
          transparent
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-1}
        />
      </mesh>

      {/* Glowing cracked ember & ash bed inside fire pit */}
      <mesh position={[0, 0.016, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[0.58, 24]} />
        <meshStandardMaterial
          ref={emberBedMatRef}
          color={isLit ? '#FFFFFF' : '#584E49'}
          map={emberBedMap}
          emissiveMap={emberBedMap}
          emissive="#FF5A10"
          emissiveIntensity={isLit ? 1.45 : 0}
          roughness={0.88}
          metalness={0}
        />
      </mesh>

      {/* Ring of irregular faceted warm sandstone / mossy river stones */}
      {STONE_RING.map((s, idx) => {
        const x = Math.cos(s.angle) * s.r;
        const z = Math.sin(s.angle) * s.r;
        const geo = stoneGeos[s.variant % stoneGeos.length];
        return (
          <group key={idx} position={[x, 0.005, z]} rotation={[0, -s.angle + Math.PI / 2, 0]}>
            <mesh
              geometry={geo}
              position={[0, s.sy * 0.42, 0]}
              scale={[s.sx, s.sy, s.sz]}
              rotation={[0, s.rotY, 0]}
              castShadow
              receiveShadow
            >
              <meshStandardMaterial
                color={idx % 2 === 0 ? '#FFFFFF' : '#FAF5EB'}
                map={sootStoneMap}
                bumpMap={stoneBump}
                bumpScale={0.032}
                roughness={0.86}
                metalness={0}
              />
            </mesh>
            {s.moss && (
              <mesh
                geometry={stoneGeos[(s.variant + 1) % stoneGeos.length]}
                position={[0, s.sy * 0.56, 0.07]}
                scale={[s.sx * 0.52, s.sy * 0.24, s.sz * 0.45]}
                receiveShadow
              >
                <meshStandardMaterial color="#FFFFFF" map={mossMap} roughness={0.86} metalness={0} />
              </mesh>
            )}
          </group>
        );
      })}

      {/* Glowing ember bed coals */}
      {EMBER_COALS.map(([x, y, z, r], idx) => (
        <mesh
          key={idx}
          geometry={stoneGeos[idx % stoneGeos.length]}
          position={[x, y, z]}
          scale={[r * 1.2, r * 0.55, r]}
        >
          <meshStandardMaterial
            ref={(el) => {
              emberMatRefs.current[idx] = el;
            }}
            color={isLit ? '#752914' : '#352B27'}
            emissive="#FF5500"
            emissiveIntensity={isLit ? 1.35 : 0}
            roughness={0.85}
            metalness={0}
          />
        </mesh>
      ))}

      {/* Charred firewood logs inside pit */}
      {FIRE_LOGS.map((l, idx) => (
        <mesh
          key={idx}
          position={l.pos}
          rotation={l.rot}
          castShadow
          receiveShadow
        >
          <cylinderGeometry args={[l.r * 0.85, l.r, l.len, 9]} />
          <meshStandardMaterial
            ref={(el) => {
              fireLogMatRefs.current[idx] = el;
            }}
            color="#E2CEBA"
            map={barkMap}
            bumpMap={barkBump}
            bumpScale={0.025}
            emissive={isLit ? '#B83C0C' : '#000000'}
            emissiveIntensity={isLit ? 0.48 : 0}
            roughness={0.88}
            metalness={0}
          />
        </mesh>
      ))}

      {/* Multi-layered additive/emissive flame tongues */}
      {FLAME_TONGUES.map((f, idx) => (
        <mesh
          key={idx}
          ref={(el) => {
            flameRefs.current[idx] = el;
          }}
          geometry={flameGeo}
          position={f.pos}
          scale={f.baseScale}
        >
          <meshBasicMaterial
            color={f.color}
            transparent
            opacity={f.opacity}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      ))}

      {/* Rising glowing spark particles */}
      {EMBER_SPARKS.map((_, idx) => (
        <mesh
          key={idx}
          ref={(el) => {
            sparkRefs.current[idx] = el;
          }}
          position={[0, 0.3, 0]}
        >
          <octahedronGeometry args={[1, 0]} />
          <meshBasicMaterial
            color={idx % 2 === 0 ? '#FFD96B' : '#FF7B29'}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      ))}

      {/* Warm flickering campfire pointLight */}
      <pointLight
        ref={fireLightRef}
        position={[0, 0.72, 0]}
        color="#FF9A3C"
        intensity={isLit ? 3.6 : 0}
        distance={10.5}
        decay={2}
      />

      {/* Three thick notched sitting logs (~0.42m tall) */}
      <SittingLog position={[-1.18, 0, 1.12]} rotation={[0, -0.72, 0]} length={1.55} />
      <SittingLog position={[-1.22, 0, -0.96]} rotation={[0, 0.7, 0]} length={1.62} />
      <SittingLog position={[1.18, 0, 1.08]} rotation={[0, 0.74, 0]} length={1.55} />

      {/* Cozy folded wool camp blanket draped over the front-left sitting log */}
      <group position={[-1.22, 0.385, 1.08]} rotation={[0, -0.72, 0]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[0.42, 0.045, 0.34]} />
          <meshStandardMaterial color="#C8533B" roughness={0.9} metalness={0} />
        </mesh>
        <mesh position={[0, 0.004, 0]} castShadow>
          <boxGeometry args={[0.32, 0.048, 0.345]} />
          <meshStandardMaterial color="#E6A94D" roughness={0.9} metalness={0} />
        </mesh>
      </group>

      {/* Stacked split firewood pile (left side) */}
      <FirewoodPile position={[-2.15, 0, 0.25]} rotation={[0, 0.38, 0]} />

      {/* Forked wooden spit holding sculpted roasting fish over glowing coals */}
      <RoastingFishSpit position={[-1.62, 0, -1.82]} rotation={[0, 0.62, 0]} isLit={isLit} />

      {/* Wide tree chopping stump with embedded forged iron/wood axe */}
      <ChoppingStumpAndAxe position={[-0.12, 0, -1.92]} rotation={[0, 0.22, 0]} />

      {/* Branch A-frame tripod with hanging iron pot & bubbling stew */}
      <BranchTripodAndPot position={[1.32, 0, -1.32]} rotation={[0, -0.68, 0]} isLit={isLit} />

      {/* Mossy rock mound with glowing brass & glass oil lantern */}
      <MossyLanternMound position={[2.12, 0, -0.1]} isLit={isLit} />

      {/* Three enameled tin camping mugs near the logs */}
      <TinMug position={[-0.78, 0, 0.72]} rotation={[0, 0.4, 0]} tint="#88A1AE" />
      <TinMug position={[-0.16, 0, 1.54]} rotation={[0, -0.8, 0]} tint="#97A89E" />
      <TinMug position={[1.02, 0, 0.36]} rotation={[0, 2.2, 0]} tint="#8EA3B0" />

      {/* Stitched leather backpack with brass buckles & rolled bedroll leaning against front-right log */}
      <LeatherBackpack position={[1.43, 0, 1.35]} rotation={[0, 0.72, 0]} />

      {/* Scattered ground pebbles */}
      {GROUND_PEBBLES.map(([x, z, sx, sy, sz], idx) => (
        <mesh
          key={idx}
          geometry={stoneGeos[idx % stoneGeos.length]}
          position={[x, sy * 0.38, z]}
          scale={[sx, sy, sz]}
          rotation={[0.2, idx * 0.7, 0.1]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial
            color={idx % 2 === 0 ? '#FFFFFF' : '#F6F0E4'}
            map={sootStoneMap}
            roughness={0.86}
            metalness={0}
          />
        </mesh>
      ))}

      {/* Scattered small fallen twigs on the dirt clearing */}
      {GROUND_TWIGS.map(([x, z, rotY, len, rad], idx) => (
        <mesh
          key={idx}
          position={[x, rad + 0.004, z]}
          rotation={[Math.PI / 2, 0, rotY]}
          castShadow
          receiveShadow
        >
          <cylinderGeometry args={[rad * 0.75, rad, len, 6]} />
          <meshStandardMaterial color="#FFFFFF" map={barkMap} roughness={0.86} metalness={0} />
        </mesh>
      ))}

      {/* Subtle grass tufts framing the feathered clearing edge */}
      {GRASS_TUFTS.map(([x, z, rot], idx) => (
        <group key={idx} position={[x, 0, z]} rotation={[0, rot, 0]}>
          <mesh position={[-0.03, 0.06, 0]} rotation={[0.15, 0, 0.22]} castShadow>
            <coneGeometry args={[0.025, 0.13, 4]} />
            <meshStandardMaterial color="#FFFFFF" map={mossMap} roughness={0.84} metalness={0} />
          </mesh>
          <mesh position={[0.02, 0.075, 0.02]} rotation={[-0.12, 0, -0.18]} castShadow>
            <coneGeometry args={[0.025, 0.16, 4]} />
            <meshStandardMaterial color="#FFFFFF" map={mossMap} roughness={0.84} metalness={0} />
          </mesh>
          <mesh position={[0.01, 0.055, -0.03]} rotation={[0.2, 0, -0.1]} castShadow>
            <coneGeometry args={[0.022, 0.12, 4]} />
            <meshStandardMaterial color="#F2F8E8" map={mossMap} roughness={0.84} metalness={0} />
          </mesh>
        </group>
      ))}

      {/* Soft radial-gradient billboarded campfire smoke wisps */}
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <sprite
          key={`smoke-${i}`}
          ref={(el) => {
            smokeRefs.current[i] = el;
          }}
          visible={isLit}
        >
          <spriteMaterial map={smokeTex} color="#F2ECE4" transparent opacity={0.22} depthWrite={false} />
        </sprite>
      ))}

      {children}
    </group>
  );
}

export default CampfireZone;
