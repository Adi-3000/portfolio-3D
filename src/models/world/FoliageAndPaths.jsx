import React, { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  getToonGradient,
  getFoliageLeafTexture,
  getWoodPlankTexture,
  getWoodBumpTexture,
  getMossyStoneTexture,
  getStoneBumpTexture,
  getEarthStrataTexture,
} from '../utils/stylizedMaterials.js';
import {
  getTerrainElevation,
  getIslandBoundaryRadius,
  distToStream,
  PATH_POLYLINES,
  POLAR_CX,
  POLAR_CZ,
} from './IslandTerrain.jsx';

// Deterministic seeded PRNG (Mulberry32)
function createRng(seed = 1) {
  let a = (Math.floor(seed * 9973) + 1234567) >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v, min, max) => (v < min ? min : v > max ? max : v);
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
const boxDist = (x, z, cx, cz, hx, hz) => {
  const dx = Math.max(0, Math.abs(x - cx) - hx);
  const dz = Math.max(0, Math.abs(z - cz) - hz);
  return Math.hypot(dx, dz);
};

// Reusable scratch object for InstancedMesh setup (zero per-frame allocations)
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

// Cached clean cartoon foliage texture & sculpted lobe / scalloped leaf-fan geometries
let _cartoonLeafTexCache = null;
function getCartoonFoliageTexture() {
  if (_cartoonLeafTexCache) return _cartoonLeafTexCache;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  // Clean luminous neutral-white painterly base so vertex colors (#92DD5B, #58AC3C, #34763B) stay pure
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#FFFFFF');
  grad.addColorStop(0.6, '#F7FCF3');
  grad.addColorStop(1, '#E8F4E6');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle stylized cartoon leaf-arc highlights (no blotchy noise)
  const rng = createRng(717);
  for (let i = 0; i < 48; i++) {
    const x = rng() * 256;
    const y = rng() * 256;
    const r = 14 + rng() * 20;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.32)' : 'rgba(180, 224, 175, 0.18)';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(x, y, r, -Math.PI * 0.8, -Math.PI * 0.2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  _cartoonLeafTexCache = tex;
  return tex;
}

const _leafClusterCache = new Map();
function getCartoonCloudLobeGeo(variant = 0) {
  const key = `cloud:${variant}`;
  if (_leafClusterCache.has(key)) return _leafClusterCache.get(key);

  const geo = new THREE.SphereGeometry(1, 18, 12);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();

  // Warm sunlit lime highlights -> vibrant emerald mid -> cool teal-green shadow undersides
  const cTop = new THREE.Color('#92DD5B');
  const cMid = new THREE.Color('#58AC3C');
  const cBot = new THREE.Color('#34763B');
  const tmpCol = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    // Smooth plump cloud cushion silhouette (no rough high-frequency noise)
    if (v.y < -0.18) {
      v.y = -0.18 + (v.y + 0.18) * 0.56;
    } else if (v.y > 0.25) {
      v.y = 0.25 + (v.y - 0.25) * 0.92;
    }
    if (variant === 1) {
      v.x *= 1.08;
      v.z *= 0.96;
    } else if (variant === 2) {
      v.x *= 0.95;
      v.z *= 1.08;
    }
    pos.setXYZ(i, v.x, v.y, v.z);

    const yNorm = clamp((v.y + 0.65) / 1.55, 0, 1);
    if (yNorm >= 0.48) {
      tmpCol.copy(cMid).lerp(cTop, smoothstep(0.48, 0.96, yNorm));
    } else {
      tmpCol.copy(cBot).lerp(cMid, smoothstep(0.04, 0.48, yNorm));
    }
    colors[i * 3 + 0] = tmpCol.r;
    colors[i * 3 + 1] = tmpCol.g;
    colors[i * 3 + 2] = tmpCol.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  _leafClusterCache.set(key, geo);
  return geo;
}

// Crisp 3D scalloped 5-leaf cartoon foliage rosette/fan cluster for canopy rims & bushes
function getScallopedLeafFanGeo() {
  const key = 'scallopFan';
  if (_leafClusterCache.has(key)) return _leafClusterCache.get(key);

  // Build 2D scalloped 5-lobe leaf fan silhouette (rooted at origin, fanning toward +Y)
  const shape = new THREE.Shape();
  shape.moveTo(-0.18, -0.05);
  const lobes = [
    { angle: Math.PI * 0.84, len: 0.56, w: 0.22 },
    { angle: Math.PI * 0.67, len: 0.78, w: 0.24 },
    { angle: Math.PI * 0.5, len: 0.92, w: 0.26 },
    { angle: Math.PI * 0.33, len: 0.78, w: 0.24 },
    { angle: Math.PI * 0.16, len: 0.56, w: 0.22 },
  ];
  for (let i = 0; i < lobes.length; i++) {
    const l = lobes[i];
    const tx = Math.cos(l.angle) * l.len;
    const ty = Math.sin(l.angle) * l.len;
    const nx = -Math.sin(l.angle);
    const ny = Math.cos(l.angle);
    shape.quadraticCurveTo(tx * 0.55 + nx * l.w, ty * 0.55 + ny * l.w, tx, ty);
    if (i < lobes.length - 1) {
      const next = lobes[i + 1];
      const midAng = 0.5 * (l.angle + next.angle);
      const notchR = Math.min(l.len, next.len) * 0.54;
      shape.quadraticCurveTo(
        tx * 0.65 - nx * l.w * 0.55,
        ty * 0.65 - ny * l.w * 0.55,
        Math.cos(midAng) * notchR,
        Math.sin(midAng) * notchR
      );
    }
  }
  shape.quadraticCurveTo(0.28, 0.08, 0.18, -0.05);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.045,
    bevelSegments: 2,
    curveSegments: 6,
  });

  // Orient fan horizontally outward along +Z and gently cup/droop it like a cartoon leaf skirt
  geo.rotateX(Math.PI * 0.42);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();
  const cTop = new THREE.Color('#92DD5B');
  const cMid = new THREE.Color('#58AC3C');
  const cBot = new THREE.Color('#34763B');
  const tmpCol = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const dist = Math.hypot(v.x, v.z);
    // Gentle arched cup along outward reach
    v.y += Math.sin(clamp(dist / 0.95, 0, 1) * Math.PI) * 0.14 - dist * dist * 0.16;
    pos.setXYZ(i, v.x, v.y, v.z);

    // Sunlit lime at outer scalloped leaf tips & upper surface, cool teal-green inside/underneath
    const tipMix = clamp((dist - 0.15) / 0.78, 0, 1);
    const heightMix = clamp((v.y + 0.14) / 0.36, 0, 1);
    const shade = clamp(tipMix * 0.62 + heightMix * 0.38, 0, 1);
    if (shade >= 0.46) {
      tmpCol.copy(cMid).lerp(cTop, smoothstep(0.46, 0.95, shade));
    } else {
      tmpCol.copy(cBot).lerp(cMid, smoothstep(0.05, 0.46, shade));
    }
    colors[i * 3 + 0] = tmpCol.r;
    colors[i * 3 + 1] = tmpCol.g;
    colors[i * 3 + 2] = tmpCol.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  _leafClusterCache.set(key, geo);
  return geo;
}

// Keep alias so RockCluster moss caps reuse smooth cloud lobe geometry
function getOrganicLeafClusterGeo(seed = 1) {
  return getCartoonCloudLobeGeo(Math.abs(Math.floor(seed)) % 3);
}

// Shared matte PBR wind material builder for instanced grass & wildflowers (zero per-frame JS loops)
function createWindToonMaterial(options = {}) {
  const uniforms = { uWindTime: { value: 0 } };
  const mat = new THREE.MeshStandardMaterial({
    roughness: 0.82,
    metalness: 0,
    ...options,
  });
  mat.userData.windUniforms = uniforms;
  mat.customProgramCacheKey = () => 'foliage-wind-std-v1';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = uniforms.uWindTime;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWindTime;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 _instPos = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          float _wPhase = _instPos.x * 0.45 + _instPos.z * 0.35;
        #else
          float _wPhase = 0.0;
        #endif
        float _hFrac = clamp(transformed.y * 2.25, 0.0, 1.5);
        float _bend = _hFrac * _hFrac;
        float _gust = sin(uWindTime * 2.15 + _wPhase) + 0.42 * cos(uWindTime * 3.35 - _wPhase * 1.25);
        transformed.x += _gust * 0.055 * _bend;
        transformed.z += sin(uWindTime * 1.7 + _wPhase * 0.85) * 0.038 * _bend;`
      );
  };
  return mat;
}

/**
 * Crisp stylized cartoon tree grounded at y = 0 with curved tapered trunk,
 * exposed roots, forked upper branches, smooth cloud-like canopy lobes, and
 * layered scalloped cartoon leaf-cluster skirts with gentle wind sway.
 * Supports variants: 'oak', 'round', 'pine'/'tall', 'sapling'/'young', plus 'birch' bark.
 */
export function StylizedTree({ variant = 'oak', height = 4.2, phaseOffset = 0, ...props }) {
  const canopyRef = useRef();

  const { trunkGeo, rootGeos, branchGeos, lobes, scallopedFans, scaleFactor, barkMat, tierMats } = useMemo(() => {
    const isTall = variant === 'pine' || variant === 'tall';
    const isYoung = variant === 'young' || variant === 'sapling';
    const isRound = variant === 'round';
    const baseHeight = isTall ? 4.8 : isYoung ? 3.2 : isRound ? 3.9 : 4.2;
    const s = height / baseHeight;

    // Curved tapered trunk rooted cleanly at y = 0
    const trunkPts = isTall
      ? [
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(0.05, 0.9, 0.03),
          new THREE.Vector3(-0.04, 1.9, -0.02),
          new THREE.Vector3(0.03, 2.95, 0.02),
        ]
      : isYoung
      ? [
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(0.05, 0.55, 0.03),
          new THREE.Vector3(-0.03, 1.15, -0.02),
          new THREE.Vector3(0.01, 1.7, 0.02),
        ]
      : [
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(0.09, 0.62, 0.05),
          new THREE.Vector3(0.03, 1.35, -0.04),
          new THREE.Vector3(-0.05, 2.08, 0.03),
        ];

    const curve = new THREE.CatmullRomCurve3(trunkPts);
    const tubeSegs = 14;
    const radialSegs = 10;
    const baseRadius = isYoung ? 0.16 : isTall ? 0.22 : 0.26;
    const tGeo = new THREE.TubeGeometry(curve, tubeSegs, baseRadius, radialSegs, false);

    // Taper trunk from flared root collar at y = 0 to slender crown neck
    const pos = tGeo.attributes.position;
    const tmp = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      const ringIdx = Math.floor(i / (radialSegs + 1));
      const v = ringIdx / tubeSegs;
      const center = curve.getPointAt(Math.min(1, v));
      tmp.fromBufferAttribute(pos, i).sub(center);
      const flare = v < 0.18 ? 1.58 - v * 2.9 : 1.04 - v * 0.64;
      tmp.multiplyScalar(flare);
      pos.setXYZ(i, center.x + tmp.x, Math.max(0, center.y + tmp.y), center.z + tmp.z);
    }
    tGeo.computeVertexNormals();

    // Curved exposed spreading roots tucked cleanly into y = 0
    const rootAngles = isYoung ? [0.4, 2.5, 4.6] : [0.25, 1.85, 3.4, 5.0];
    const rGeos = rootAngles.map((ang, idx) => {
      const len = (isYoung ? 0.36 : 0.58) + (idx % 2) * 0.08;
      const dx = Math.cos(ang);
      const dz = Math.sin(ang);
      const rCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(dx * baseRadius * 0.55, 0.22, dz * baseRadius * 0.55),
        new THREE.Vector3(dx * (baseRadius + len * 0.45), 0.09, dz * (baseRadius + len * 0.45)),
        new THREE.Vector3(dx * (baseRadius + len), -0.02, dz * (baseRadius + len)),
      ]);
      const rg = new THREE.TubeGeometry(rCurve, 7, isYoung ? 0.05 : 0.075, 6, false);
      const rPos = rg.attributes.position;
      for (let i = 0; i < rPos.count; i++) {
        const ring = Math.floor(i / 7);
        const f = ring / 7;
        const c = rCurve.getPointAt(Math.min(1, f));
        tmp.fromBufferAttribute(rPos, i).sub(c);
        tmp.multiplyScalar(1.15 - f * 0.72);
        rPos.setXYZ(i, c.x + tmp.x, Math.max(-0.02, c.y + tmp.y), c.z + tmp.z);
      }
      rg.computeVertexNormals();
      return rg;
    });

    // Forked curved branches reaching cleanly into canopy clusters
    const branchSpecs = isTall
      ? [
          [
            [0.02, 1.75, 0.01],
            [0.24, 1.95, 0.14],
            [0.52, 2.08, 0.26],
          ],
          [
            [-0.02, 2.05, -0.01],
            [-0.25, 2.25, -0.14],
            [-0.5, 2.38, -0.24],
          ],
        ]
      : isYoung
      ? [
          [
            [0.01, 1.35, 0.01],
            [0.22, 1.62, 0.12],
            [0.42, 1.85, 0.2],
          ],
          [
            [-0.01, 1.42, -0.01],
            [-0.22, 1.68, -0.1],
            [-0.4, 1.88, -0.18],
          ],
        ]
      : [
          [
            [0.02, 1.5, 0.02],
            [0.36, 1.82, 0.18],
            [0.72, 2.12, 0.3],
          ],
          [
            [-0.03, 1.64, 0.0],
            [-0.4, 1.92, 0.14],
            [-0.75, 2.18, 0.24],
          ],
          [
            [0.0, 1.7, -0.02],
            [0.12, 1.98, -0.36],
            [0.2, 2.24, -0.66],
          ],
        ];

    const bGeos = branchSpecs.map((pts) => {
      const bCurve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
      const bg = new THREE.TubeGeometry(bCurve, 8, isYoung ? 0.055 : 0.095, 6, false);
      const bPos = bg.attributes.position;
      for (let i = 0; i < bPos.count; i++) {
        const ring = Math.floor(i / 7);
        const f = ring / 8;
        const c = bCurve.getPointAt(Math.min(1, f));
        tmp.fromBufferAttribute(bPos, i).sub(c);
        tmp.multiplyScalar(1.05 - f * 0.55);
        bPos.setXYZ(i, c.x + tmp.x, c.y + tmp.y, c.z + tmp.z);
      }
      bg.computeVertexNormals();
      return bg;
    });

    // Helper to arrange radial scalloped cartoon leaf-fan skirts around a canopy tier
    const addFanRing = (target, count, y, r, scale, pitch, phase, tier) => {
      for (let i = 0; i < count; i++) {
        const yaw = (i / count) * Math.PI * 2 + phase;
        target.push({
          pos: [Math.sin(yaw) * r, y, Math.cos(yaw) * r],
          rot: [pitch, yaw, 0],
          scale: [scale * 1.05, scale, scale],
          tier,
        });
      }
    };

    const lobeList = [];
    const fanList = [];

    if (isTall) {
      // Tiered storybook cartoon pine with 4 conical scalloped leaf-cluster tiers
      lobeList.push(
        { pos: [0, 2.1, 0], s: [1.1, 0.65, 1.1], tier: 0, v: 0 },
        { pos: [0, 2.8, 0], s: [0.92, 0.62, 0.92], tier: 1, v: 1 },
        { pos: [0, 3.48, 0], s: [0.72, 0.58, 0.72], tier: 1, v: 2 },
        { pos: [0, 4.05, 0], s: [0.48, 0.56, 0.48], tier: 2, v: 0 },
        { pos: [0.02, 4.46, 0.01], s: [0.28, 0.36, 0.28], tier: 2, v: 0 }
      );
      addFanRing(fanList, 7, 1.92, 0.55, 1.18, 0.36, 0.0, 0);
      addFanRing(fanList, 6, 2.62, 0.44, 1.02, 0.34, 0.45, 1);
      addFanRing(fanList, 5, 3.3, 0.32, 0.84, 0.3, 0.2, 2);
      addFanRing(fanList, 4, 3.9, 0.16, 0.6, 0.22, 0.6, 2);
    } else if (isYoung) {
      // Young sapling with plump 2-tier cloud crown + scalloped leaf collar
      lobeList.push(
        { pos: [0, 1.88, 0], s: [0.82, 0.62, 0.82], tier: 0, v: 1 },
        { pos: [0.32, 2.02, 0.18], s: [0.56, 0.48, 0.56], tier: 1, v: 0 },
        { pos: [-0.3, 2.04, -0.16], s: [0.54, 0.46, 0.54], tier: 1, v: 2 },
        { pos: [0.02, 2.38, 0.04], s: [0.62, 0.54, 0.62], tier: 2, v: 0 }
      );
      addFanRing(fanList, 6, 1.76, 0.42, 0.88, 0.24, 0.25, 0);
      addFanRing(fanList, 5, 2.16, 0.28, 0.72, 0.16, 0.65, 2);
    } else if (isRound) {
      // Plump rounded meadow tree with soft cloud domes & lower scalloped ruff
      lobeList.push(
        { pos: [0, 2.3, 0], s: [1.18, 0.88, 1.18], tier: 1, v: 0 },
        { pos: [0.58, 2.26, 0.34], s: [0.76, 0.64, 0.76], tier: 0, v: 1 },
        { pos: [-0.58, 2.28, 0.3], s: [0.74, 0.64, 0.74], tier: 0, v: 2 },
        { pos: [0.02, 2.28, -0.62], s: [0.76, 0.64, 0.76], tier: 0, v: 1 },
        { pos: [0.28, 2.94, 0.18], s: [0.72, 0.62, 0.72], tier: 2, v: 0 },
        { pos: [-0.28, 2.92, -0.16], s: [0.7, 0.6, 0.7], tier: 2, v: 2 },
        { pos: [0, 3.2, 0.02], s: [0.74, 0.58, 0.74], tier: 2, v: 0 }
      );
      addFanRing(fanList, 8, 2.04, 0.64, 1.12, 0.24, 0.15, 0);
      addFanRing(fanList, 6, 2.58, 0.52, 0.92, 0.16, 0.55, 1);
    } else {
      // Hero storybook oak matching reference diorama: lush 3-tier cloud domes + scalloped leaf skirts
      lobeList.push(
        // Base shadow dome & wide outer shoulder lobes
        { pos: [0, 2.25, 0], s: [1.24, 0.74, 1.24], tier: 0, v: 0 },
        { pos: [0.78, 2.2, 0.42], s: [0.8, 0.6, 0.8], tier: 0, v: 1 },
        { pos: [-0.78, 2.22, 0.36], s: [0.78, 0.6, 0.78], tier: 0, v: 2 },
        { pos: [0.46, 2.22, -0.72], s: [0.78, 0.6, 0.78], tier: 0, v: 1 },
        { pos: [-0.52, 2.2, -0.68], s: [0.78, 0.6, 0.78], tier: 0, v: 2 },
        { pos: [0.0, 2.26, 0.82], s: [0.78, 0.6, 0.78], tier: 0, v: 0 },
        // Mid emerald cloud tier
        { pos: [0, 2.74, 0], s: [1.1, 0.78, 1.1], tier: 1, v: 0 },
        { pos: [0.68, 2.72, 0.14], s: [0.74, 0.58, 0.74], tier: 1, v: 1 },
        { pos: [-0.66, 2.7, 0.1], s: [0.74, 0.58, 0.74], tier: 1, v: 2 },
        { pos: [0.06, 2.7, -0.64], s: [0.72, 0.58, 0.72], tier: 1, v: 1 },
        { pos: [-0.08, 2.74, 0.64], s: [0.7, 0.56, 0.7], tier: 1, v: 2 },
        // Sunlit lime upper crown domes
        { pos: [0.34, 3.24, 0.22], s: [0.68, 0.56, 0.68], tier: 2, v: 0 },
        { pos: [-0.34, 3.22, -0.14], s: [0.66, 0.54, 0.66], tier: 2, v: 1 },
        { pos: [0.02, 3.48, 0.04], s: [0.72, 0.58, 0.72], tier: 2, v: 0 }
      );
      addFanRing(fanList, 9, 2.02, 0.78, 1.2, 0.25, 0.1, 0);
      addFanRing(fanList, 7, 2.54, 0.58, 1.0, 0.18, 0.52, 1);
      addFanRing(fanList, 5, 3.08, 0.34, 0.78, 0.1, 0.28, 2);
    }

    const barkTex = getWoodPlankTexture('bark', 1, 2);
    const barkBump = getWoodBumpTexture('bark', 1, 2);
    const leafTex = getCartoonFoliageTexture();

    const bMat = new THREE.MeshStandardMaterial({
      color: variant === 'birch' ? '#F7EFE4' : '#FFFFFF',
      map: barkTex,
      bumpMap: barkBump,
      bumpScale: 0.035,
      roughness: 0.86,
      metalness: 0,
    });

    // 3 shared clean cartoon foliage materials (lower teal-shadow, mid emerald, sunlit crown)
    const tMats = [
      new THREE.MeshStandardMaterial({
        color: '#D5EADC',
        map: leafTex,
        roughness: 0.84,
        metalness: 0,
        vertexColors: true,
      }),
      new THREE.MeshStandardMaterial({
        color: '#ECF8E8',
        map: leafTex,
        roughness: 0.83,
        metalness: 0,
        vertexColors: true,
      }),
      new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        map: leafTex,
        roughness: 0.82,
        metalness: 0,
        vertexColors: true,
      }),
    ];

    return {
      trunkGeo: tGeo,
      rootGeos: rGeos,
      branchGeos: bGeos,
      lobes: lobeList,
      scallopedFans: fanList,
      scaleFactor: s,
      barkMat: bMat,
      tierMats: tMats,
    };
  }, [variant, height]);

  useFrame(({ clock }) => {
    if (canopyRef.current) {
      const t = clock.elapsedTime * 1.15 + phaseOffset;
      canopyRef.current.rotation.z = Math.sin(t) * 0.025;
      canopyRef.current.rotation.x = Math.cos(t * 0.85) * 0.017;
    }
  });

  return (
    <group {...props}>
      <group scale={scaleFactor}>
        {/* Curved tapered bark trunk grounded at y = 0 */}
        <mesh geometry={trunkGeo} material={barkMat} castShadow receiveShadow />

        {/* Exposed spreading roots grounded at y = 0 */}
        {rootGeos.map((rg, idx) => (
          <mesh key={`rt-${idx}`} geometry={rg} material={barkMat} castShadow receiveShadow />
        ))}

        {/* Forked curved upper branches */}
        {branchGeos.map((bg, idx) => (
          <mesh key={`br-${idx}`} geometry={bg} material={barkMat} castShadow receiveShadow />
        ))}

        {/* Layered smooth cloud lobes + crisp scalloped cartoon leaf-cluster skirts */}
        <group ref={canopyRef}>
          {lobes.map((l, idx) => (
            <mesh
              key={`lb-${idx}`}
              geometry={getCartoonCloudLobeGeo(l.v)}
              material={tierMats[l.tier]}
              position={l.pos}
              scale={l.s}
              rotation={[0, idx * 0.85, 0]}
              castShadow
              receiveShadow
            />
          ))}
          {scallopedFans.map((f, idx) => (
            <mesh
              key={`fn-${idx}`}
              geometry={getScallopedLeafFanGeo()}
              material={tierMats[f.tier]}
              position={f.pos}
              rotation={f.rot}
              scale={f.scale}
              castShadow
              receiveShadow
            />
          ))}
        </group>
      </group>
    </group>
  );
}

/**
 * Crisp stylized cartoon bush grounded at y = 0, built from smooth rounded cloud lobes
 * wrapped in overlapping scalloped leaf-cluster fans, with optional red & gold berries.
 */
export function BushCluster({ phaseOffset = 0, berries = true, ...props }) {
  const bushRef = useRef();

  const { lobes, fans, berryDots, tierMats } = useMemo(() => {
    const lobeList = [
      { pos: [0, 0.32, 0], s: [0.46, 0.38, 0.46], tier: 1, v: 0 },
      { pos: [0.28, 0.24, 0.16], s: [0.34, 0.28, 0.34], tier: 0, v: 1 },
      { pos: [-0.28, 0.25, 0.18], s: [0.34, 0.28, 0.34], tier: 0, v: 2 },
      { pos: [0.04, 0.26, -0.28], s: [0.34, 0.28, 0.34], tier: 0, v: 1 },
      { pos: [0.14, 0.46, 0.08], s: [0.31, 0.27, 0.31], tier: 2, v: 0 },
      { pos: [-0.14, 0.45, -0.06], s: [0.3, 0.26, 0.3], tier: 2, v: 2 },
    ];

    const fanList = [];
    for (let i = 0; i < 7; i++) {
      const yaw = (i / 7) * Math.PI * 2 + 0.15;
      fanList.push({
        pos: [Math.sin(yaw) * 0.26, 0.18, Math.cos(yaw) * 0.26],
        rot: [0.18, yaw, 0],
        scale: [0.56, 0.52, 0.56],
        tier: 0,
      });
    }
    for (let i = 0; i < 5; i++) {
      const yaw = (i / 5) * Math.PI * 2 + 0.52;
      fanList.push({
        pos: [Math.sin(yaw) * 0.16, 0.38, Math.cos(yaw) * 0.16],
        rot: [-0.08, yaw, 0],
        scale: [0.46, 0.44, 0.46],
        tier: 2,
      });
    }

    const dotList = berries
      ? [
          { p: [0.42, 0.32, 0.34], col: '#E8453C' },
          { p: [0.47, 0.27, 0.29], col: '#E8453C' },
          { p: [0.36, 0.36, 0.39], col: '#F5BA36' },
          { p: [-0.38, 0.31, 0.35], col: '#E8453C' },
          { p: [-0.33, 0.36, 0.4], col: '#F5BA36' },
          { p: [0.12, 0.58, 0.24], col: '#E8453C' },
          { p: [0.18, 0.55, 0.29], col: '#E8453C' },
          { p: [-0.2, 0.56, -0.16], col: '#F5BA36' },
          { p: [-0.26, 0.52, -0.11], col: '#E8453C' },
          { p: [0.12, 0.32, -0.48], col: '#E8453C' },
          { p: [0.06, 0.36, -0.52], col: '#F5BA36' },
          { p: [0.44, 0.38, -0.05], col: '#F5BA36' },
        ]
      : [];

    const leafTex = getCartoonFoliageTexture();
    const tMats = [
      new THREE.MeshStandardMaterial({
        color: '#D6ECDC',
        map: leafTex,
        roughness: 0.84,
        metalness: 0,
        vertexColors: true,
      }),
      new THREE.MeshStandardMaterial({
        color: '#EDF9E8',
        map: leafTex,
        roughness: 0.83,
        metalness: 0,
        vertexColors: true,
      }),
      new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        map: leafTex,
        roughness: 0.82,
        metalness: 0,
        vertexColors: true,
      }),
    ];

    return { lobes: lobeList, fans: fanList, berryDots: dotList, tierMats: tMats };
  }, [berries]);

  useFrame(({ clock }) => {
    if (bushRef.current) {
      const t = clock.elapsedTime * 1.5 + phaseOffset;
      bushRef.current.rotation.z = Math.sin(t) * 0.032;
      bushRef.current.rotation.x = Math.cos(t * 0.9) * 0.022;
    }
  });

  return (
    <group {...props}>
      <group ref={bushRef}>
        {lobes.map((l, idx) => (
          <mesh
            key={`bl-${idx}`}
            geometry={getCartoonCloudLobeGeo(l.v)}
            material={tierMats[l.tier]}
            position={l.pos}
            scale={l.s}
            rotation={[0, idx * 1.1, 0]}
            castShadow
            receiveShadow
          />
        ))}
        {fans.map((f, idx) => (
          <mesh
            key={`bf-${idx}`}
            geometry={getScallopedLeafFanGeo()}
            material={tierMats[f.tier]}
            position={f.pos}
            rotation={f.rot}
            scale={f.scale}
            castShadow
            receiveShadow
          />
        ))}
        {berryDots.map((b, idx) => (
          <mesh key={`b-${idx}`} position={b.p} castShadow>
            <sphereGeometry args={[0.042, 8, 6]} />
            <meshStandardMaterial color={b.col} emissive={b.col} emissiveIntensity={0.08} roughness={0.62} metalness={0} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/**
 * Radial arched stylized cartoon fern cluster grounded at y = 0 with scalloped pinnae
 * fronds (#34763B -> #58AC3C -> #92DD5B) and gentle wind sway.
 */
export function FernCluster({ phaseOffset = 0, fronds = 7, ...props }) {
  const fernRef = useRef();

  const { frondGeo, frondAngles, mat } = useMemo(() => {
    // Build arched cartoon fern frond with alternating scalloped pinnae leaflets
    const segs = 14;
    const positions = [];
    const colors = [];
    const uvs = [];
    const indices = [];
    const cBase = new THREE.Color('#34763B');
    const cMid = new THREE.Color('#58AC3C');
    const cTip = new THREE.Color('#92DD5B');
    const tmp = new THREE.Color();

    for (let i = 0; i <= segs; i++) {
      const f = i / segs;
      const z = f * 0.68;
      // Graceful outward storybook arch
      const y = 0.38 * Math.sin(f * Math.PI * 0.74) + f * 0.04;
      // Scalloped cartoon leaflet serration along the frond silhouette
      const envelope = Math.sin(Math.pow(f, 0.68) * Math.PI) * (1 - 0.14 * f);
      const scallop = 0.55 + 0.45 * Math.abs(Math.sin(f * Math.PI * 6.5));
      const halfW = i === 0 ? 0.014 : 0.17 * envelope * scallop;
      const vLift = halfW * 0.28;

      if (f < 0.5) {
        tmp.copy(cBase).lerp(cMid, f * 2);
      } else {
        tmp.copy(cMid).lerp(cTip, (f - 0.5) * 2);
      }
      positions.push(-halfW, y + vLift, z, 0, y, z, halfW, y + vLift, z);
      uvs.push(0, f, 0.5, f, 1, f);
      for (let k = 0; k < 3; k++) colors.push(tmp.r, tmp.g, tmp.b);

      if (i < segs) {
        const r0 = i * 3;
        const r1 = (i + 1) * 3;
        indices.push(r0, r0 + 1, r1 + 1, r0, r1 + 1, r1);
        indices.push(r0 + 1, r0 + 2, r1 + 2, r0 + 1, r1 + 2, r1 + 1);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const list = [];
    for (let i = 0; i < fronds; i++) {
      const yaw = (i / fronds) * Math.PI * 2 + (i % 2) * 0.2;
      const pitch = i % 2 === 0 ? -0.05 : 0.18;
      const sc = i % 2 === 0 ? 1.0 : 0.82;
      list.push({ yaw, pitch, sc });
    }

    const material = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      map: getCartoonFoliageTexture(),
      roughness: 0.82,
      metalness: 0,
      vertexColors: true,
      side: THREE.DoubleSide,
    });

    return { frondGeo: geo, frondAngles: list, mat: material };
  }, [fronds]);

  useFrame(({ clock }) => {
    if (fernRef.current) {
      const t = clock.elapsedTime * 1.7 + phaseOffset;
      fernRef.current.rotation.z = Math.sin(t) * 0.04;
      fernRef.current.rotation.x = Math.cos(t * 0.85) * 0.03;
    }
  });

  return (
    <group {...props}>
      <group ref={fernRef}>
        {frondAngles.map((f, idx) => (
          <mesh
            key={idx}
            geometry={frondGeo}
            material={mat}
            rotation={[f.pitch, f.yaw, 0]}
            scale={f.sc}
            castShadow
            receiveShadow
          />
        ))}
      </group>
    </group>
  );
}

/**
 * High-count instanced curved multi-blade grass tufts swaying smoothly via toon wind shader
 * (zero per-frame JS allocations or matrix loops).
 * Supports radial patch mode OR explicit terrain-grounded `instances` array.
 */
export function SwayingGrassPatch({ count = 60, radius = 3.5, seed = 1, instances = null, ...props }) {
  const meshRef = useRef();

  // Single 5-blade gracefully curved tapered grass tuft geometry rooted cleanly at y = 0
  const tuftGeo = useMemo(() => {
    const positions = [];
    const colors = [];
    const indices = [];

    const cRoot = new THREE.Color('#346B26');
    const cMid = new THREE.Color('#63B544');
    const cTip = new THREE.Color('#9FE562');
    const tmp = new THREE.Color();

    const blades = [
      { ox: 0.0, oz: 0.0, rotY: 0.1, lean: 0.075, h: 0.42, w: 0.068 },
      { ox: 0.035, oz: 0.02, rotY: 1.4, lean: 0.125, h: 0.35, w: 0.056 },
      { ox: -0.032, oz: 0.015, rotY: 2.7, lean: 0.115, h: 0.33, w: 0.054 },
      { ox: 0.015, oz: -0.032, rotY: 4.0, lean: 0.135, h: 0.31, w: 0.052 },
      { ox: -0.022, oz: -0.025, rotY: 5.2, lean: 0.1, h: 0.27, w: 0.048 },
    ];

    let vBase = 0;
    for (const b of blades) {
      const cosR = Math.cos(b.rotY);
      const sinR = Math.sin(b.rotY);
      const segs = 4;

      for (let s = 0; s <= segs; s++) {
        const f = s / segs;
        const y = f * b.h * (1 - 0.12 * f * f);
        const halfW = b.w * 0.5 * (1 - f * 0.94);
        const forward = f * f * b.lean;

        if (f < 0.5) {
          tmp.copy(cRoot).lerp(cMid, f * 2);
        } else {
          tmp.copy(cMid).lerp(cTip, (f - 0.5) * 2);
        }

        const lx0 = -halfW;
        const lx1 = halfW;
        const lz = forward;

        positions.push(
          b.ox + lx0 * cosR - lz * sinR,
          y,
          b.oz + lx0 * sinR + lz * cosR,
          b.ox + lx1 * cosR - lz * sinR,
          y,
          b.oz + lx1 * sinR + lz * cosR
        );
        colors.push(tmp.r, tmp.g, tmp.b, tmp.r, tmp.g, tmp.b);

        if (s < segs) {
          const r0 = vBase + s * 2;
          const r1 = vBase + (s + 1) * 2;
          indices.push(r0, r0 + 1, r1, r0 + 1, r1 + 1, r1);
        }
      }
      vBase += (segs + 1) * 2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }, []);

  const windMat = useMemo(
    () =>
      createWindToonMaterial({
        vertexColors: true,
        side: THREE.DoubleSide,
      }),
    []
  );

  const effectiveCount = instances ? instances.length : count;

  const instanceData = useMemo(() => {
    if (instances) return instances;
    const rng = createRng(seed);
    const list = new Array(count);
    for (let i = 0; i < count; i++) {
      const r = Math.sqrt(rng()) * radius;
      const a = rng() * Math.PI * 2;
      list[i] = {
        x: Math.cos(a) * r,
        y: 0,
        z: Math.sin(a) * r,
        scale: 0.78 + rng() * 0.58,
        rotY: rng() * Math.PI * 2,
      };
    }
    return list;
  }, [instances, count, radius, seed]);

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    for (let i = 0; i < instanceData.length; i++) {
      const it = instanceData[i];
      _dummy.position.set(it.x, it.y, it.z);
      _dummy.rotation.set(0, it.rotY, 0);
      _dummy.scale.setScalar(it.scale);
      _dummy.updateMatrix();
      mesh.setMatrixAt(i, _dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, [instanceData]);

  useFrame(({ clock }) => {
    windMat.userData.windUniforms.uWindTime.value = clock.elapsedTime + seed * 0.37;
  });

  if (effectiveCount === 0) return null;

  return (
    <group {...props}>
      <instancedMesh
        key={effectiveCount}
        ref={meshRef}
        args={[tuftGeo, windMat, effectiveCount]}
        frustumCulled={false}
        castShadow={false}
        receiveShadow
      />
    </group>
  );
}

// Merge multiple BufferGeometries cleanly into one (all attributes must match)
function mergeSimpleGeometries(geos) {
  let totalVerts = 0;
  let totalIdx = 0;
  for (const g of geos) {
    totalVerts += g.attributes.position.count;
    totalIdx += g.index ? g.index.count : g.attributes.position.count;
  }
  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const indices = new Uint32Array(totalIdx);

  let vOffset = 0;
  let iOffset = 0;
  for (const g of geos) {
    const p = g.attributes.position.array;
    const n = g.attributes.normal.array;
    positions.set(p, vOffset * 3);
    normals.set(n, vOffset * 3);
    const vCount = g.attributes.position.count;
    if (g.index) {
      const idx = g.index.array;
      for (let i = 0; i < idx.length; i++) indices[iOffset + i] = idx[i] + vOffset;
      iOffset += idx.length;
    } else {
      for (let i = 0; i < vCount; i++) indices[iOffset + i] = vOffset + i;
      iOffset += vCount;
    }
    vOffset += vCount;
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  out.setIndex(new THREE.BufferAttribute(indices, 1));
  return out;
}

const FLOWER_PALETTE = ['#FFFDF5', '#FFD64D', '#6BC4FF', '#FF6458', '#B584FF'];

/**
 * Instanced multi-petal 3D wildflowers (stems + basal leaves, golden centers, and 5-petal blossoms)
 * in white, yellow, blue, red, and violet, grounded at y = 0 and swaying via toon wind shader.
 */
export function WildflowerCluster({ count = 10, spread = 1.2, seed = 1, instances = null, ...props }) {
  const stemRef = useRef();
  const centerRef = useRef();
  const petalRef = useRef();

  const { stemGeo, centerGeo, petalGeo, stemMat, centerMat, petalMat } = useMemo(() => {
    // 1. Stem + 2 basal leaves grounded at y = 0 up to blossom head at y = 0.22
    const sCyl = new THREE.CylinderGeometry(0.011, 0.016, 0.22, 5);
    sCyl.translate(0, 0.11, 0);

    const leafA = new THREE.SphereGeometry(0.032, 6, 4);
    leafA.scale(1.45, 0.35, 0.68);
    leafA.rotateZ(-0.62);
    leafA.translate(0.036, 0.032, 0);

    const leafB = new THREE.SphereGeometry(0.032, 6, 4);
    leafB.scale(1.45, 0.35, 0.68);
    leafB.rotateZ(0.62);
    leafB.translate(-0.036, 0.032, 0);

    const mergedStem = mergeSimpleGeometries([sCyl, leafA, leafB]);

    // 2. Golden pollen center at y = 0.225
    const cGeo = new THREE.SphereGeometry(0.031, 7, 5);
    cGeo.scale(1, 0.72, 1);
    cGeo.translate(0, 0.225, 0);

    // 3. 5-petal 3D blossom ring cupped gently around y = 0.225
    const petalParts = [];
    for (let p = 0; p < 5; p++) {
      const ang = (p / 5) * Math.PI * 2;
      const pg = new THREE.SphereGeometry(0.03, 6, 5);
      pg.scale(1.18, 0.36, 0.85);
      pg.rotateZ(0.24);
      pg.rotateY(-ang);
      pg.translate(Math.cos(ang) * 0.048, 0.228, Math.sin(ang) * 0.048);
      petalParts.push(pg);
    }
    const mergedPetals = mergeSimpleGeometries(petalParts);

    return {
      stemGeo: mergedStem,
      centerGeo: cGeo,
      petalGeo: mergedPetals,
      stemMat: createWindToonMaterial({ color: '#4E9A38' }),
      centerMat: createWindToonMaterial({ color: '#F5A623' }),
      petalMat: createWindToonMaterial({ color: '#FFFFFF' }),
    };
  }, []);

  const effectiveCount = instances ? instances.length : count;

  const instanceData = useMemo(() => {
    if (instances) return instances;
    const rng = createRng(seed + 17);
    const list = new Array(count);
    for (let i = 0; i < count; i++) {
      const r = Math.sqrt(rng()) * spread;
      const a = rng() * Math.PI * 2;
      list[i] = {
        x: Math.cos(a) * r,
        y: 0,
        z: Math.sin(a) * r,
        scale: 0.82 + rng() * 0.52,
        rotY: rng() * Math.PI * 2,
        tiltX: (rng() - 0.5) * 0.22,
        tiltZ: (rng() - 0.5) * 0.22,
        colorIdx: Math.floor(rng() * FLOWER_PALETTE.length),
      };
    }
    return list;
  }, [instances, count, spread, seed]);

  useLayoutEffect(() => {
    const sMesh = stemRef.current;
    const cMesh = centerRef.current;
    const pMesh = petalRef.current;
    if (!sMesh || !cMesh || !pMesh) return;

    for (let i = 0; i < instanceData.length; i++) {
      const it = instanceData[i];
      _dummy.position.set(it.x, it.y, it.z);
      _dummy.rotation.set(it.tiltX || 0, it.rotY || 0, it.tiltZ || 0);
      _dummy.scale.setScalar(it.scale || 1);
      _dummy.updateMatrix();
      sMesh.setMatrixAt(i, _dummy.matrix);
      cMesh.setMatrixAt(i, _dummy.matrix);
      pMesh.setMatrixAt(i, _dummy.matrix);

      _color.set(FLOWER_PALETTE[it.colorIdx % FLOWER_PALETTE.length]);
      pMesh.setColorAt(i, _color);
    }
    sMesh.instanceMatrix.needsUpdate = true;
    cMesh.instanceMatrix.needsUpdate = true;
    pMesh.instanceMatrix.needsUpdate = true;
    if (pMesh.instanceColor) pMesh.instanceColor.needsUpdate = true;
  }, [instanceData]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime + seed * 0.51;
    stemMat.userData.windUniforms.uWindTime.value = t;
    centerMat.userData.windUniforms.uWindTime.value = t;
    petalMat.userData.windUniforms.uWindTime.value = t;
  });

  if (effectiveCount === 0) return null;

  return (
    <group {...props}>
      <instancedMesh
        key={`st-${effectiveCount}`}
        ref={stemRef}
        args={[stemGeo, stemMat, effectiveCount]}
        frustumCulled={false}
        castShadow={false}
        receiveShadow
      />
      <instancedMesh
        key={`ct-${effectiveCount}`}
        ref={centerRef}
        args={[centerGeo, centerMat, effectiveCount]}
        frustumCulled={false}
        castShadow={false}
        receiveShadow
      />
      <instancedMesh
        key={`pt-${effectiveCount}`}
        ref={petalRef}
        args={[petalGeo, petalMat, effectiveCount]}
        frustumCulled={false}
        castShadow={false}
        receiveShadow
      />
    </group>
  );
}

/**
 * Recessed bevelled warm sandstone cobblestones resting on a warm packed-earth path bed.
 * Set followTerrain={true} to project the path bed and every cobblestone onto getTerrainElevation(x, z).y.
 */
export function CobblestonePath({
  points = [
    [0, 0, 0],
    [0, 0, 4],
  ],
  width = 1.3,
  followTerrain = false,
  ...props
}) {
  const { bedGeo, cobbleGeo, stones, mats } = useMemo(() => {
    if (!points || points.length < 2) {
      return { bedGeo: null, cobbleGeo: null, stones: [], mats: null };
    }
    const vecs = points.map(([x, y = 0, z]) => new THREE.Vector3(x, y, z));
    const curve =
      vecs.length >= 3
        ? new THREE.CatmullRomCurve3(vecs, false, 'catmullrom', 0.35)
        : new THREE.LineCurve3(vecs[0], vecs[1]);

    const totalLen = Math.max(0.4, curve.getLength());
    const sampleGroundY = (x, z, fallbackY) => (followTerrain ? getTerrainElevation(x, z).y : fallbackY);

    // 1. Packed-earth trail bed ribbon following terrain elevation cleanly
    const bedSegs = Math.max(16, Math.floor(totalLen * 6));
    const bPos = [];
    const bUvs = [];
    const bCol = [];
    const bIdx = [];
    const cCenter = new THREE.Color('#DFC295');
    const cShoulder = new THREE.Color('#C4A373');
    const cOuter = new THREE.Color('#8A8556');
    const halfBed = width * 0.64;

    for (let i = 0; i <= bedSegs; i++) {
      const u = i / bedSegs;
      const pt = curve.getPointAt(u);
      const tan = curve.getTangentAt(u).normalize();
      const px = -tan.z;
      const pz = tan.x;

      const cols = [
        { lat: -halfBed, dy: -0.008, c: cOuter },
        { lat: -halfBed * 0.66, dy: 0.014, c: cShoulder },
        { lat: 0, dy: 0.018, c: cCenter },
        { lat: halfBed * 0.66, dy: 0.014, c: cShoulder },
        { lat: halfBed, dy: -0.008, c: cOuter },
      ];
      for (let k = 0; k < cols.length; k++) {
        const col = cols[k];
        const wx = pt.x + px * col.lat;
        const wz = pt.z + pz * col.lat;
        const wy = sampleGroundY(wx, wz, pt.y) + col.dy;
        bPos.push(wx, wy, wz);
        bUvs.push(k / 4, u * totalLen * 0.4);
        bCol.push(col.c.r, col.c.g, col.c.b);
      }
      if (i < bedSegs) {
        const r0 = i * 5;
        const r1 = (i + 1) * 5;
        for (let k = 0; k < 4; k++) {
          bIdx.push(r0 + k, r1 + k, r0 + k + 1, r0 + k + 1, r1 + k, r1 + k + 1);
        }
      }
    }

    const dirtBedGeo = new THREE.BufferGeometry();
    dirtBedGeo.setAttribute('position', new THREE.Float32BufferAttribute(bPos, 3));
    dirtBedGeo.setAttribute('uv', new THREE.Float32BufferAttribute(bUvs, 2));
    dirtBedGeo.setAttribute('color', new THREE.Float32BufferAttribute(bCol, 3));
    dirtBedGeo.setIndex(bIdx);
    dirtBedGeo.computeVertexNormals();

    // 2. Bevelled organic sandstone cobblestone slab geometry
    const stoneShape = new THREE.Shape();
    const verts = 7;
    for (let v = 0; v < verts; v++) {
      const a = (v / verts) * Math.PI * 2;
      const rad = 0.85 + 0.14 * Math.sin(v * 2.7 + 0.5);
      const sx = Math.cos(a) * rad;
      const sy = Math.sin(a) * rad;
      if (v === 0) stoneShape.moveTo(sx, sy);
      else stoneShape.lineTo(sx, sy);
    }
    stoneShape.closePath();

    const cGeo = new THREE.ExtrudeGeometry(stoneShape, {
      depth: 0.55,
      bevelEnabled: true,
      bevelThickness: 0.22,
      bevelSize: 0.16,
      bevelSegments: 2,
    });
    cGeo.rotateX(-Math.PI / 2);
    cGeo.translate(0, -0.25, 0);
    cGeo.computeVertexNormals();

    // 3. Cobblestone placements recessed into packed-earth bed
    const step = 0.42;
    const rows = Math.max(2, Math.floor(totalLen / step));
    const rng = createRng(Math.round(totalLen * 100 + width * 50));
    // Bright warm sandstone tints over mossy stone texture
    const stoneTints = ['#FFF8EB', '#F7E9D2', '#F0E0C6', '#FAF1E0'];

    const list = [];
    for (let r = 0; r <= rows; r++) {
      const u = r / rows;
      const pt = curve.getPointAt(u);
      const tan = curve.getTangentAt(u).normalize();
      const perpX = -tan.z;
      const perpZ = tan.x;

      const stonesInRow = r % 2 === 0 ? 2 : 3;
      for (let c = 0; c < stonesInRow; c++) {
        const laneFrac = stonesInRow === 2 ? (c === 0 ? -0.26 : 0.26) : (c - 1) * 0.33;
        const jitterLat = (rng() - 0.5) * 0.1;
        const jitterAlong = (rng() - 0.5) * 0.08;
        const lat = (laneFrac + jitterLat) * width;

        const sx = pt.x + perpX * lat + tan.x * jitterAlong;
        const sz = pt.z + perpZ * lat + tan.z * jitterAlong;
        const sy = sampleGroundY(sx, sz, pt.y) + 0.022 + rng() * 0.008;

        const baseRadius = (width / stonesInRow) * (0.4 + rng() * 0.13);
        const scaleX = baseRadius * (0.88 + rng() * 0.28);
        const scaleZ = baseRadius * (0.84 + rng() * 0.3);
        const rotY = rng() * Math.PI * 2;
        const matIdx = Math.floor(rng() * stoneTints.length);
        const hasMoss = rng() > 0.72;

        list.push({
          pos: [sx, sy, sz],
          scale: [scaleX, 0.04, scaleZ],
          rotY,
          matIdx,
          hasMoss,
        });
      }
    }

    const stoneTex = getMossyStoneTexture('mossy', 1, 1);
    const stoneBump = getStoneBumpTexture(1, 1);
    const earthTex = getEarthStrataTexture(2, 2);
    const leafTex = getCartoonFoliageTexture();

    const stoneMats = stoneTints.map(
      (tint) =>
        new THREE.MeshStandardMaterial({
          color: tint,
          map: stoneTex,
          bumpMap: stoneBump,
          bumpScale: 0.032,
          roughness: 0.85,
          metalness: 0,
        })
    );

    return {
      bedGeo: dirtBedGeo,
      cobbleGeo: cGeo,
      stones: list,
      mats: {
        stoneMats,
        bedMat: new THREE.MeshStandardMaterial({
          color: '#FFFFFF',
          map: earthTex,
          roughness: 0.88,
          metalness: 0,
          vertexColors: true,
        }),
        mossMat: new THREE.MeshStandardMaterial({
          color: '#92DD5B',
          map: leafTex,
          roughness: 0.84,
          metalness: 0,
        }),
      },
    };
  }, [points, width, followTerrain]);

  if (!bedGeo) return null;

  return (
    <group {...props}>
      {/* Warm packed-earth path bed */}
      <mesh geometry={bedGeo} material={mats.bedMat} receiveShadow />

      {/* Recessed bevelled warm sandstone cobblestones */}
      {stones.map((st, idx) => (
        <group key={idx} position={st.pos} rotation={[0, st.rotY, 0]}>
          <mesh
            geometry={cobbleGeo}
            material={mats.stoneMats[st.matIdx]}
            scale={st.scale}
            receiveShadow
            castShadow
          />
          {st.hasMoss && (
            <mesh
              position={[st.scale[0] * 0.42, 0.014, st.scale[2] * 0.24]}
              scale={[st.scale[0] * 0.42, 0.022, st.scale[2] * 0.42]}
              material={mats.mossMat}
              receiveShadow
            >
              <dodecahedronGeometry args={[0.7, 0]} />
            </mesh>
          )}
        </group>
      ))}
    </group>
  );
}

/**
 * All 5 continuous winding island routes connecting Central Campfire (0, 0, 0.5)
 * to CropFarm, ChickenFarm (across the mossy ford), RuneShrine, LookoutTower,
 * and FishingPier (via WoodenFootbridge), projected onto getTerrainElevation(x, z).y.
 */
export function IslandConnectedPaths({ ...props }) {
  const routes = useMemo(
    () => [
      // 1. Campfire <-> West Valley Crop Farm (-14.2, 0, 3.2)
      {
        width: 1.32,
        points: [
          [-1.8, 0, 1.0],
          [-5.6, 0, 1.8],
          [-9.8, 0, 3.0],
        ],
      },
      // 2a. Campfire -> West Bank of Stepping-Stone Ford (6.2, 1.8)
      {
        width: 1.26,
        points: [
          [1.8, 0, 0.8],
          [3.6, 0, 1.2],
          [5.2, 0, 1.6],
        ],
      },
      // 2b. East Bank of Stepping-Stone Ford -> East Orchard Chicken Farm (14.2, 0, 2.8)
      {
        width: 1.26,
        points: [
          [7.2, 0, 2.0],
          [9.2, 0, 2.4],
          [10.6, 0, 2.6],
        ],
      },
      // 3. Campfire <-> NW Sacred Grove Rune Shrine (-13.0, 0.7, -12.5)
      {
        width: 1.28,
        points: [
          [-1.6, 0, -1.0],
          [-5.2, 0, -4.6],
          [-8.8, 0, -8.2],
          [-10.8, 0, -10.2],
        ],
      },
      // 4. Campfire <-> NE High Ridge Lookout Tower (13.2, 2.6, -13.0)
      {
        width: 1.28,
        points: [
          [1.5, 0, -1.0],
          [4.8, 0, -4.4],
          [8.2, 0, -7.8],
          [10.6, 0, -10.4],
        ],
      },
      // 5a. Campfire -> WoodenFootbridge West Approach
      {
        width: 1.24,
        points: [
          [0.8, 0, 2.2],
          [1.4, 0, 5.2],
          [2.2, 0, 8.0],
        ],
      },
      // 5b. WoodenFootbridge East Exit -> South Cove Fishing Pier (8.2, 0, 14.8)
      {
        width: 1.24,
        points: [
          [5.0, 0, 8.8],
          [6.4, 0, 9.6],
          [7.5, 0, 10.4],
        ],
      },
    ],
    []
  );

  return (
    <group {...props}>
      {routes.map((route, idx) => (
        <CobblestonePath key={idx} points={route.points} width={route.width} followTerrain />
      ))}
    </group>
  );
}

/**
 * Sculpted low-poly mossy boulders grounded cleanly at y = 0
 * with mossy stone texture, bump map, and green moss top caps.
 */
export function RockCluster({ variant = 0, ...props }) {
  const { rocks, stoneMat, mossMat } = useMemo(() => {
    const v = Math.abs(Math.floor(variant)) % 3;
    let list;
    if (v === 1) {
      list = [
        { pos: [0, 0.4, 0], scale: [0.78, 0.56, 0.68], rot: [0.1, 0.4, 0.05], tint: '#E2E5DC', moss: true },
        { pos: [0.68, 0.24, 0.28], scale: [0.46, 0.34, 0.42], rot: [0.2, 1.1, -0.1], tint: '#CFD4CA', moss: true },
        { pos: [-0.55, 0.17, -0.3], scale: [0.35, 0.25, 0.32], rot: [-0.1, 0.8, 0.15], tint: '#BCC2B8', moss: false },
      ];
    } else if (v === 2) {
      list = [
        { pos: [-0.15, 0.46, 0], scale: [0.68, 0.65, 0.62], rot: [0.05, 1.2, -0.08], tint: '#DCE0D6', moss: true },
        { pos: [0.55, 0.29, -0.15], scale: [0.52, 0.4, 0.48], rot: [-0.15, 0.3, 0.1], tint: '#E4E7DE', moss: true },
        { pos: [-0.62, 0.15, 0.42], scale: [0.32, 0.22, 0.28], rot: [0.1, 2.0, 0], tint: '#C4C9BF', moss: false },
        { pos: [0.15, 0.14, 0.55], scale: [0.28, 0.2, 0.26], rot: [0, 0.5, 0.1], tint: '#CFD4CA', moss: false },
      ];
    } else {
      list = [
        { pos: [0, 0.37, 0], scale: [0.85, 0.52, 0.72], rot: [0.08, 0.25, -0.05], tint: '#E2E5DC', moss: true },
        { pos: [-0.65, 0.23, 0.25], scale: [0.44, 0.32, 0.4], rot: [0.15, 0.9, 0.1], tint: '#CFD4CA', moss: true },
        { pos: [0.58, 0.17, -0.25], scale: [0.36, 0.24, 0.34], rot: [-0.1, 1.5, -0.1], tint: '#BCC2B8', moss: false },
      ];
    }

    const sMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      map: getMossyStoneTexture('mossy', 1, 1),
      bumpMap: getStoneBumpTexture(1, 1),
      bumpScale: 0.05,
      roughness: 0.86,
      metalness: 0,
      flatShading: true,
    });
    const mMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      map: getCartoonFoliageTexture(),
      roughness: 0.84,
      metalness: 0,
      vertexColors: true,
    });

    return { rocks: list, stoneMat: sMat, mossMat: mMat };
  }, [variant]);

  return (
    <group {...props}>
      {rocks.map((r, idx) => (
        <group key={idx} position={r.pos} rotation={r.rot}>
          <mesh scale={r.scale} castShadow receiveShadow>
            <dodecahedronGeometry args={[0.78, 0]} />
            <meshStandardMaterial
              color="#FFFFFF"
              map={stoneMat.map}
              bumpMap={stoneMat.bumpMap}
              bumpScale={0.05}
              roughness={0.86}
              metalness={0}
              flatShading
            />
          </mesh>
          {r.moss && (
            <mesh
              geometry={getOrganicLeafClusterGeo(idx + 1)}
              position={[0, r.scale[1] * 0.52, 0]}
              scale={[r.scale[0] * 0.62, r.scale[1] * 0.22, r.scale[2] * 0.6]}
              material={mossMat}
              castShadow
              receiveShadow
            />
          )}
        </group>
      ))}
    </group>
  );
}

// --- Exclusion & Grounding Helpers for IslandDenseFoliage ---
const DIORAMA_PATHS = PATH_POLYLINES;

// Existing static showcase spots so IslandDenseFoliage never overlaps even if rendered together
const EXISTING_SHOWCASE_TREES = [
  [-14.2, -2.0],
  [-1.8, -9.8],
  [14.8, -1.6],
  [-13.4, 8.4],
  [14.2, -8.5],
  [-12.8, -11.4],
];

function distToSegment2D(x, z, ax, az, bx, bz) {
  const abx = bx - ax;
  const abz = bz - az;
  const len2 = abx * abx + abz * abz || 1e-6;
  const t = clamp(((x - ax) * abx + (z - az) * abz) / len2, 0, 1);
  return Math.hypot(x - (ax + abx * t), z - (az + abz * t));
}

function minPathDist(x, z) {
  let d = Infinity;
  for (let p = 0; p < DIORAMA_PATHS.length; p++) {
    const pts = DIORAMA_PATHS[p];
    for (let i = 0; i < pts.length - 1; i++) {
      const sd = distToSegment2D(x, z, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
      if (sd < d) d = sd;
    }
  }
  return d;
}

function isZoneClear(x, z, margin = 0, { avoidShowcaseTrees = false } = {}) {
  // 1. Inside island perimeter with margin
  const theta = Math.atan2(z - POLAR_CZ, x - POLAR_CX);
  const r = Math.hypot(x - POLAR_CX, z - POLAR_CZ);
  const maxR = getIslandBoundaryRadius(theta);
  if (r > maxR - (0.55 + margin)) return false;

  // 2. South Cove cutout (x > 2.0, z > 9.8) strictly clear
  if (x > 2.0 - margin * 0.5 && z > 9.8 - margin * 0.5) return false;

  // 3. Landmark pads
  if (Math.hypot(x, z - 0.5) < 4.2 + margin) return false; // Campfire + Hero + Puppy + Postbox
  if (boxDist(x, z, -14.2, 3.2, 4.4, 4.0) < margin) return false; // West Valley CropFarm
  if (boxDist(x, z, 14.2, 2.8, 3.5, 3.1) < margin) return false; // East Orchard ChickenFarm
  if (boxDist(x, z, -13.0, -12.5, 3.8, 3.8) < margin) return false; // NW Sacred Grove RuneShrine
  if (Math.hypot(x - 13.2, z - -13.0) < 4.6 + margin) return false; // NE High Ridge LookoutTower

  // 4. Mossy spring pool, Stream & WoodenFootbridge
  if (Math.hypot(x - 8.6, z - -6.4) < 1.8 + margin) return false;
  const { dist: streamD } = distToStream(x, z);
  if (streamD < 0.95 + margin) return false;
  if (Math.hypot(x - 3.6, z - 8.4) < 1.8 + margin) return false;

  // 5. Cobblestone paths
  if (minPathDist(x, z) < 0.95 + margin) return false;

  // 6. Optional check against manual showcase trees
  if (avoidShowcaseTrees) {
    for (let i = 0; i < EXISTING_SHOWCASE_TREES.length; i++) {
      const [tx, tz] = EXISTING_SHOWCASE_TREES[i];
      if (Math.hypot(x - tx, z - tz) < 2.2) return false;
    }
  }

  return true;
}

/**
 * Dense full-island foliage helper grounded on terrain elevation:
 * ~32 varied trees framing perimeter & landmarks, ~26 berry bushes, ~26 ferns,
 * ~16 mossy boulders, ~2,600 instanced curved grass tufts, and ~720 instanced 3D wildflowers,
 * while keeping all landmark pads, paths, stream, bridge, and SE bay cutout cleanly clear.
 */
export function IslandDenseFoliage({ ...props }) {
  const { trees, bushes, ferns, rocks, grassInstances, flowerInstances } = useMemo(() => {
    const rng = createRng(4242);

    // 1. ~32 varied trees framing valleys, groves, ridges & perimeter of 25.6x22.8 island
    const treeCandidates = [
      // West Valley perimeter around CropFarm (-14.2, 3.2)
      { x: -21.8, z: -1.5, variant: 'oak', height: 4.8 },
      { x: -21.4, z: 7.8, variant: 'round', height: 4.2 },
      { x: -17.5, z: 12.6, variant: 'oak', height: 4.5 },
      { x: -13.5, z: 16.5, variant: 'pine', height: 4.6 },
      { x: -8.2, z: 14.5, variant: 'round', height: 4.0 },
      { x: -8.8, z: 8.2, variant: 'sapling', height: 3.3 },
      { x: -3.6, z: 17.2, variant: 'pine', height: 4.4 },
      { x: -1.8, z: 12.2, variant: 'round', height: 3.8 },
      // NW Sacred Grove framing RuneShrine (-13.0, -12.5)
      { x: -20.5, z: -8.5, variant: 'pine', height: 4.7 },
      { x: -20.8, z: -14.2, variant: 'oak', height: 4.9 },
      { x: -16.8, z: -18.2, variant: 'pine', height: 4.9 },
      { x: -9.2, z: -18.5, variant: 'oak', height: 4.5 },
      { x: -6.8, z: -12.8, variant: 'round', height: 4.0 },
      { x: -10.5, z: -5.8, variant: 'sapling', height: 3.4 },
      { x: -17.0, z: -5.5, variant: 'oak', height: 4.4 },
      // Northern central ridge between Sacred Grove & High Ridge
      { x: -3.2, z: -17.5, variant: 'pine', height: 4.8 },
      { x: 1.8, z: -14.8, variant: 'oak', height: 4.4 },
      { x: 5.5, z: -18.0, variant: 'pine', height: 4.7 },
      { x: 3.8, z: -9.5, variant: 'sapling', height: 3.2 },
      // NE High Ridge framing LookoutTower (13.2, -13.0)
      { x: 9.8, z: -18.2, variant: 'pine', height: 4.8 },
      { x: 15.8, z: -18.5, variant: 'oak', height: 4.5 },
      { x: 20.6, z: -13.5, variant: 'pine', height: 4.7 },
      { x: 21.5, z: -7.5, variant: 'oak', height: 4.5 },
      { x: 14.5, z: -6.2, variant: 'sapling', height: 3.3 },
      // East Orchard & Meadow around ChickenFarm (14.2, 2.8)
      { x: 21.5, z: -1.8, variant: 'round', height: 4.3 },
      { x: 21.8, z: 4.2, variant: 'oak', height: 4.6 },
      { x: 19.5, z: 9.8, variant: 'round', height: 4.1 },
      { x: 15.0, z: 12.8, variant: 'oak', height: 4.4 },
      { x: 10.8, z: 8.0, variant: 'sapling', height: 3.2 },
      { x: 11.5, z: -2.2, variant: 'round', height: 3.9 },
      // Central & intermediate meadow groves
      { x: -5.5, z: -2.5, variant: 'round', height: 3.8 },
      { x: -4.2, z: 5.8, variant: 'oak', height: 4.2 },
      { x: 4.5, z: -4.8, variant: 'sapling', height: 3.1 },
      { x: -19.8, z: 3.2, variant: 'round', height: 4.0 },
      { x: 19.2, z: -3.2, variant: 'oak', height: 4.3 },
    ];

    const treeList = [];
    for (let i = 0; i < treeCandidates.length; i++) {
      const tc = treeCandidates[i];
      if (!isZoneClear(tc.x, tc.z, 0.2)) continue;
      const ev = getTerrainElevation(tc.x, tc.z);
      treeList.push({
        ...tc,
        y: ev.y - 0.04,
        rotY: rng() * Math.PI * 2,
        phase: i * 0.73,
      });
    }

    // 2. ~26 berry bushes around clearings, paths & cliff edges
    const bushCandidates = [
      [-5.2, 0.2], [-8.8, 4.8], [-12.5, 8.8], [-19.5, 6.8], [-19.8, -3.5],
      [-16.2, 13.8], [-9.2, 16.0], [-3.8, 14.5], [-1.8, 8.5], [-19.2, -11.5],
      [-16.0, -17.2], [-8.5, -16.8], [-3.8, -12.5], [1.8, -13.5], [6.8, -16.0],
      [11.5, -17.2], [18.5, -15.5], [20.2, -9.8], [19.8, -2.5], [19.5, 6.8],
      [16.2, 10.8], [10.8, 7.2], [4.2, -3.2], [-3.5, -4.8], [7.2, -8.5],
      [11.2, -8.8], [-11.5, -8.5], [-6.8, 9.2], [11.8, -0.5], [-19.0, 0.8],
    ];
    const bushList = bushCandidates
      .filter(([x, z]) => isZoneClear(x, z, 0.25))
      .slice(0, 26)
      .map(([x, z], idx) => ({
        x,
        y: getTerrainElevation(x, z).y - 0.02,
        z,
        scale: 0.9 + rng() * 0.45,
        rotY: rng() * Math.PI * 2,
        berries: idx % 5 !== 4,
        phase: idx * 0.61,
      }));

    // 3. ~26 radial arched ferns under trees, along NW shrine cliffs & stream banks
    const fernCandidates = [
      [-19.8, -7.2], [-18.5, -13.2], [-15.5, -17.5], [-9.5, -17.2], [-6.5, -13.5],
      // Lush ferns framing the mossy river spring pool at (8.6, -6.4) & stream banks
      [10.2, -6.2], [7.2, -5.2], [8.6, -2.4], [7.4, 0.5], [5.8, 4.8],
      [2.6, 8.5], [-5.6, 3.8], [-9.8, 8.2], [-15.2, 11.8], [-10.0, 16.5],
      [-2.8, 16.2], [11.5, 8.8], [16.5, 11.5], [19.2, 7.5], [20.0, 0.8],
      [20.2, -6.5], [17.5, -16.8], [11.0, -17.5], [4.5, -16.2], [-2.5, -16.5],
      [-12.5, -7.5], [-19.2, 0.2], [6.8, -10.0], [-6.2, -6.5], [-13.8, 14.8],
    ];
    const fernList = fernCandidates
      .filter(([x, z]) => isZoneClear(x, z, 0.1))
      .slice(0, 26)
      .map(([x, z], idx) => ({
        x,
        y: getTerrainElevation(x, z).y - 0.01,
        z,
        scale: 0.9 + rng() * 0.4,
        rotY: rng() * Math.PI * 2,
        phase: idx * 0.83,
      }));

    // 4. ~16 mossy boulders along paths, ridges & cliff rims
    const rockCandidates = [
      [-21.5, 2.2, 0], [-17.8, 11.2, 1], [-10.2, 15.8, 2], [-2.5, 16.0, 0],
      [-19.5, -12.0, 1], [-8.8, -17.8, 2], [2.2, -16.5, 0], [11.8, -17.8, 1],
      [20.2, -12.2, 2], [20.5, -0.5, 0], [18.0, 10.2, 1], [11.2, 9.2, 2],
      [-6.0, -3.8, 1], [-11.5, -5.0, 2], [7.2, -9.2, 0], [-15.5, -9.2, 1],
      [11.8, -4.5, 2], [-7.8, 6.8, 0], [-18.5, 7.2, 1], [16.2, 12.5, 0],
    ];
    const rockList = rockCandidates
      .filter(([x, z]) => isZoneClear(x, z, 0.2))
      .slice(0, 16)
      .map(([x, z, variant]) => ({
        x,
        y: getTerrainElevation(x, z).y - 0.03,
        z,
        variant,
        scale: 0.85 + rng() * 0.42,
        rotY: rng() * Math.PI * 2,
      }));

    // 5. ~2,600 instanced curved grass tufts grounded across the tightened 25.6x22.8 island
    const isMobilePerf =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth < 900);

    // 5. Instanced curved grass tufts grounded across the 1.45x island
    const grassTarget = isMobilePerf ? 1400 : 2600;
    const grassList = [];
    let tries = 0;
    while (grassList.length < grassTarget && tries < grassTarget * 10) {
      tries++;
      const x = -25.0 + rng() * 50.0;
      const z = -22.2 + rng() * 44.4;
      if (!isZoneClear(x, z, 0.05)) continue;
      const ev = getTerrainElevation(x, z);
      if (ev.y < -0.1) continue;
      grassList.push({
        x,
        y: ev.y,
        z,
        scale: (isMobilePerf ? 0.92 : 0.78) + rng() * 0.68,
        rotY: rng() * Math.PI * 2,
      });
    }

    // 6. Instanced 3D wildflowers clustered naturally in sunny meadow pockets
    const flowerTarget = isMobilePerf ? 380 : 720;
    const flowerList = [];
    const driftCenters = [];
    let dTries = 0;
    while (driftCenters.length < 54 && dTries < 700) {
      dTries++;
      const cx = -23.5 + rng() * 47.0;
      const cz = -20.8 + rng() * 41.6;
      if (!isZoneClear(cx, cz, 0.12)) continue;
      driftCenters.push({ cx, cz, domCol: Math.floor(rng() * FLOWER_PALETTE.length) });
    }

    let fTries = 0;
    while (flowerList.length < flowerTarget && fTries < flowerTarget * 12) {
      fTries++;
      const dc = driftCenters[fTries % driftCenters.length];
      const r = Math.pow(rng(), 0.7) * 2.0;
      const a = rng() * Math.PI * 2;
      const x = dc.cx + Math.cos(a) * r;
      const z = dc.cz + Math.sin(a) * r;
      if (!isZoneClear(x, z, 0.08)) continue;
      const ev = getTerrainElevation(x, z);
      if (ev.y < -0.05) continue;
      const colorIdx = rng() < 0.65 ? dc.domCol : Math.floor(rng() * FLOWER_PALETTE.length);
      flowerList.push({
        x,
        y: ev.y,
        z,
        scale: 0.8 + rng() * 0.52,
        rotY: rng() * Math.PI * 2,
        tiltX: (rng() - 0.5) * 0.22,
        tiltZ: (rng() - 0.5) * 0.22,
        colorIdx,
      });
    }

    return {
      trees: treeList,
      bushes: bushList,
      ferns: fernList,
      rocks: rockList,
      grassInstances: grassList,
      flowerInstances: flowerList,
    };
  }, []);

  return (
    <group {...props}>
      {trees.map((t, idx) => (
        <StylizedTree
          key={`tr-${idx}`}
          variant={t.variant}
          height={t.height}
          phaseOffset={t.phase}
          position={[t.x, t.y, t.z]}
          rotation={[0, t.rotY, 0]}
        />
      ))}

      {bushes.map((b, idx) => (
        <BushCluster
          key={`bu-${idx}`}
          phaseOffset={b.phase}
          berries={b.berries}
          position={[b.x, b.y, b.z]}
          rotation={[0, b.rotY, 0]}
          scale={b.scale}
        />
      ))}

      {ferns.map((f, idx) => (
        <FernCluster
          key={`fn-${idx}`}
          phaseOffset={f.phase}
          position={[f.x, f.y, f.z]}
          rotation={[0, f.rotY, 0]}
          scale={f.scale}
        />
      ))}

      {rocks.map((r, idx) => (
        <RockCluster
          key={`rk-${idx}`}
          variant={r.variant}
          position={[r.x, r.y, r.z]}
          rotation={[0, r.rotY, 0]}
          scale={r.scale}
        />
      ))}

      <SwayingGrassPatch instances={grassInstances} seed={11} />
      <WildflowerCluster instances={flowerInstances} seed={29} />
    </group>
  );
}
