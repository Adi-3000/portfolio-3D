import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { HangGlider } from './HangGlider';
import { getStoneBumpTexture } from '../utils/stylizedMaterials';

const COLORS = {
  skin: '#F3C6A0',
  skinShade: '#E2AC84',
  cheekBlush: '#EE9582',
  lipWarm: '#B86A54',
  hair: '#784B2C',
  hairDark: '#59361E',
  hairHighlight: '#8E5B37',
  eyeWhite: '#FAFBF8',
  eyeIris: '#21918A',
  eyeIrisDark: '#145D59',
  eyePupil: '#182026',
  eyeCatchlight: '#FFFFFF',
  lashDark: '#2F2018',
  tunic: '#239494',
  tunicDark: '#197373',
  tunicTrim: '#E2E9D8',
  sleeveCream: '#E8DEC8',
  cloak: '#85795F',
  cloakFold: '#736850',
  cloakInner: '#564E3C',
  cloakTrim: '#EAE2CB',
  goldClasp: '#DFB04C',
  leather: '#965F3B',
  leatherLight: '#AE734B',
  leatherDark: '#6A4126',
  bootSole: '#4A2F1D',
  trousers: '#344F54',
  brassBuckle: '#D9A744',
  buckleSilver: '#C7CFD6',
  goggleFrame: '#33424B',
  goggleLens: '#66E8FF',
};

/**
 * Builds a single continuous sculpted stylized head (rounded cranium, soft cheeks, gentle tapered chin).
 */
function createSculptedHeadGeometry() {
  const segsU = 28;
  const segsV = 22;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iv = 0; iv <= segsV; iv++) {
    const v = iv / segsV; // 0 = top crown, 1 = chin bottom
    const phi = v * Math.PI;
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);

    for (let iu = 0; iu <= segsU; iu++) {
      const u = iu / segsU;
      const theta = u * Math.PI * 2;
      const nx = sinPhi * Math.sin(theta);
      const ny = cosPhi;
      const nz = sinPhi * Math.cos(theta);

      let rx = 0.126;
      let ry = 0.132;
      let rz = 0.120;

      // Taper jaw & chin smoothly in lower half
      if (ny < 0) {
        const t = -ny; // 0 at equator -> 1 at chin
        rx *= THREE.MathUtils.lerp(1.0, 0.58, Math.pow(t, 1.35));
        rz *= THREE.MathUtils.lerp(1.0, 0.74, Math.pow(t, 1.2));
        ry *= THREE.MathUtils.lerp(1.0, 0.92, t);
      } else {
        // Slightly fuller upper cranium, gentle temple tuck
        rx *= THREE.MathUtils.lerp(1.0, 0.96, ny * 0.6);
      }

      let x = nx * rx;
      let y = ny * ry + 0.168;
      let z = nz * rz + 0.010;

      // Soft cheek fullness on front-lower sides
      if (ny < 0.05 && ny > -0.58 && nz > 0.25) {
        const cheekBell = Math.exp(-Math.pow((ny + 0.24) / 0.22, 2)) * Math.sin(Math.min(1, Math.abs(nx) * 1.45) * Math.PI * 0.5);
        z += cheekBell * 0.008 * nz;
        x += Math.sign(x) * cheekBell * 0.005;
      }

      // Gentle chin forward contour
      if (ny < -0.45 && nz > 0) {
        const chinWeight = Math.pow((-ny - 0.45) / 0.55, 1.3) * nz;
        z += chinWeight * 0.012;
      }

      positions.push(x, y, z);
      uvs.push(u, 1 - v);
    }
  }

  const stride = segsU + 1;
  for (let iv = 0; iv < segsV; iv++) {
    for (let iu = 0; iu < segsU; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Builds a tapered sculpted hair lock (lenticular diamond/crescent section tapering to a soft point)
 * along a 3D CatmullRomCurve3 so bangs hug the forehead & temples naturally without capsule tube seams.
 */
function createSculptedHairLockGeometry(points, maxWidth = 0.024, maxThick = 0.011, tubularSegs = 14, radialSegs = 8) {
  const curve = new THREE.CatmullRomCurve3(points);
  const positions = [];
  const uvs = [];
  const indices = [];

  const tangent = new THREE.Vector3();
  const radialOut = new THREE.Vector3();
  const sideVec = new THREE.Vector3();
  const headCenter = new THREE.Vector3(0, 0.178, 0.006);

  for (let i = 0; i <= tubularSegs; i++) {
    const u = i / tubularSegs;
    const p = curve.getPointAt(u);
    curve.getTangentAt(u, tangent).normalize();

    // Orient thickness radially out from the head center so locks lie flat against the scalp/forehead
    radialOut.subVectors(p, headCenter).normalize();
    sideVec.crossVectors(tangent, radialOut).normalize();
    radialOut.crossVectors(sideVec, tangent).normalize();

    // Taper width & thickness smoothly: slight swell near root/mid, sharp soft tip at u = 1
    const profile = Math.sin(Math.pow(u, 0.65) * Math.PI * 0.92) * (1 - u * 0.18);
    const tipPinch = Math.max(0.03, Math.pow(1 - u, 0.72));
    const w = maxWidth * (0.45 + 0.55 * profile) * tipPinch;
    const h = maxThick * (0.45 + 0.55 * profile) * tipPinch;

    for (let j = 0; j <= radialSegs; j++) {
      const v = j / radialSegs;
      const angle = v * Math.PI * 2;
      const cs = Math.cos(angle);
      const sn = Math.sin(angle);
      // Slight central ridge on outer face for stylized sculpted volume
      const ridge = sn > 0 ? Math.pow(sn, 1.4) * 0.25 * h : 0;

      positions.push(
        p.x + sideVec.x * cs * w + radialOut.x * (sn * h + ridge),
        p.y + sideVec.y * cs * w + radialOut.y * (sn * h + ridge),
        p.z + sideVec.z * cs * w + radialOut.z * (sn * h + ridge)
      );
      uvs.push(u, v);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Builds a continuous sculpted cloth hood (outer or inner shell) with an open front arch,
 * rounded crown, signature upper-back pointed hood fold, and full nape drape down into the collar.
 */
function createTailoredHoodGeometry(inset = 0, reverseWinding = false) {
  const segsU = 22; // front rim -> back center seam
  const segsV = 30; // around face arch (-thetaMax .. +thetaMax)
  const positions = [];
  const uvs = [];
  const indices = [];

  const thetaMax = Math.PI * 0.74;

  for (let iu = 0; iu <= segsU; iu++) {
    const u = iu / segsU;
    for (let iv = 0; iv <= segsV; iv++) {
      const v = iv / segsV;
      const ang = THREE.MathUtils.lerp(-thetaMax, thetaMax, v);
      const sinA = Math.sin(ang);
      const cosA = Math.cos(ang);
      const absA = Math.abs(ang);
      const absSin = Math.abs(sinA);

      // Front inverted-U opening around face, flaring smoothly into collar at bottom edges
      const peakLift = Math.pow(Math.max(0, cosA), 2.5) * 0.022;
      const cheekFlare = Math.exp(-Math.pow((ang - 0.55 * Math.sign(ang)) / 0.5, 2)) * 0.010;
      const collarFlare = Math.pow(Math.max(0, -cosA), 1.5);

      const xRim = sinA * (0.154 + cheekFlare + collarFlare * 0.016);
      const yRim = cosA * 0.158 + 0.002 + peakLift - collarFlare * 0.036;
      const zRim = 0.072 - absSin * 0.038 - collarFlare * 0.030;

      // Back center seam profile (x = 0) from crown down over pointed hood tail into nape/collar
      const tailBell = Math.exp(-Math.pow((absA - 0.92) / 0.42, 2));
      const ySeam = THREE.MathUtils.lerp(0.145, -0.172, Math.pow(absA / thetaMax, 1.05));
      const zSeam = -0.135 - tailBell * 0.092 + collarFlare * 0.018;

      // Soft rolled front cloth brim over u in [0 .. 0.14]
      const brimWeight = u < 0.14 ? Math.sin((u / 0.14) * Math.PI) : 0;
      const brimExpand = brimWeight * (0.010 - inset * 0.3);

      // Smooth curved interpolation from front opening (u=0) to back center seam (u=1)
      const sideCurve = Math.cos(u * Math.PI * 0.5); // 1 -> 0 smoothly
      const x = xRim * Math.pow(sideCurve, 0.72) + Math.sign(sinA) * brimExpand * 0.65;

      const crownBulge = Math.sin(u * Math.PI) * 0.026 * Math.max(0, cosA + 0.3);
      const y = THREE.MathUtils.lerp(yRim, ySeam, Math.pow(u, 1.15)) + crownBulge + cosA * brimExpand * 0.6;

      // Subtle center crease dimple along upper-back seam
      const crease = Math.exp(-Math.pow((absA - 0.55) / 0.35, 2)) * Math.pow(u, 2.2) * 0.010;
      const z = THREE.MathUtils.lerp(zRim + brimWeight * 0.008, zSeam, Math.pow(u, 0.88)) + crease;

      // Apply radial inset for inner lining relative to hood center (0, 0, -0.04)
      let px = x;
      let py = y;
      let pz = z;
      if (inset !== 0) {
        const len = Math.hypot(px, py, pz + 0.04) || 1;
        px -= (px / len) * inset;
        py -= (py / len) * inset;
        pz -= ((pz + 0.04) / len) * inset;
      }

      positions.push(px, py, pz);
      uvs.push(v, u);
    }
  }

  const stride = segsV + 1;
  for (let iu = 0; iu < segsU; iu++) {
    for (let iv = 0; iv < segsV; iv++) {
      const a = iu * stride + iv;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      // Outward-facing winding: (+X) x (-Z) = +Y (outer shell)
      if (reverseWinding) {
        indices.push(a, c, b, b, c, d);
      } else {
        indices.push(a, b, c, b, d, c);
      }
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Builds a continuous sculpted olive-taupe shoulder mantle/cowl with a front throat V-opening
 * (where twin gold clasps fasten) and soft radial cloth folds.
 */
function createShoulderMantleGeometry() {
  const segsU = 10; // collar top -> shoulder drape hem
  const segsV = 28; // around neck from front-right opening around back to front-left opening
  const positions = [];
  const uvs = [];
  const indices = [];

  // Leave a neat front V-split around angle = 0 (+Z front throat)
  const startAng = 0.24;
  const endAng = Math.PI * 2 - 0.24;

  for (let iu = 0; iu <= segsU; iu++) {
    const u = iu / segsU; // 0 = upper collar rim tucked under hood, 1 = shoulder edge
    for (let iv = 0; iv <= segsV; iv++) {
      const v = iv / segsV;
      const ang = THREE.MathUtils.lerp(startAng, endAng, v);
      const sinA = Math.sin(ang);
      const cosA = Math.cos(ang);

      // Gentle cloth drapery waves around the shoulder drape
      const foldWave = Math.sin(ang * 5.0) * 0.008 * u;
      // Front throat V-lapel flares slightly inward to meet clasp buttons
      const frontPinch = Math.exp(-Math.pow((cosA - 1) / 0.35, 2)) * 0.015;

      // Keep collar tucked cleanly inside the teal shoulder/sleeve seams (no shoulder clipping!)
      const sidePinch = Math.abs(sinA) * 0.028 * u;
      const rBase = THREE.MathUtils.lerp(0.105, 0.168, Math.pow(u, 0.78)) - sidePinch + foldWave - frontPinch * (1 - u);
      const x = sinA * rBase * 1.02;
      const z = cosA * rBase * 0.90 - 0.012;

      // Upper collar rim meets hood nape smoothly, draping cleanly over collarbone & back
      const backDrop = Math.max(0, -cosA) * 0.048 * u;
      const y = THREE.MathUtils.lerp(0.478, 0.398, Math.pow(u, 0.9)) - backDrop + foldWave * 0.4;

      positions.push(x, y, z);
      uvs.push(v, u);
    }
  }

  const stride = segsV + 1;
  for (let iu = 0; iu < segsU; iu++) {
    for (let iv = 0; iv < segsV; iv++) {
      const a = iu * stride + iv;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Builds a flat, torso-hugging cross-body leather ribbon strap along a 3D curve.
 */
function createFlatStrapGeometry(points, halfWidth = 0.014, halfThick = 0.0045, tubularSegs = 36) {
  const curve = new THREE.CatmullRomCurve3(points, true);
  const positions = [];
  const uvs = [];
  const indices = [];

  const tangent = new THREE.Vector3();
  const outNormal = new THREE.Vector3();
  const widthDir = new THREE.Vector3();
  const torsoCenter = new THREE.Vector3(0, 0.22, 0);

  const rect = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];

  for (let i = 0; i <= tubularSegs; i++) {
    const u = i / tubularSegs;
    const p = curve.getPointAt(u % 1);
    curve.getTangentAt(u % 1, tangent).normalize();

    outNormal.set(p.x - torsoCenter.x, (p.y - torsoCenter.y) * 0.25, p.z - torsoCenter.z).normalize();
    widthDir.crossVectors(tangent, outNormal).normalize();
    outNormal.crossVectors(widthDir, tangent).normalize();

    for (let j = 0; j < 4; j++) {
      const [wx, wy] = rect[j];
      positions.push(
        p.x + widthDir.x * wx * halfWidth + outNormal.x * wy * halfThick,
        p.y + widthDir.y * wx * halfWidth + outNormal.y * wy * halfThick,
        p.z + widthDir.z * wx * halfWidth + outNormal.z * wy * halfThick
      );
      uvs.push(u * 4, j / 4);
    }
  }

  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < 4; j++) {
      const nextJ = (j + 1) % 4;
      const a = i * 4 + j;
      const b = i * 4 + nextJ;
      const c = (i + 1) * 4 + j;
      const d = (i + 1) * 4 + nextJ;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Builds a sleek, curved 2D ExtrudeGeometry rounded pouch/satchel profile.
 */
function createRoundedBagGeometry(width, height, depth, radius = 0.022) {
  const hw = width / 2;
  const hh = height / 2;
  const r = Math.min(radius, hw * 0.8, hh * 0.8);

  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r * 0.4);
  shape.quadraticCurveTo(hw, hh, hw - r * 0.4, hh);
  shape.lineTo(-hw + r * 0.4, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r * 0.4);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geom.center();
  geom.computeVertexNormals();
  return geom;
}

/**
 * Builds a contoured rounded boot foot / sole ExtrudeGeometry in XZ plane (bottom at y = 0).
 */
function createBootFootGeometry(height = 0.024, scaleXZ = 1.0) {
  const s = scaleXZ;
  const shape = new THREE.Shape();
  // Shape X -> world X, shape Y -> world -Z (rotated -PI/2 around X)
  shape.moveTo(-0.044 * s, -0.105 * s); // left toe edge
  shape.quadraticCurveTo(0, -0.148 * s, 0.044 * s, -0.105 * s); // rounded toe front
  shape.bezierCurveTo(0.050 * s, -0.045 * s, 0.040 * s, 0.005 * s, 0.042 * s, 0.036 * s); // outer midfoot -> heel
  shape.quadraticCurveTo(0, 0.068 * s, -0.042 * s, 0.036 * s); // rounded heel back
  shape.bezierCurveTo(-0.040 * s, 0.005 * s, -0.050 * s, -0.045 * s, -0.044 * s, -0.105 * s); // inner midfoot
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.006, height - 0.006),
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.003,
    bevelSegments: 2,
    curveSegments: 10,
  });
  geom.rotateX(-Math.PI / 2);
  geom.computeBoundingBox();
  // Shift so bottom rests strictly at y = 0 in geometry local space
  const minY = geom.boundingBox.min.y;
  geom.translate(0, -minY, 0);
  geom.computeVertexNormals();
  return geom;
}

function useHeroMaterials() {
  return useMemo(() => {
    const leatherBump = getStoneBumpTexture(1, 1);

    const matte = (color, opts = {}) =>
      new THREE.MeshStandardMaterial({
        color,
        roughness: 0.82,
        metalness: 0,
        ...opts,
      });

    return {
      skin: matte(COLORS.skin, { roughness: 0.76 }),
      skinShade: matte(COLORS.skinShade, { roughness: 0.78 }),
      cheekBlush: matte(COLORS.cheekBlush, { roughness: 0.86, transparent: true, opacity: 0.42 }),
      lipWarm: matte(COLORS.lipWarm, { roughness: 0.74 }),

      hair: matte(COLORS.hair, { roughness: 0.78 }),
      hairDark: matte(COLORS.hairDark, { roughness: 0.80 }),
      hairHighlight: matte(COLORS.hairHighlight, { roughness: 0.74 }),

      eyeWhite: matte(COLORS.eyeWhite, { roughness: 0.35 }),
      eyeIris: matte(COLORS.eyeIris, { roughness: 0.28 }),
      eyeIrisDark: matte(COLORS.eyeIrisDark, { roughness: 0.34 }),
      eyePupil: matte(COLORS.eyePupil, { roughness: 0.22 }),
      eyeCatchlight: new THREE.MeshBasicMaterial({ color: COLORS.eyeCatchlight }),
      lashDark: matte(COLORS.lashDark, { roughness: 0.62 }),

      tunic: matte(COLORS.tunic, { roughness: 0.84 }),
      tunicDark: matte(COLORS.tunicDark, { roughness: 0.86 }),
      tunicTrim: matte(COLORS.tunicTrim, { roughness: 0.80 }),
      sleeveCream: matte(COLORS.sleeveCream, { roughness: 0.84 }),

      cloak: matte(COLORS.cloak, { roughness: 0.86 }),
      cloakFold: matte(COLORS.cloakFold, { roughness: 0.88 }),
      cloakInner: matte(COLORS.cloakInner, { roughness: 0.92, side: THREE.DoubleSide }),
      cloakTrim: matte(COLORS.cloakTrim, { roughness: 0.82 }),

      trousers: matte(COLORS.trousers, { roughness: 0.84 }),
      leather: matte(COLORS.leather, {
        roughness: 0.78,
      }),
      leatherLight: matte(COLORS.leatherLight, { roughness: 0.74 }),
      leatherDark: matte(COLORS.leatherDark, { roughness: 0.78 }),
      bootSole: matte(COLORS.bootSole, { roughness: 0.88 }),

      goldClasp: new THREE.MeshStandardMaterial({
        color: COLORS.goldClasp,
        metalness: 0.55,
        roughness: 0.32,
      }),
      brassBuckle: new THREE.MeshStandardMaterial({
        color: COLORS.brassBuckle,
        metalness: 0.55,
        roughness: 0.34,
      }),
      buckleSilver: new THREE.MeshStandardMaterial({
        color: COLORS.buckleSilver,
        metalness: 0.52,
        roughness: 0.34,
      }),

      goggleFrame: matte(COLORS.goggleFrame, { roughness: 0.70 }),
      goggleLens: new THREE.MeshStandardMaterial({
        color: COLORS.goggleLens,
        emissive: COLORS.goggleLens,
        emissiveIntensity: 0.28,
        roughness: 0.16,
        metalness: 0.12,
        transparent: true,
        opacity: 0.78,
      }),
    };
  }, []);
}

function useHeroGeometries() {
  return useMemo(() => {
    // 1. Sculpted fitted tunic torso + flared skirt (y = -0.155 .. +0.440)
    const torsoPts = [
      new THREE.Vector2(0.0, -0.155),
      new THREE.Vector2(0.194, -0.152),
      new THREE.Vector2(0.186, -0.095),
      new THREE.Vector2(0.158, -0.015),
      new THREE.Vector2(0.138, 0.055),
      new THREE.Vector2(0.146, 0.145),
      new THREE.Vector2(0.160, 0.255),
      new THREE.Vector2(0.165, 0.355),
      new THREE.Vector2(0.138, 0.418),
      new THREE.Vector2(0.062, 0.442),
      new THREE.Vector2(0.0, 0.442),
    ];
    const torsoGeo = new THREE.LatheGeometry(torsoPts, 22);
    torsoGeo.scale(1.06, 1.0, 0.84);
    torsoGeo.computeVertexNormals();

    // Flush-fitted tunic hem trim matching bottom edge of torsoPts
    const hemTrimPts = [
      new THREE.Vector2(0.195, -0.153),
      new THREE.Vector2(0.193, -0.132),
      new THREE.Vector2(0.185, -0.132),
      new THREE.Vector2(0.186, -0.153),
    ];
    const hemTrimGeo = new THREE.LatheGeometry(hemTrimPts, 22);
    hemTrimGeo.scale(1.065, 1.0, 0.845);
    hemTrimGeo.computeVertexNormals();

    // 2. Short flared teal tunic sleeve (shoulder y = 0 down to y = -0.105, clean top curve)
    const sleevePts = [
      new THREE.Vector2(0.0, 0.030),
      new THREE.Vector2(0.038, 0.024),
      new THREE.Vector2(0.047, 0.0),
      new THREE.Vector2(0.051, -0.045),
      new THREE.Vector2(0.056, -0.098),
      new THREE.Vector2(0.045, -0.104),
      new THREE.Vector2(0.036, -0.092),
    ];
    const sleeveGeo = new THREE.LatheGeometry(sleevePts, 16);
    sleeveGeo.computeVertexNormals();

    // 3. Smooth tapered bare upper arm (emerges cleanly from sleeve down to elbow y = -0.232)
    const upperArmPts = [
      new THREE.Vector2(0.0, 0.01),
      new THREE.Vector2(0.037, -0.02),
      new THREE.Vector2(0.037, -0.11),
      new THREE.Vector2(0.034, -0.18),
      new THREE.Vector2(0.031, -0.232),
      new THREE.Vector2(0.028, -0.244),
      new THREE.Vector2(0.0, -0.246),
    ];
    const upperArmGeo = new THREE.LatheGeometry(upperArmPts, 14);
    upperArmGeo.computeVertexNormals();

    // 4. Smooth organic tapered bare forearm (overlaps smoothly inside upper arm with zero ball seam)
    const forearmPts = [
      new THREE.Vector2(0.0, 0.018),
      new THREE.Vector2(0.028, 0.012),
      new THREE.Vector2(0.031, -0.008),
      new THREE.Vector2(0.034, -0.048),
      new THREE.Vector2(0.031, -0.115),
      new THREE.Vector2(0.024, -0.182),
      new THREE.Vector2(0.0, -0.185),
    ];
    const forearmGeo = new THREE.LatheGeometry(forearmPts, 14);
    forearmGeo.computeVertexNormals();

    // 5. Sculpted rounded palm + tapered stylized finger
    const palmShape = new THREE.Shape();
    palmShape.moveTo(-0.017, 0.0);
    palmShape.quadraticCurveTo(-0.022, -0.020, -0.019, -0.034);
    palmShape.quadraticCurveTo(0.0, -0.039, 0.019, -0.034);
    palmShape.quadraticCurveTo(0.022, -0.020, 0.017, 0.0);
    palmShape.closePath();
    const palmGeo = new THREE.ExtrudeGeometry(palmShape, {
      depth: 0.013,
      bevelEnabled: true,
      bevelThickness: 0.005,
      bevelSize: 0.004,
      bevelSegments: 2,
      curveSegments: 8,
    });
    palmGeo.translate(0, 0, -0.0065);
    palmGeo.computeVertexNormals();

    const fingerPts = [
      new THREE.Vector2(0.0, 0.002),
      new THREE.Vector2(0.0052, 0.0),
      new THREE.Vector2(0.0046, -0.012),
      new THREE.Vector2(0.0036, -0.022),
      new THREE.Vector2(0.0018, -0.026),
      new THREE.Vector2(0.0, -0.027),
    ];
    const fingerGeo = new THREE.LatheGeometry(fingerPts, 8);
    fingerGeo.computeVertexNormals();

    // 6. Smooth tapered slate-teal trousers (hip y = 0 down past knee y = -0.34 into boot top at y = -0.42)
    const thighPts = [
      new THREE.Vector2(0.0, 0.055),
      new THREE.Vector2(0.068, 0.015),
      new THREE.Vector2(0.070, -0.075),
      new THREE.Vector2(0.063, -0.185),
      new THREE.Vector2(0.056, -0.285),
      new THREE.Vector2(0.053, -0.345),
      new THREE.Vector2(0.0, -0.355),
    ];
    const thighGeo = new THREE.LatheGeometry(thighPts, 16);
    thighGeo.computeVertexNormals();

    // Lower trousers segment below knee tucking smoothly into boot cuff (y = 0 .. -0.095)
    const lowerPantPts = [
      new THREE.Vector2(0.0, 0.025),
      new THREE.Vector2(0.053, 0.0),
      new THREE.Vector2(0.054, -0.045),
      new THREE.Vector2(0.050, -0.095),
      new THREE.Vector2(0.0, -0.10),
    ];
    const lowerPantGeo = new THREE.LatheGeometry(lowerPantPts, 16);
    lowerPantGeo.computeVertexNormals();

    // 7. Smooth tapered leather boot shaft starting below trouser tuck (y = -0.088 .. -0.314)
    const bootShaftPts = [
      new THREE.Vector2(0.0, -0.082),
      new THREE.Vector2(0.056, -0.088),
      new THREE.Vector2(0.055, -0.145),
      new THREE.Vector2(0.051, -0.225),
      new THREE.Vector2(0.044, -0.308),
      new THREE.Vector2(0.0, -0.314),
    ];
    const bootShaftGeo = new THREE.LatheGeometry(bootShaftPts, 16);
    bootShaftGeo.computeVertexNormals();

    const bootCuffPts = [
      new THREE.Vector2(0.051, -0.078),
      new THREE.Vector2(0.066, -0.086),
      new THREE.Vector2(0.064, -0.138),
      new THREE.Vector2(0.053, -0.150),
    ];
    const bootCuffGeo = new THREE.LatheGeometry(bootCuffPts, 16);
    bootCuffGeo.computeVertexNormals();

    const bootSoleGeo = createBootFootGeometry(0.024, 1.03);
    const bootUpperGeo = createBootFootGeometry(0.036, 0.94);

    // 8. Tailored continuous olive-taupe shoulder mantle + draped back capelet + hood
    const mantleGeo = createShoulderMantleGeometry();
    const hoodOuterGeo = createTailoredHoodGeometry(0, false);
    const hoodInnerGeo = createTailoredHoodGeometry(0.008, true);

    const capeShape = new THREE.Shape();
    capeShape.moveTo(-0.145, 0.0);
    capeShape.quadraticCurveTo(-0.172, -0.16, -0.142, -0.295);
    capeShape.lineTo(0.0, -0.445);
    capeShape.lineTo(0.142, -0.295);
    capeShape.quadraticCurveTo(0.172, -0.16, 0.145, 0.0);
    capeShape.closePath();

    const capeGeo = new THREE.ExtrudeGeometry(capeShape, {
      depth: 0.016,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.005,
      bevelSegments: 2,
      curveSegments: 12,
    });
    const cPos = capeGeo.attributes.position;
    for (let i = 0; i < cPos.count; i++) {
      const x = cPos.getX(i);
      const y = cPos.getY(i);
      const z = cPos.getZ(i);
      // Keep cape cleanly behind the back & chest strap (negative Z) while curving softly at edges
      const wrap = x * x * 0.72;
      const drapeOut = y * 0.14;
      const archBack = -Math.sin(Math.min(1, Math.abs(y) / 0.44) * Math.PI) * 0.018;
      const pleat = Math.cos(x * 24.0) * 0.007 * Math.min(1, Math.abs(y) * 2.5);
      cPos.setXYZ(i, x, y, z + wrap + drapeOut + archBack + pleat);
    }
    capeGeo.computeVertexNormals();

    // 9. Flat contoured cross-body leather strap + rounded satchel & hip pouch
    const chestStrapGeo = createFlatStrapGeometry(
      [
        new THREE.Vector3(-0.114, 0.415, 0.006),
        new THREE.Vector3(-0.072, 0.332, 0.130),
        new THREE.Vector3(0.010, 0.215, 0.141),
        new THREE.Vector3(0.116, 0.105, 0.106),
        new THREE.Vector3(0.172, 0.020, 0.008),
        new THREE.Vector3(0.025, 0.220, -0.136),
      ],
      0.014,
      0.0045,
      36
    );

    const satchelBodyGeo = createRoundedBagGeometry(0.138, 0.132, 0.068, 0.028);
    const satchelFlapGeo = createRoundedBagGeometry(0.144, 0.078, 0.056, 0.026);
    const pouchBodyGeo = createRoundedBagGeometry(0.088, 0.086, 0.048, 0.020);
    const pouchFlapGeo = createRoundedBagGeometry(0.092, 0.046, 0.042, 0.018);

    // 10. Sculpted stylized head, curved almond eyes, tapered lash & slender brow, sculpted hair locks
    const headGeo = createSculptedHeadGeometry();

    // Almond sclera patch curved gently in Z
    const eyeShape = new THREE.Shape();
    eyeShape.moveTo(-0.018, -0.002);
    eyeShape.quadraticCurveTo(0.0, 0.016, 0.018, -0.001);
    eyeShape.quadraticCurveTo(0.0, -0.016, -0.018, -0.002);
    eyeShape.closePath();
    const eyeScleraGeo = new THREE.ExtrudeGeometry(eyeShape, {
      depth: 0.005,
      bevelEnabled: false,
      curveSegments: 10,
    });
    eyeScleraGeo.computeVertexNormals();

    // Tapered upper eyelash crescent
    const lashShape = new THREE.Shape();
    lashShape.moveTo(-0.0195, -0.002);
    lashShape.quadraticCurveTo(0.0, 0.0185, 0.0205, 0.001);
    lashShape.quadraticCurveTo(0.023, 0.002, 0.021, 0.0045);
    lashShape.quadraticCurveTo(0.0, 0.0225, -0.0195, 0.0005);
    lashShape.closePath();
    const lashGeo = new THREE.ExtrudeGeometry(lashShape, {
      depth: 0.006,
      bevelEnabled: true,
      bevelThickness: 0.001,
      bevelSize: 0.0008,
      bevelSegments: 1,
      curveSegments: 10,
    });
    lashGeo.computeVertexNormals();

    // Slender gracefully arched eyebrow (NO thick boxes!)
    const browShape = new THREE.Shape();
    browShape.moveTo(-0.016, -0.001);
    browShape.quadraticCurveTo(-0.002, 0.0055, 0.017, -0.0015);
    browShape.quadraticCurveTo(0.018, -0.0032, 0.0155, -0.0036);
    browShape.quadraticCurveTo(-0.002, 0.0015, -0.0155, -0.0042);
    browShape.quadraticCurveTo(-0.0175, -0.0025, -0.016, -0.001);
    browShape.closePath();
    const browGeo = new THREE.ExtrudeGeometry(browShape, {
      depth: 0.0038,
      bevelEnabled: true,
      bevelThickness: 0.0008,
      bevelSize: 0.0006,
      bevelSegments: 1,
      curveSegments: 10,
    });
    browGeo.computeVertexNormals();

    // Warm gentle smile curve
    const smileCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.017, 0.004, -0.003),
      new THREE.Vector3(-0.007, -0.001, 0.001),
      new THREE.Vector3(0.007, -0.001, 0.001),
      new THREE.Vector3(0.017, 0.004, -0.003),
    ]);
    const smileGeo = new THREE.TubeGeometry(smileCurve, 12, 0.0022, 6, false);

    // Sculpted hair fringe & temple side-locks hugging forehead/cheeks inside larger head
    const bangsMainRight = createSculptedHairLockGeometry(
      [
        new THREE.Vector3(-0.032, 0.282, 0.062),
        new THREE.Vector3(-0.004, 0.264, 0.108),
        new THREE.Vector3(0.032, 0.236, 0.128),
        new THREE.Vector3(0.064, 0.204, 0.118),
      ],
      0.028,
      0.013
    );
    const bangsSecondaryRight = createSculptedHairLockGeometry(
      [
        new THREE.Vector3(-0.008, 0.290, 0.058),
        new THREE.Vector3(0.036, 0.270, 0.102),
        new THREE.Vector3(0.076, 0.242, 0.110),
        new THREE.Vector3(0.104, 0.202, 0.092),
      ],
      0.025,
      0.012
    );
    const bangsCenterTip = createSculptedHairLockGeometry(
      [
        new THREE.Vector3(-0.034, 0.276, 0.072),
        new THREE.Vector3(-0.016, 0.248, 0.118),
        new THREE.Vector3(0.006, 0.220, 0.128),
        new THREE.Vector3(0.020, 0.198, 0.128),
      ],
      0.019,
      0.010
    );
    const bangsLeftSweep = createSculptedHairLockGeometry(
      [
        new THREE.Vector3(-0.028, 0.280, 0.064),
        new THREE.Vector3(-0.062, 0.258, 0.104),
        new THREE.Vector3(-0.092, 0.226, 0.102),
        new THREE.Vector3(-0.108, 0.194, 0.086),
      ],
      0.025,
      0.012
    );
    const bangsLeftAccent = createSculptedHairLockGeometry(
      [
        new THREE.Vector3(-0.034, 0.272, 0.076),
        new THREE.Vector3(-0.052, 0.242, 0.112),
        new THREE.Vector3(-0.062, 0.210, 0.116),
      ],
      0.017,
      0.009
    );

    const sideLockLeft = createSculptedHairLockGeometry(
      [
        new THREE.Vector3(-0.106, 0.242, 0.062),
        new THREE.Vector3(-0.122, 0.196, 0.060),
        new THREE.Vector3(-0.120, 0.148, 0.052),
        new THREE.Vector3(-0.106, 0.112, 0.044),
      ],
      0.019,
      0.010
    );
    const sideLockRight = createSculptedHairLockGeometry(
      [
        new THREE.Vector3(0.106, 0.242, 0.062),
        new THREE.Vector3(0.122, 0.196, 0.060),
        new THREE.Vector3(0.120, 0.148, 0.052),
        new THREE.Vector3(0.106, 0.112, 0.044),
      ],
      0.019,
      0.010
    );

    return {
      torsoGeo,
      hemTrimGeo,
      sleeveGeo,
      upperArmGeo,
      forearmGeo,
      palmGeo,
      fingerGeo,
      thighGeo,
      lowerPantGeo,
      bootShaftGeo,
      bootCuffGeo,
      bootSoleGeo,
      bootUpperGeo,
      mantleGeo,
      hoodOuterGeo,
      hoodInnerGeo,
      capeGeo,
      chestStrapGeo,
      satchelBodyGeo,
      satchelFlapGeo,
      pouchBodyGeo,
      pouchFlapGeo,
      headGeo,
      eyeScleraGeo,
      lashGeo,
      browGeo,
      smileGeo,
      bangsMainRight,
      bangsSecondaryRight,
      bangsCenterTip,
      bangsLeftSweep,
      bangsLeftAccent,
      sideLockLeft,
      sideLockRight,
    };
  }, []);
}

function DivingGoggles({ visible, materials }) {
  return (
    <group visible={visible} position={[0, 0.168, 0.122]}>
      {/* Elastic strap wrapping cleanly around head & tailored hood */}
      <mesh position={[0, 0.005, -0.132]} rotation={[Math.PI / 2 + 0.04, 0, 0]} scale={[1.04, 1.06, 1.0]} material={materials.goggleFrame} castShadow>
        <torusGeometry args={[0.158, 0.0085, 6, 24]} />
      </mesh>

      {/* Nose bridge */}
      <mesh position={[0, 0.004, 0.014]} material={materials.goggleFrame} castShadow>
        <boxGeometry args={[0.032, 0.014, 0.014]} />
      </mesh>

      {/* Left & Right goggle housings + glowing cyan lenses */}
      {[-1, 1].map((side) => (
        <group key={side} position={[side * 0.042, 0.004, 0.010]} rotation={[0, side * 0.18, 0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} material={materials.goldClasp} castShadow>
            <cylinderGeometry args={[0.028, 0.030, 0.018, 16]} />
          </mesh>
          <mesh position={[0, 0, -0.005]} rotation={[Math.PI / 2, 0, 0]} material={materials.goggleFrame}>
            <cylinderGeometry args={[0.030, 0.031, 0.013, 16]} />
          </mesh>
          <mesh position={[0, 0, 0.008]} rotation={[Math.PI / 2, 0, 0]} material={materials.goggleLens}>
            <cylinderGeometry args={[0.022, 0.022, 0.008, 16]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function HeroArm({ side, shoulderRef, elbowRef, materials, geoms }) {
  const fingerSpecs = [
    { x: -0.012, scaleY: 0.88, curl: 0.24 },
    { x: -0.004, scaleY: 1.02, curl: 0.28 },
    { x: 0.004, scaleY: 0.96, curl: 0.32 },
    { x: 0.012, scaleY: 0.80, curl: 0.36 },
  ];

  return (
    <group ref={shoulderRef} position={[side * 0.176, 0.370, 0]}>
      {/* Short teal tunic sleeve + pale cuff band + subtle side chevron */}
      <mesh geometry={geoms.sleeveGeo} material={materials.tunic} castShadow receiveShadow />
      <mesh position={[0, -0.092, 0]} material={materials.tunicTrim} castShadow>
        <cylinderGeometry args={[0.054, 0.056, 0.014, 14]} />
      </mesh>
      {/* Sleeve chevron accent on outer side */}
      <group position={[side * 0.054, -0.068, 0]} rotation={[0, side * (Math.PI / 2), 0]}>
        <mesh position={[-0.006, 0, 0]} rotation={[0, 0, -0.52]} material={materials.tunicTrim}>
          <boxGeometry args={[0.0045, 0.015, 0.004]} />
        </mesh>
        <mesh position={[0.006, 0, 0]} rotation={[0, 0, 0.52]} material={materials.tunicTrim}>
          <boxGeometry args={[0.0045, 0.015, 0.004]} />
        </mesh>
      </group>

      {/* Smooth tapered organic bare upper arm */}
      <mesh geometry={geoms.upperArmGeo} material={materials.skin} castShadow receiveShadow />

      {/* Elbow pivot (seamless tucked overlap, no bulging ball joint) */}
      <group ref={elbowRef} position={[0, -0.232, 0]}>
        <mesh material={materials.skin} castShadow receiveShadow>
          <sphereGeometry args={[0.029, 12, 10]} />
        </mesh>

        {/* Smooth tapered bare forearm */}
        <mesh geometry={geoms.forearmGeo} material={materials.skin} castShadow receiveShadow />

        {/* Sculpted Stylized Hand */}
        <group position={[0, -0.186, 0]}>
          <mesh geometry={geoms.palmGeo} material={materials.skin} castShadow receiveShadow />
          {fingerSpecs.map((f, idx) => (
            <group key={idx} position={[side * f.x, -0.032, 0.003]} rotation={[f.curl, 0, 0]} scale={[1, f.scaleY, 1]}>
              <mesh geometry={geoms.fingerGeo} material={materials.skin} castShadow />
            </group>
          ))}
          <group position={[-side * 0.019, -0.014, 0.008]} rotation={[0.38, 0, side * 0.42]} scale={[1.1, 0.85, 1.1]}>
            <mesh geometry={geoms.fingerGeo} material={materials.skinShade} castShadow />
          </group>
        </group>
      </group>
    </group>
  );
}

function HeroLeg({ side, hipRef, kneeRef, ankleRef, materials, geoms }) {
  return (
    <group ref={hipRef} position={[side * 0.090, 0, 0]}>
      {/* Smooth tapered slate-teal trousers thigh */}
      <mesh geometry={geoms.thighGeo} material={materials.trousers} castShadow receiveShadow />

      {/* Knee pivot — seamless trouser transition down into folded boot cuff */}
      <group ref={kneeRef} position={[0, -0.335, 0]}>
        <mesh material={materials.trousers} castShadow receiveShadow>
          <sphereGeometry args={[0.048, 12, 10]} />
        </mesh>
        <mesh geometry={geoms.lowerPantGeo} material={materials.trousers} castShadow receiveShadow />

        {/* Smooth tapered brown leather boot shaft + flared cuff */}
        <mesh geometry={geoms.bootShaftGeo} material={materials.leather} castShadow receiveShadow />
        <mesh geometry={geoms.bootCuffGeo} material={materials.leatherLight} castShadow receiveShadow />

        {/* Ankle pivot (sole bottom sits cleanly at y = -0.065 relative to ankle -> y = 0.000 world) */}
        <group ref={ankleRef} position={[0, -0.320, 0]}>
          {/* Rounded ankle & instep dome */}
          <mesh position={[0, -0.016, 0.014]} scale={[0.96, 0.84, 1.18]} material={materials.leather} castShadow receiveShadow>
            <sphereGeometry args={[0.046, 14, 12]} />
          </mesh>
          {/* Contoured boot upper foot */}
          <mesh position={[0, -0.046, 0.036]} geometry={geoms.bootUpperGeo} material={materials.leather} castShadow receiveShadow />
          {/* Contoured boot outsole resting cleanly at y = -0.065 */}
          <mesh position={[0, -0.065, 0.036]} geometry={geoms.bootSoleGeo} material={materials.bootSole} castShadow receiveShadow />
        </group>
      </group>
    </group>
  );
}

export function ExplorerHero({ pose = 'idle', showGlider = false, gliderState = 'deployed', phaseOffset = 0, ...props }) {
  const materials = useHeroMaterials();
  const geoms = useHeroGeometries();

  const hipsRef = useRef(null);
  const torsoRef = useRef(null);
  const headRef = useRef(null);
  const cloakBackRef = useRef(null);
  const gliderAttachRef = useRef(null);

  const leftShoulderRef = useRef(null);
  const leftElbowRef = useRef(null);
  const rightShoulderRef = useRef(null);
  const rightElbowRef = useRef(null);

  const leftHipRef = useRef(null);
  const leftKneeRef = useRef(null);
  const leftAnkleRef = useRef(null);
  const rightHipRef = useRef(null);
  const rightKneeRef = useRef(null);
  const rightAnkleRef = useRef(null);

  const shouldShowOverheadGlider = pose === 'gliding' || (showGlider && gliderState === 'deployed');
  const shouldShowBackCollapsedGlider = pose !== 'gliding' && showGlider && gliderState === 'collapsed';

  // Zero-allocation pose & animation driver
  useFrame(({ clock }) => {
    if (!hipsRef.current || !torsoRef.current || !headRef.current) return;

    const t = clock.getElapsedTime() + phaseOffset;

    const hips = hipsRef.current;
    const torso = torsoRef.current;
    const head = headRef.current;
    const cloak = cloakBackRef.current;

    const lSh = leftShoulderRef.current;
    const lEl = leftElbowRef.current;
    const rSh = rightShoulderRef.current;
    const rEl = rightElbowRef.current;

    const lHip = leftHipRef.current;
    const lKnee = leftKneeRef.current;
    const lAnk = leftAnkleRef.current;
    const rHip = rightHipRef.current;
    const rKnee = rightKneeRef.current;
    const rAnk = rightAnkleRef.current;

    hips.position.set(0, 0.72, 0);
    hips.rotation.set(0, 0, 0);
    torso.rotation.set(0, 0, 0);
    head.rotation.set(0, 0, 0);
    if (cloak) cloak.rotation.set(0.06, 0, 0);
    if (gliderAttachRef.current) gliderAttachRef.current.rotation.set(-0.10, 0, 0);

    if (pose === 'running') {
      const freq = 9.2;
      const phase = t * freq;
      const stride = Math.sin(phase);
      const liftL = Math.max(0, -Math.cos(phase));
      const liftR = Math.max(0, Math.cos(phase));

      hips.position.set(0, 0.655 + Math.abs(stride) * 0.048, 0);
      torso.rotation.set(0.24 + Math.sin(phase * 2) * 0.03, -stride * 0.12, 0);
      head.rotation.set(-0.14, stride * 0.08, 0);
      if (cloak) cloak.rotation.set(0.32 + Math.sin(phase * 2) * 0.08, 0, 0);

      lHip.rotation.set(-stride * 0.72, 0, 0);
      rHip.rotation.set(stride * 0.72, 0, 0);
      lKnee.rotation.set(liftL * 0.92 + 0.14, 0, 0);
      rKnee.rotation.set(liftR * 0.92 + 0.14, 0, 0);
      lAnk.rotation.set(-0.12 - liftL * 0.25, 0, 0);
      rAnk.rotation.set(-0.12 - liftR * 0.25, 0, 0);

      lSh.rotation.set(stride * 0.75, 0, 0.14);
      rSh.rotation.set(-stride * 0.75, 0, -0.14);
      lEl.rotation.set(-1.18, 0, 0);
      rEl.rotation.set(-1.18, 0, 0);
    } else if (pose === 'petting') {
      hips.position.set(0, 0.612, 0);
      torso.rotation.set(0.34, -0.06, 0);
      head.rotation.set(0.20 + Math.sin(t * 2.2) * 0.03, -0.05, 0.04);
      if (cloak) cloak.rotation.set(0.16 + Math.sin(t * 2.4) * 0.03, 0, 0);

      lHip.rotation.set(-0.65, 0, 0.05);
      rHip.rotation.set(-0.65, 0, -0.05);
      lKnee.rotation.set(1.15, 0, 0);
      rKnee.rotation.set(1.15, 0, 0);
      lAnk.rotation.set(-0.50, 0, 0);
      rAnk.rotation.set(-0.50, 0, 0);

      const petWave = Math.sin(t * 4.2);
      rSh.rotation.set(-0.92 + petWave * 0.13, 0.10, -0.10);
      rEl.rotation.set(-0.34 + Math.cos(t * 4.2) * 0.10, 0, 0);

      lSh.rotation.set(0.14, 0, 0.18);
      lEl.rotation.set(-0.48, 0, 0);
    } else if (pose === 'gliding') {
      const bob = Math.sin(t * 1.9) * 0.05;
      const bank = Math.sin(t * 1.15) * 0.065;
      const pitch = 0.07 + Math.cos(t * 1.4) * 0.03;

      hips.position.set(0, 0.78 + bob, 0);
      hips.rotation.set(pitch, 0, bank);
      torso.rotation.set(0.20, 0, 0);
      head.rotation.set(-0.18, Math.sin(t * 0.9) * 0.06, -bank * 0.4);
      if (cloak) cloak.rotation.set(0.48 + Math.sin(t * 6.5) * 0.08, 0, 0);

      lSh.rotation.set(-2.72, 0, -0.12);
      rSh.rotation.set(-2.72, 0, 0.12);
      lEl.rotation.set(-0.32, 0, 0);
      rEl.rotation.set(-0.32, 0, 0);

      const flutter = Math.sin(t * 2.6) * 0.06;
      lHip.rotation.set(0.46 + flutter, 0, 0.04);
      rHip.rotation.set(0.52 - flutter, 0, -0.04);
      lKnee.rotation.set(0.54, 0, 0);
      rKnee.rotation.set(0.62, 0, 0);
      lAnk.rotation.set(0.32, 0, 0);
      rAnk.rotation.set(0.32, 0, 0);

      if (gliderAttachRef.current) {
        gliderAttachRef.current.rotation.set(-0.10, 0, bank * 0.18);
      }
    } else if (pose === 'diving') {
      const swimT = t * 4.2;
      const bob = Math.sin(t * 2.2) * 0.04;
      const kick = Math.sin(t * 7.6);

      hips.position.set(0, 0.56 + bob, 0.14);
      hips.rotation.set(Math.PI * 0.44, 0, Math.sin(t * 2.0) * 0.05);
      torso.rotation.set(-0.08, 0, 0);
      head.rotation.set(-0.34, 0, 0);
      if (cloak) cloak.rotation.set(0.28 + Math.sin(t * 5.0) * 0.07, 0, 0);

      lHip.rotation.set(kick * 0.34 + 0.08, 0, 0.03);
      rHip.rotation.set(-kick * 0.34 + 0.08, 0, -0.03);
      lKnee.rotation.set(Math.max(0, -kick) * 0.35 + 0.10, 0, 0);
      rKnee.rotation.set(Math.max(0, kick) * 0.35 + 0.10, 0, 0);
      lAnk.rotation.set(0.40, 0, 0);
      rAnk.rotation.set(0.40, 0, 0);

      const sweep = Math.sin(swimT);
      const reach = Math.cos(swimT);
      lSh.rotation.set(-1.35 + reach * 0.55, 0.25 + sweep * 0.25, 0.45 + sweep * 0.35);
      rSh.rotation.set(-1.35 + reach * 0.55, -0.25 - sweep * 0.25, -0.45 - sweep * 0.35);
      lEl.rotation.set(-0.45 - Math.max(0, -sweep) * 0.45, 0, 0);
      rEl.rotation.set(-0.45 - Math.max(0, -sweep) * 0.45, 0, 0);
    } else {
      const breath = Math.sin(t * 2.1);
      const sway = Math.sin(t * 1.05);

      hips.position.set(sway * 0.008, 0.72, 0);
      torso.rotation.set(breath * 0.016, sway * 0.022, 0);
      head.rotation.set(breath * -0.014, Math.sin(t * 0.7) * 0.07, 0);
      if (cloak) cloak.rotation.set(0.06 + Math.sin(t * 2.3) * 0.025, 0, 0);

      lHip.rotation.set(0, 0, 0.022);
      rHip.rotation.set(0, 0, -0.022);
      lKnee.rotation.set(0, 0, 0);
      rKnee.rotation.set(0, 0, 0);
      lAnk.rotation.set(0, 0, -0.022);
      rAnk.rotation.set(0, 0, 0.022);

      lSh.rotation.set(breath * 0.022, 0, 0.26 + breath * 0.012);
      rSh.rotation.set(breath * 0.022, 0, -0.26 - breath * 0.012);
      lEl.rotation.set(-0.20, 0, -0.05);
      rEl.rotation.set(-0.20, 0, 0.05);
    }
  });

  return (
    <group {...props}>
      <group ref={hipsRef} position={[0, 0.72, 0]}>
        {/* Legs */}
        <HeroLeg side={1} hipRef={leftHipRef} kneeRef={leftKneeRef} ankleRef={leftAnkleRef} materials={materials} geoms={geoms} />
        <HeroLeg side={-1} hipRef={rightHipRef} kneeRef={rightKneeRef} ankleRef={rightAnkleRef} materials={materials} geoms={geoms} />

        {/* Overhead Deployed HangGlider aligned with raised gliding hands */}
        {shouldShowOverheadGlider && (
          <group ref={gliderAttachRef} position={[0, 0.735, 0.22]} rotation={[-0.10, 0, 0]}>
            <HangGlider state="deployed" />
          </group>
        )}

        {/* Sculpted Upper Body / Tunic */}
        <group ref={torsoRef}>
          {/* Sculpted LatheGeometry teal tunic torso & flared skirt */}
          <mesh geometry={geoms.torsoGeo} material={materials.tunic} castShadow receiveShadow />

          {/* Flush-fitted Pale Cream Tunic Hem Border Trim */}
          <mesh geometry={geoms.hemTrimGeo} material={materials.tunicTrim} castShadow receiveShadow />

          {/* Center Front Embroidered Chevron & Dot Accents on Hem */}
          <group position={[0, -0.114, 0.158]} rotation={[0.18, 0, 0]}>
            <mesh position={[-0.009, 0, 0]} rotation={[0, 0, -0.52]} material={materials.tunicTrim}>
              <boxGeometry args={[0.006, 0.022, 0.005]} />
            </mesh>
            <mesh position={[0.009, 0, 0]} rotation={[0, 0, 0.52]} material={materials.tunicTrim}>
              <boxGeometry args={[0.006, 0.022, 0.005]} />
            </mesh>
            <mesh position={[-0.056, -0.006, -0.008]} material={materials.tunicTrim}>
              <sphereGeometry args={[0.004, 6, 6]} />
            </mesh>
            <mesh position={[0.056, -0.006, -0.008]} material={materials.tunicTrim}>
              <sphereGeometry args={[0.004, 6, 6]} />
            </mesh>
          </group>

          {/* Cream Undershirt Neck & V-Neck Collar Trim */}
          <mesh position={[0, 0.415, 0.072]} material={materials.sleeveCream}>
            <cylinderGeometry args={[0.050, 0.058, 0.040, 14]} />
          </mesh>
          <mesh position={[-0.025, 0.390, 0.125]} rotation={[0.14, 0, -0.52]} material={materials.tunicTrim}>
            <boxGeometry args={[0.015, 0.078, 0.009]} />
          </mesh>
          <mesh position={[0.025, 0.390, 0.125]} rotation={[0.14, 0, 0.52]} material={materials.tunicTrim}>
            <boxGeometry args={[0.015, 0.078, 0.009]} />
          </mesh>

          {/* Waist Leather Belt & Contoured Buckle */}
          <mesh position={[0, 0.055, 0]} scale={[1.06, 1, 0.85]} material={materials.leather} castShadow receiveShadow>
            <cylinderGeometry args={[0.141, 0.145, 0.044, 22]} />
          </mesh>
          <mesh position={[0, 0.055, 0.126]} material={materials.buckleSilver} castShadow>
            <boxGeometry args={[0.048, 0.048, 0.014]} />
          </mesh>
          <mesh position={[0, 0.055, 0.129]} material={materials.leatherDark}>
            <boxGeometry args={[0.028, 0.030, 0.014]} />
          </mesh>

          {/* Flat Contoured Cross-Body Leather Chest Strap & Brass Buckle */}
          <mesh geometry={geoms.chestStrapGeo} material={materials.leather} castShadow receiveShadow />
          <group position={[-0.062, 0.322, 0.132]} rotation={[0.14, -0.32, -0.76]}>
            <mesh material={materials.brassBuckle} castShadow>
              <boxGeometry args={[0.038, 0.034, 0.014]} />
            </mesh>
            <mesh position={[0, 0, 0.002]} material={materials.leatherDark}>
              <boxGeometry args={[0.020, 0.018, 0.014]} />
            </mesh>
          </group>

          {/* Rounded Side Leather Satchel on Left Hip (+X) */}
          <group position={[0.188, -0.024, 0.008]} rotation={[0, Math.PI / 2, -0.10]}>
            <mesh geometry={geoms.satchelBodyGeo} material={materials.leather} castShadow receiveShadow />
            <mesh position={[0, 0.028, 0.010]} geometry={geoms.satchelFlapGeo} material={materials.leatherLight} castShadow receiveShadow />
            <mesh position={[0, -0.022, 0.042]} material={materials.leatherDark} castShadow>
              <boxGeometry args={[0.024, 0.056, 0.012]} />
            </mesh>
            <mesh position={[0, -0.022, 0.046]} material={materials.brassBuckle}>
              <boxGeometry args={[0.028, 0.020, 0.012]} />
            </mesh>
          </group>

          {/* Rounded Small Hip Pouch on Right Hip (-X) */}
          <group position={[-0.172, 0.004, 0.015]} rotation={[0, -Math.PI / 2, 0.08]}>
            <mesh geometry={geoms.pouchBodyGeo} material={materials.leather} castShadow receiveShadow />
            <mesh position={[0, 0.022, 0.007]} geometry={geoms.pouchFlapGeo} material={materials.leatherLight} castShadow />
            <mesh position={[0, 0.002, 0.032]} material={materials.brassBuckle}>
              <sphereGeometry args={[0.0075, 8, 8]} />
            </mesh>
          </group>

          {/* Continuous Tailored Olive-Taupe Cloak Shoulder Mantle + Twin Gold Clasps (NO detached collar torus!) */}
          <mesh geometry={geoms.mantleGeo} material={materials.cloak} castShadow receiveShadow />
          <mesh position={[-0.036, 0.412, 0.128]} rotation={[Math.PI / 2 - 0.1, 0, 0.12]} material={materials.goldClasp} castShadow>
            <cylinderGeometry args={[0.016, 0.016, 0.012, 14]} />
          </mesh>
          <mesh position={[0.036, 0.412, 0.128]} rotation={[Math.PI / 2 - 0.1, 0, -0.12]} material={materials.goldClasp} castShadow>
            <cylinderGeometry args={[0.016, 0.016, 0.012, 14]} />
          </mesh>
          <mesh position={[0, 0.408, 0.132]} rotation={[0, 0, Math.PI / 2]} material={materials.goldClasp}>
            <cylinderGeometry args={[0.0045, 0.0045, 0.068, 8]} />
          </mesh>

          {/* Sculpted Draped Cloak Back Capelet with Cream Diamond Trim (tucked cleanly under collar mantle) */}
          <group ref={cloakBackRef} position={[0, 0.392, -0.146]} rotation={[0.08, 0, 0]}>
            <mesh geometry={geoms.capeGeo} material={materials.cloak} castShadow receiveShadow />
            {/* Pale Cream Diamond & Flanking Accent Trim */}
            <group position={[0, -0.30, -0.059]} rotation={[0.14, 0, 0]}>
              <mesh rotation={[0, 0, Math.PI / 4]} material={materials.cloakTrim}>
                <boxGeometry args={[0.054, 0.054, 0.008]} />
              </mesh>
              <mesh position={[0, 0, -0.003]} rotation={[0, 0, Math.PI / 4]} material={materials.cloak}>
                <boxGeometry args={[0.028, 0.028, 0.010]} />
              </mesh>
              <mesh position={[-0.060, 0.016, 0.008]} rotation={[0, -0.25, Math.PI / 4]} material={materials.cloakTrim}>
                <boxGeometry args={[0.016, 0.016, 0.007]} />
              </mesh>
              <mesh position={[0.060, 0.016, 0.008]} rotation={[0, 0.25, Math.PI / 4]} material={materials.cloakTrim}>
                <boxGeometry args={[0.016, 0.016, 0.007]} />
              </mesh>
            </group>
          </group>

          {/* Collapsed HangGlider strapped diagonally across the back */}
          {shouldShowBackCollapsedGlider && (
            <group position={[0, 0.22, -0.19]} rotation={[0.08, 0.12, -0.78]} scale={0.72}>
              <HangGlider state="collapsed" />
            </group>
          )}

          {/* Smooth Tapered Organic Arms */}
          <HeroArm side={1} shoulderRef={leftShoulderRef} elbowRef={leftElbowRef} materials={materials} geoms={geoms} />
          <HeroArm side={-1} shoulderRef={rightShoulderRef} elbowRef={rightElbowRef} materials={materials} geoms={geoms} />

          {/* Head, Face, Sculpted Bangs & Continuous Tailored Hood (tucked low into collar) */}
          <group ref={headRef} position={[0, 0.436, 0.010]}>
            {/* Short sturdy neck tucked cleanly inside the rolled collar */}
            <mesh position={[0, 0.024, 0]} material={materials.skinShade} castShadow receiveShadow>
              <cylinderGeometry args={[0.054, 0.062, 0.068, 14]} />
            </mesh>

            {/* Single Continuous Sculpted Stylized Head */}
            <mesh geometry={geoms.headGeo} material={materials.skin} castShadow receiveShadow />

            {/* Soft Rounded Ears tucked neatly inside hood */}
            {[-1, 1].map((side) => (
              <mesh
                key={`ear-${side}`}
                position={[side * 0.118, 0.158, -0.008]}
                rotation={[0, side * 0.25, 0]}
                scale={[0.55, 1.15, 0.85]}
                material={materials.skinShade}
              >
                <sphereGeometry args={[0.022, 8, 8]} />
              </mesh>
            ))}

            {/* Soft Cheek Blush */}
            {[-1, 1].map((side) => (
              <mesh
                key={`blush-${side}`}
                position={[side * 0.068, 0.136, 0.115]}
                rotation={[0, side * 0.48, 0]}
                scale={[1.45, 0.72, 0.28]}
                material={materials.cheekBlush}
              >
                <sphereGeometry args={[0.012, 10, 8]} />
              </mesh>
            ))}

            {/* Subtle Sculpted Nose */}
            <mesh position={[0, 0.146, 0.136]} scale={[0.8, 0.75, 0.95]} material={materials.skinShade} castShadow>
              <sphereGeometry args={[0.009, 10, 8]} />
            </mesh>

            {/* Warm Gentle Smile */}
            <mesh position={[0, 0.124, 0.126]} geometry={geoms.smileGeo} material={materials.lipWarm} />

            {/* Expressive Stylized Eyes, Crisp Lash Arch & Slender Curved Eyebrows */}
            {[-1, 1].map((side) => (
              <group key={side} position={[side * 0.044, 0.166, 0.124]} rotation={[0, side * 0.14, 0]} scale={1.16}>
                {/* Almond Sclera */}
                <mesh geometry={geoms.eyeScleraGeo} material={materials.eyeWhite} />
                {/* Upper Dark Lash Curve */}
                <mesh position={[0, 0.001, 0.002]} scale={[side, 1, 1]} geometry={geoms.lashGeo} material={materials.lashDark} />
                {/* Dark Teal Outer Iris Ring */}
                <mesh position={[0, -0.001, 0.0055]} scale={[0.92, 1.04, 0.24]} material={materials.eyeIrisDark}>
                  <sphereGeometry args={[0.0135, 14, 12]} />
                </mesh>
                {/* Bright Teal-Green Iris */}
                <mesh position={[0, -0.002, 0.0062]} scale={[0.92, 1.04, 0.24]} material={materials.eyeIris}>
                  <sphereGeometry args={[0.0118, 14, 12]} />
                </mesh>
                {/* Crisp Dark Pupil */}
                <mesh position={[0, -0.001, 0.0078]} scale={[0.9, 1.0, 0.24]} material={materials.eyePupil}>
                  <sphereGeometry args={[0.0070, 12, 10]} />
                </mesh>
                {/* Clean White Catchlights */}
                <mesh position={[0.0046, 0.0046, 0.0094]} material={materials.eyeCatchlight}>
                  <sphereGeometry args={[0.0036, 8, 8]} />
                </mesh>
                <mesh position={[-0.0040, -0.0040, 0.0092]} material={materials.eyeCatchlight}>
                  <sphereGeometry args={[0.0018, 6, 6]} />
                </mesh>
                {/* Slender Curved Eyebrow */}
                <mesh position={[0, 0.025, 0.002]} scale={[side, 1, 1]} geometry={geoms.browGeo} material={materials.hairDark} />
              </group>
            ))}

            {/* Soft Sculpted Hair Fringe & Side Locks (tucked cleanly inside hood opening) */}
            <group>
              <mesh position={[0, 0.184, -0.004]} material={materials.hairDark}>
                <sphereGeometry args={[0.124, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56]} />
              </mesh>
              <mesh geometry={geoms.bangsMainRight} material={materials.hairHighlight} castShadow />
              <mesh geometry={geoms.bangsSecondaryRight} material={materials.hair} castShadow />
              <mesh geometry={geoms.bangsCenterTip} material={materials.hair} castShadow />
              <mesh geometry={geoms.bangsLeftSweep} material={materials.hairHighlight} castShadow />
              <mesh geometry={geoms.bangsLeftAccent} material={materials.hair} castShadow />
              <mesh geometry={geoms.sideLockLeft} material={materials.hair} castShadow />
              <mesh geometry={geoms.sideLockRight} material={materials.hair} castShadow />
            </group>

            {/* Continuous Tailored Soft Olive-Taupe Hood (open front, flowing down into shoulder cowl) */}
            <group position={[0, 0.192, -0.012]}>
              <mesh geometry={geoms.hoodOuterGeo} material={materials.cloak} castShadow receiveShadow />
              <mesh geometry={geoms.hoodInnerGeo} material={materials.cloakInner} />
            </group>

            {/* Diving Goggles (visible only in 'diving' pose) */}
            <DivingGoggles visible={pose === 'diving'} materials={materials} />
          </group>
        </group>
      </group>
    </group>
  );
}

export default ExplorerHero;
