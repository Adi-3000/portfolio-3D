import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  getToonGradient,
  getPainterlyGrassTexture,
  getPainterlyGrassBump,
  getWoodPlankTexture,
  getWoodBumpTexture,
  getMossyStoneTexture,
  getStoneBumpTexture,
  getEarthStrataTexture,
  getWaterCausticsTexture,
  getWaterFoamTexture,
} from '../utils/stylizedMaterials.js';

// --- Deterministic math helpers (never allocate inside useFrame) ---
const clamp = (v, min, max) => (v < min ? min : v > max ? max : v);
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
const lerp = (a, b, t) => a + (b - a) * t;

const boxDist = (x, z, cx, cz, hx, hz) => {
  const dx = Math.max(0, Math.abs(x - cx) - hx);
  const dz = Math.max(0, Math.abs(z - cz) - hz);
  return Math.hypot(dx, dz);
};

// Stream centerline starting from a mossy spring rock pool on the upper/central-east slope
// (near the foot of the Lookout Tower hill), curving past the meadow/campfire edge,
// passing cleanly under the wooden footbridge, and emptying into the SE turquoise bay
export const STREAM_CONTROL_POINTS = [
  [8.6, -6.4],
  [7.2, -2.2],
  [6.2, 1.8],
  [4.8, 5.4],
  [3.6, 8.4],
  [3.2, 10.8],
];

// Path centerlines matching tightened world layout so terrain vertex colors blend warmly along all 5 routes
export const PATH_POLYLINES = [
  // 1. Campfire <-> West Valley Crop Farm open front archway (-10.45, 0, 4.0)
  [
    [-1.8, 1.0],
    [-5.6, 2.0],
    [-8.6, 3.2],
    [-10.45, 4.0],
  ],
  // 2. Campfire <-> East Orchard Chicken Farm open front gate (10.35, 0, 1.4) via stepping-stone ford at (6.2, 1.8)
  [
    [1.8, 0.8],
    [3.8, 1.2],
    [6.2, 1.8],
    [8.4, 1.6],
    [10.35, 1.4],
  ],
  // 3. Campfire <-> NW Sacred Grove Rune Shrine bottom step (-12.3, 0.7, -10.4)
  [
    [-1.6, -1.0],
    [-5.2, -4.6],
    [-8.8, -8.2],
    [-12.3, -10.4],
  ],
  // 4. Campfire <-> NE High Ridge Lookout Tower ladder entrance (11.9, 2.6, -11.6)
  [
    [1.5, -1.0],
    [4.8, -4.4],
    [8.2, -7.8],
    [10.6, -10.4],
    [11.9, -11.6],
  ],
  // 5. Campfire -> WoodenFootbridge -> South Cove Fishing Pier entry planks (8.0, 0, 10.75)
  [
    [0.8, 2.2],
    [1.4, 5.2],
    [2.2, 8.0],
    [5.0, 8.8],
    [6.4, 9.6],
    [8.0, 10.75],
  ],
];

function distToPolyline2D(x, z, pts) {
  let minD2 = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i];
    const [bx, bz] = pts[i + 1];
    const abx = bx - ax;
    const abz = bz - az;
    const len2 = abx * abx + abz * abz || 1e-6;
    const t = clamp(((x - ax) * abx + (z - az) * abz) / len2, 0, 1);
    const px = ax + abx * t;
    const pz = az + abz * t;
    const dx = x - px;
    const dz = z - pz;
    const d2 = dx * dx + dz * dz;
    if (d2 < minD2) minD2 = d2;
  }
  return Math.sqrt(minD2);
}

function distToAnyPath(x, z) {
  let d = Infinity;
  for (let i = 0; i < PATH_POLYLINES.length; i++) {
    const pd = distToPolyline2D(x, z, PATH_POLYLINES[i]);
    if (pd < d) d = pd;
  }
  return d;
}

function buildStreamSamples(samplesPerSeg = 18) {
  const curve = new THREE.CatmullRomCurve3(
    STREAM_CONTROL_POINTS.map(([x, z]) => new THREE.Vector3(x, 0, z)),
    false,
    'catmullrom',
    0.45
  );
  const pts = curve.getPoints((STREAM_CONTROL_POINTS.length - 1) * samplesPerSeg);
  return pts.map((p) => [p.x, p.z]);
}

const STREAM_SAMPLES = buildStreamSamples();

export function distToStream(x, z) {
  let minD2 = Infinity;
  let closestT = 0;
  const n = STREAM_SAMPLES.length;
  for (let i = 0; i < n - 1; i++) {
    const [ax, az] = STREAM_SAMPLES[i];
    const [bx, bz] = STREAM_SAMPLES[i + 1];
    const abx = bx - ax;
    const abz = bz - az;
    const len2 = abx * abx + abz * abz || 1e-6;
    const t = clamp(((x - ax) * abx + (z - az) * abz) / len2, 0, 1);
    const px = ax + abx * t;
    const pz = az + abz * t;
    const dx = x - px;
    const dz = z - pz;
    const d2 = dx * dx + dz * dz;
    if (d2 < minD2) {
      minD2 = d2;
      closestT = (i + t) / (n - 1);
    }
  }
  return { dist: Math.sqrt(minD2), t: closestT };
}

// Polar center chosen inside main meadow so the South Cove cutout [2.4..]x[10.2..] is star-shaped
export const POLAR_CX = -1.5;
export const POLAR_CZ = -1.5;
export const BAY_X = 2.4;
export const BAY_Z = 10.2;

export function getIslandBoundaryRadius(theta) {
  const dx = Math.cos(theta);
  const dz = Math.sin(theta);

  // Tightened ~1.45x superellipse outer boundary (rx = 25.6, rz = 22.8)
  const wobble =
    0.024 * Math.sin(5 * theta + 0.4) +
    0.015 * Math.cos(9 * theta - 0.7) +
    0.008 * Math.sin(13 * theta + 1.2);
  const target = 1 + wobble;

  let lo = 5;
  let hi = 38;
  for (let i = 0; i < 14; i++) {
    const mid = 0.5 * (lo + hi);
    const x = POLAR_CX + mid * dx;
    const z = POLAR_CZ + mid * dz;
    const val = Math.pow(Math.pow(Math.abs(x) / 25.6, 4.2) + Math.pow(Math.abs(z) / 22.8, 4.2), 1 / 4.2);
    if (val < target) lo = mid;
    else hi = mid;
  }
  let rMax = 0.5 * (lo + hi);

  // Carve South Cove ocean bay cutout for x > 2.4, z > 10.2,
  // and tuck the SE east-side island shoulder cleanly to x = 17.2 at z = 10.2
  // so FishingAndDiveZone ([2.4..17.2] x [10.2..22.0]) sits 100% flush with zero overhang.
  if (dx > 1e-4 && dz > 1e-4) {
    const tx = (BAY_X - POLAR_CX) / dx;
    const zAtX = POLAR_CZ + tx * dz;
    if (zAtX >= BAY_Z - 0.05) {
      const shoreRipple = 0.06 * Math.sin(zAtX * 1.4);
      rMax = Math.min(rMax, tx + shoreRipple / dx);
    }
    const tz = (BAY_Z - POLAR_CZ) / dz;
    const xAtZ = POLAR_CX + tz * dx;
    if (xAtZ >= BAY_X - 0.05) {
      const shoreRipple = 0.06 * Math.cos(xAtZ * 1.3);
      rMax = Math.min(rMax, tz + shoreRipple / dz);
    }
  }

  // Smoothly tuck the eastern flank (x > 17.5) inward as z approaches BAY_Z (10.2)
  // keeping ChickenFarm at (13.8, 1.4) well inside solid grass
  const edgeX = POLAR_CX + rMax * dx;
  const edgeZ = POLAR_CZ + rMax * dz;
  if (edgeX > 17.4 && edgeZ > 6.2) {
    const zTaper = smoothstep(6.2, BAY_Z, edgeZ);
    const maxAllowedX = lerp(25.6, 17.45, zTaper);
    if (edgeX > maxAllowedX && dx > 1e-4) {
      rMax = Math.min(rMax, (maxAllowedX - POLAR_CX) / dx);
    }
  }

  // Keep the southern edge at x = 2.4 aligned with the pond front at z = 22.0
  if (edgeZ > 21.95 && edgeX > -4.0) {
    const xTaper = smoothstep(-4.0, BAY_X, edgeX);
    const maxAllowedZ = lerp(22.8, 22.0, xTaper);
    if (edgeZ > maxAllowedZ && dz > 1e-4) {
      rMax = Math.min(rMax, (maxAllowedZ - POLAR_CZ) / dz);
    }
  }

  return rMax;
}

export function getTerrainElevation(x, z) {
  // 1. Northwest Sacred Grove Terrace: flat y = 0.7 around (-13.0, -12.5)
  const dNW = boxDist(x, z, -13.0, -12.5, 4.2, 4.2);
  const wNW = 1 - smoothstep(0, 3.4, dNW);

  // 2. Northeast High Ridge: flat y = 2.6 around (13.2, -13.0) for HangGlider launches
  const dNE = Math.max(0, Math.hypot(x - 13.2, z - -13.0) - 4.8);
  const wNE = 1 - smoothstep(0, 4.6, dNE);

  // 3. Rear cliff backdrop gentle rise behind NW terrace & NE ridge
  const rearNW = smoothstep(-16.5, -21.0, z) * (1 - smoothstep(-4.0, 2.0, x)) * 1.4;
  const rearNE = smoothstep(-17.0, -21.5, z) * smoothstep(5.0, 11.0, x) * 0.9;

  let y = Math.max(0.7 * wNW + rearNW, 2.6 * wNE + rearNE);

  // Gentle organic meadow micro-undulation strictly outside flat zone pads
  const dCenter = Math.max(0, Math.hypot(x, z - 0.5) - 5.2);
  const dCrop = boxDist(x, z, -14.2, 3.2, 4.3, 3.9);
  const dChicken = boxDist(x, z, 14.2, 2.8, 3.4, 3.0);
  const dTerrace = boxDist(x, z, -13.0, -12.5, 4.2, 4.2);
  const dHill = Math.max(0, Math.hypot(x - 13.2, z - -13.0) - 4.9);

  const flatMask =
    smoothstep(0, 1.6, dCenter) *
    smoothstep(0, 1.4, dCrop) *
    smoothstep(0, 1.4, dChicken) *
    smoothstep(0, 1.2, dTerrace) *
    smoothstep(0, 1.6, dHill);

  // Lock West Valley & East Orchard pads cleanly to y = 0
  const westPadLock = 1 - smoothstep(0, 1.4, dCrop);
  const eastPadLock = 1 - smoothstep(0, 1.4, boxDist(x, z, 13.8, 1.4, 4.2, 3.8));
  y = lerp(y, 0, Math.max(westPadLock, eastPadLock));

  // Gentle pastoral rolling hillocks across the broad meadows (protected away from bay & stream)
  const bayKeepFlat = 1 - smoothstep(BAY_X - 2.6, BAY_X - 0.6, x) * smoothstep(BAY_Z - 2.6, BAY_Z - 0.6, z);
  const micro =
    (0.32 * Math.sin(x * 0.2 + z * 0.15) +
      0.2 * Math.cos(x * 0.31 - z * 0.25) +
      0.18 * Math.sin(x * 0.12 - z * 0.18 + 1.1)) *
    flatMask *
    bayKeepFlat;
  y += Math.max(-0.22, micro);

  // Slope down gently along South Cove shoreline into water (y = -0.38 at edge)
  const nearBayX = smoothstep(BAY_X - 0.7, BAY_X + 0.07, x) * smoothstep(BAY_Z - 0.75, BAY_Z, z);
  const nearBayZ = smoothstep(BAY_Z - 0.7, BAY_Z + 0.05, z) * smoothstep(BAY_X - 0.7, BAY_X, x);
  const bayShore = Math.max(nearBayX, nearBayZ);
  y = lerp(y, -0.38, bayShore);

  // Carve mossy spring pool at (8.6, -6.4) and meandering shallow stream channel
  const springDist = Math.hypot(x - 8.6, z - -6.4);
  const springCut = 1 - smoothstep(0.7, 1.45, springDist);

  const { dist: streamD, t: streamT } = distToStream(x, z);
  const streamWidth = 0.62 + 0.1 * Math.sin(streamT * Math.PI * 5);
  const channelCut = Math.max(springCut, 1 - smoothstep(streamWidth * 0.55, streamWidth + 0.45, streamD));
  if (channelCut > 0.001) {
    const bedDepth = lerp(-0.38, -0.52, streamT);
    y = Math.min(y, lerp(y, bedDepth, channelCut));
  }

  return { y, channelCut, streamD, streamT, bayShore, wNW, wNE };
}

/**
 * Standalone reusable arched timber footbridge with hand-painted wood planks,
 * chamfered posts, and sagging rope railings, grounded at y = 0.
 * Spans along X (~2.9m long, ~1.35m wide along Z).
 */
export function WoodenFootbridge({ ...props }) {
  const { planks, stringers, ropes, capGeo, postGeo } = useMemo(() => {
    const span = 2.9;
    const halfSpan = span * 0.5;
    const archPeak = 0.34;
    const plankCount = 13;
    const width = 1.32;

    const archY = (x) => archPeak * (1 - (x / halfSpan) * (x / halfSpan));

    const plankList = [];
    for (let i = 0; i < plankCount; i++) {
      const t = (i + 0.5) / plankCount;
      const x = -halfSpan + t * span;
      const y = archY(x) + 0.045;
      const slope = (-2 * archPeak * x) / (halfSpan * halfSpan);
      const rotZ = Math.atan(slope);
      const shade = i % 3 === 0 ? '#F7F1E8' : '#FFFFFF';
      plankList.push({ x, y, rotZ, shade, wVar: ((i * 7) % 3) * 0.025 });
    }

    // Curved arched stringer beam geometry (left & right)
    const buildStringerGeo = () => {
      const shape = new THREE.Shape();
      const segs = 16;
      for (let i = 0; i <= segs; i++) {
        const x = -halfSpan + (i / segs) * span;
        const y = archY(x) + 0.02;
        if (i === 0) shape.moveTo(x, y);
        else shape.lineTo(x, y);
      }
      for (let i = segs; i >= 0; i--) {
        const x = -halfSpan + (i / segs) * span;
        const y = Math.max(-0.02, archY(x) - 0.11);
        shape.lineTo(x, y);
      }
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.11,
        bevelEnabled: true,
        bevelThickness: 0.016,
        bevelSize: 0.013,
        bevelSegments: 2,
      });
      geo.translate(0, 0, -0.055);
      return geo;
    };

    // Chamfered octagonal timber post & pyramidal bevelled cap
    const chamferedPostGeo = new THREE.CylinderGeometry(0.072, 0.082, 1, 8);
    const chamferedCapGeo = new THREE.CylinderGeometry(0.068, 0.098, 0.06, 8);

    // Sagging catenary rope geometry between post tops
    const buildRopeGeo = (zPos) => {
      const pts = [];
      const postX = halfSpan - 0.14;
      const segs = 28;
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const x = lerp(-postX, postX, u);
        const localSeg = (u * 2) % 1;
        const sag = 4 * localSeg * (1 - localSeg) * 0.1;
        const baseTop = lerp(0.74, 0.96, 1 - Math.abs(u * 2 - 1));
        pts.push(new THREE.Vector3(x, baseTop - sag, zPos));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      return new THREE.TubeGeometry(curve, 30, 0.028, 8, false);
    };

    return {
      planks: plankList,
      stringers: buildStringerGeo(),
      ropes: [buildRopeGeo(width * 0.48), buildRopeGeo(-width * 0.48)],
      capGeo: chamferedCapGeo,
      postGeo: chamferedPostGeo,
    };
  }, []);

  const materials = useMemo(() => {
    const plankMap = getWoodPlankTexture('plank', 1, 1);
    const plankBump = getWoodBumpTexture('plank', 1, 1);
    const darkMap = getWoodPlankTexture('dark', 1, 1);
    const darkBump = getWoodBumpTexture('dark', 1, 1);

    return {
      plankMap,
      plankBump,
      stringerMat: new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        map: darkMap,
        bumpMap: darkBump,
        bumpScale: 0.028,
        roughness: 0.84,
        metalness: 0,
      }),
      postMat: new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        map: darkMap,
        bumpMap: darkBump,
        bumpScale: 0.028,
        roughness: 0.84,
        metalness: 0,
      }),
      capMat: new THREE.MeshStandardMaterial({
        color: '#F5EDE2',
        map: darkMap,
        bumpMap: darkBump,
        bumpScale: 0.024,
        roughness: 0.82,
        metalness: 0,
      }),
      ropeMat: new THREE.MeshStandardMaterial({
        color: '#DFBA82',
        roughness: 0.88,
        metalness: 0,
      }),
    };
  }, []);

  const postPositions = useMemo(
    () => [
      [-1.31, 0, 0.63, 0.82],
      [0, 0.3, 0.63, 0.74],
      [1.31, 0, 0.63, 0.82],
      [-1.31, 0, -0.63, 0.82],
      [0, 0.3, -0.63, 0.74],
      [1.31, 0, -0.63, 0.82],
    ],
    []
  );

  return (
    <group {...props}>
      {/* Two curved arched timber stringers */}
      <mesh geometry={stringers} material={materials.stringerMat} position={[0, 0, 0.5]} castShadow receiveShadow />
      <mesh geometry={stringers} material={materials.stringerMat} position={[0, 0, -0.5]} castShadow receiveShadow />

      {/* Transverse deck planks with hand-painted wood grain */}
      {planks.map((p, idx) => (
        <mesh
          key={idx}
          position={[p.x, p.y, 0]}
          rotation={[0, 0, p.rotZ]}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[0.19, 0.06, 1.32 + p.wVar]} />
          <meshStandardMaterial
            color={p.shade}
            map={materials.plankMap}
            bumpMap={materials.plankBump}
            bumpScale={0.026}
            roughness={0.82}
            metalness={0}
          />
        </mesh>
      ))}

      {/* Chamfered timber railing posts grounded cleanly at y = 0 (or arch deck) */}
      {postPositions.map(([px, baseY, pz, h], idx) => (
        <group key={idx} position={[px, baseY, pz]}>
          <mesh
            geometry={postGeo}
            material={materials.postMat}
            position={[0, h * 0.5, 0]}
            scale={[1, h, 1]}
            rotation={[0, Math.PI / 8, 0]}
            castShadow
            receiveShadow
          />
          {/* Chamfered bevel post cap */}
          <mesh
            geometry={capGeo}
            material={materials.capMat}
            position={[0, h + 0.028, 0]}
            rotation={[0, Math.PI / 8, 0]}
            castShadow
          />
          {/* Rope lash rings */}
          <mesh position={[0, h - 0.08, 0]} rotation={[Math.PI / 2, 0, 0]} material={materials.ropeMat}>
            <torusGeometry args={[0.086, 0.021, 7, 14]} />
          </mesh>
          <mesh position={[0, h - 0.125, 0]} rotation={[Math.PI / 2, 0, 0]} material={materials.ropeMat}>
            <torusGeometry args={[0.084, 0.017, 7, 14]} />
          </mesh>
        </group>
      ))}

      {/* Draped rope railings */}
      {ropes.map((geo, idx) => (
        <mesh key={idx} geometry={geo} material={materials.ropeMat} castShadow />
      ))}
    </group>
  );
}

/**
 * Stylized golden-hour sky dome, soft layered misty mountain silhouettes,
 * and multi-puff drifting volumetric clouds with toon shading.
 */
export function GoldenHourSky({ ...props }) {
  const cloudsGroupRef = useRef();

  const skyShaderMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          uTopColor: { value: new THREE.Color('#6FB3E0') },
          uMidColor: { value: new THREE.Color('#B7DCF0') },
          uHorizonColor: { value: new THREE.Color('#FCE0AA') },
          uUnderColor: { value: new THREE.Color('#E8BD84') },
          uSunColor: { value: new THREE.Color('#FFF5D6') },
          uSunDir: { value: new THREE.Vector3(-0.42, -0.18, -0.89).normalize() },
        },
        vertexShader: `
          varying vec3 vWorldDir;
          void main() {
            vec4 worldPos = modelMatrix * vec4(position, 1.0);
            vWorldDir = normalize(position);
            gl_Position = projectionMatrix * viewMatrix * worldPos;
          }
        `,
        fragmentShader: `
          uniform vec3 uTopColor;
          uniform vec3 uMidColor;
          uniform vec3 uHorizonColor;
          uniform vec3 uUnderColor;
          uniform vec3 uSunColor;
          uniform vec3 uSunDir;
          varying vec3 vWorldDir;
          void main() {
            vec3 dir = normalize(vWorldDir);
            // Map across both downward isometric angles (-0.75..-0.2) and eye-level horizons
            float h = clamp(dir.y, -0.95, 1.0);
            vec3 col = mix(uUnderColor, uHorizonColor, smoothstep(-0.78, -0.44, h));
            col = mix(col, uMidColor, smoothstep(-0.46, -0.16, h));
            col = mix(col, uTopColor, smoothstep(-0.18, 0.28, h));
            float sunDot = max(dot(dir, uSunDir), 0.0);
            col += uSunColor * pow(sunDot, 5.0) * 0.18;
            col += uSunColor * pow(sunDot, 24.0) * 0.25;
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      }),
    []
  );

  // Soft continuous layered misty mountain silhouette rings framed for 35-42° isometric view
  const mountainLayers = useMemo(() => {
    const configs = [
      { radius: 78, baseY: -34, amp: 24.0, freqOffset: 0.4, ridgeColor: '#B8C9D8', mistColor: '#F6DBB5', opacity: 0.72 },
      { radius: 68, baseY: -31, amp: 19.5, freqOffset: 1.7, ridgeColor: '#A2B7CB', mistColor: '#F3D6AE', opacity: 0.78 },
      { radius: 58, baseY: -28, amp: 15.0, freqOffset: 3.1, ridgeColor: '#8FA4BA', mistColor: '#ECCFA8', opacity: 0.82 },
    ];

    return configs.map((cfg) => {
      const segs = 128;
      const positions = [];
      const uvs = [];
      const indices = [];

      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const theta = u * Math.PI * 2;
        const x = Math.cos(theta) * cfg.radius;
        const z = Math.sin(theta) * cfg.radius;

        // Smooth multi-octave rolling mountain ridge profile
        const h1 = Math.sin(theta * 5 + cfg.freqOffset) * 0.45 + 0.5;
        const h2 = Math.sin(theta * 11 - cfg.freqOffset * 1.4) * 0.25 + 0.25;
        const h3 = Math.cos(theta * 19 + cfg.freqOffset * 0.7) * 0.12 + 0.12;
        const ridgeH = cfg.amp * (0.28 + 0.72 * Math.pow((h1 + h2 + h3) / 1.45, 1.35));

        positions.push(x, cfg.baseY, z);
        positions.push(x, cfg.baseY + ridgeH, z);
        uvs.push(u, 0, u, 1);
      }

      for (let i = 0; i < segs; i++) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, c, b, b, c, d);
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();

      const mat = new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        transparent: true,
        depthWrite: false,
        uniforms: {
          uRidgeColor: { value: new THREE.Color(cfg.ridgeColor) },
          uMistColor: { value: new THREE.Color(cfg.mistColor) },
          uOpacity: { value: cfg.opacity },
        },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform vec3 uRidgeColor;
          uniform vec3 uMistColor;
          uniform float uOpacity;
          varying vec2 vUv;
          void main() {
            vec3 col = mix(uMistColor, uRidgeColor, smoothstep(0.15, 0.9, vUv.y));
            float bottomFade = smoothstep(0.0, 0.22, vUv.y);
            float topSoft = 1.0 - smoothstep(0.92, 1.0, vUv.y) * 0.2;
            gl_FragColor = vec4(col, uOpacity * bottomFade * topSoft);
          }
        `,
      });

      return { geo, mat };
    });
  }, []);

  // Multi-puff golden-hour volumetric cloud clusters (fog: false so horizon clouds stay creamy)
  const cloudMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#FFF9EE',
        emissive: '#FFD6A0',
        emissiveIntensity: 0.32,
        roughness: 0.92,
        metalness: 0,
        fog: false,
      }),
    []
  );

  const cloudDefs = useMemo(
    () => [
      { angle: 0.3, radius: 44, y: 1.5, scale: 1.35, puffs: [
        { p: [0, 0.42, 0], r: 2.1, s: [1.2, 0.9, 1.0] },
        { p: [-1.85, 0.05, 0.2], r: 1.5, s: [1.15, 0.82, 0.95] },
        { p: [1.9, 0.08, -0.15], r: 1.6, s: [1.2, 0.85, 1.0] },
        { p: [0.72, 0.95, 0.28], r: 1.4, s: [1.0, 0.95, 0.95] },
        { p: [-0.88, 0.78, -0.22], r: 1.32, s: [1.05, 0.9, 0.95] },
        { p: [0.05, -0.18, 0.05], r: 1.9, s: [1.75, 0.45, 1.05] },
      ]},
      { angle: 1.15, radius: 42, y: 4.5, scale: 1.15, puffs: [
        { p: [0, 0.35, 0], r: 1.85, s: [1.15, 0.9, 1.0] },
        { p: [-1.6, 0.0, 0.15], r: 1.35, s: [1.1, 0.8, 0.95] },
        { p: [1.55, 0.08, -0.1], r: 1.4, s: [1.15, 0.85, 0.95] },
        { p: [0.45, 0.82, 0.2], r: 1.2, s: [1.0, 0.95, 0.9] },
        { p: [-0.2, -0.15, 0], r: 1.6, s: [1.65, 0.42, 1.0] },
      ]},
      { angle: 2.05, radius: 46, y: 0.5, scale: 1.45, puffs: [
        { p: [0, 0.45, 0], r: 2.2, s: [1.25, 0.92, 1.0] },
        { p: [-2.05, 0.05, 0.25], r: 1.55, s: [1.15, 0.82, 1.0] },
        { p: [2.1, 0.1, -0.2], r: 1.65, s: [1.2, 0.85, 1.0] },
        { p: [0.8, 1.0, 0.25], r: 1.45, s: [1.0, 0.95, 0.95] },
        { p: [-0.95, 0.8, -0.2], r: 1.38, s: [1.05, 0.9, 0.95] },
        { p: [0, -0.2, 0], r: 2.0, s: [1.85, 0.44, 1.1] },
      ]},
      { angle: 2.95, radius: 44, y: 3.8, scale: 1.25, puffs: [
        { p: [0, 0.38, 0], r: 1.9, s: [1.15, 0.9, 1.0] },
        { p: [-1.7, 0.02, 0.1], r: 1.4, s: [1.15, 0.82, 0.95] },
        { p: [1.65, 0.06, -0.12], r: 1.45, s: [1.15, 0.84, 0.95] },
        { p: [-0.6, 0.82, 0.15], r: 1.25, s: [1.0, 0.95, 0.9] },
        { p: [0.1, -0.15, 0], r: 1.7, s: [1.65, 0.44, 1.0] },
      ]},
      { angle: 3.85, radius: 45, y: 0.2, scale: 1.38, puffs: [
        { p: [0, 0.4, 0], r: 2.0, s: [1.2, 0.9, 1.0] },
        { p: [-1.8, 0.0, 0.2], r: 1.45, s: [1.15, 0.82, 0.95] },
        { p: [1.85, 0.05, -0.18], r: 1.5, s: [1.18, 0.84, 0.95] },
        { p: [0.65, 0.9, 0.22], r: 1.32, s: [1.0, 0.95, 0.92] },
        { p: [-0.1, -0.18, 0], r: 1.8, s: [1.7, 0.42, 1.05] },
      ]},
      { angle: 4.75, radius: 41, y: 2.4, scale: 1.22, puffs: [
        { p: [0, 0.36, 0], r: 1.85, s: [1.2, 0.9, 1.0] },
        { p: [-1.55, 0.0, 0.18], r: 1.32, s: [1.1, 0.82, 0.95] },
        { p: [1.6, 0.04, -0.12], r: 1.38, s: [1.15, 0.84, 0.95] },
        { p: [0.5, 0.85, 0.18], r: 1.22, s: [1.0, 0.95, 0.9] },
        { p: [0, -0.15, 0], r: 1.65, s: [1.6, 0.42, 1.0] },
      ]},
      { angle: 5.55, radius: 44, y: 1.2, scale: 1.42, puffs: [
        { p: [0, 0.44, 0], r: 2.1, s: [1.22, 0.92, 1.0] },
        { p: [-1.9, 0.04, 0.2], r: 1.5, s: [1.15, 0.82, 0.95] },
        { p: [1.95, 0.08, -0.15], r: 1.55, s: [1.2, 0.85, 0.98] },
        { p: [-0.75, 0.86, -0.18], r: 1.32, s: [1.02, 0.92, 0.94] },
        { p: [0.7, 0.92, 0.22], r: 1.35, s: [1.0, 0.94, 0.94] },
        { p: [0, -0.2, 0], r: 1.9, s: [1.75, 0.44, 1.05] },
      ]},
    ],
    []
  );

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    if (cloudsGroupRef.current) {
      cloudsGroupRef.current.rotation.y += dt * 0.014;
      cloudsGroupRef.current.position.y = Math.sin(clock.elapsedTime * 0.25) * 0.22;
    }
  });

  return (
    <group {...props}>
      {/* Golden-hour atmospheric sky sphere */}
      <mesh material={skyShaderMat} frustumCulled={false}>
        <sphereGeometry args={[96, 40, 24]} />
      </mesh>

      {/* Soft layered misty mountain silhouettes */}
      {mountainLayers.map((layer, lIdx) => (
        <mesh key={lIdx} geometry={layer.geo} material={layer.mat} frustumCulled={false} />
      ))}

      {/* Slowly drifting multi-puff volumetric clouds with toon shading */}
      <group ref={cloudsGroupRef}>
        {cloudDefs.map((c, idx) => {
          const cx = Math.cos(c.angle) * c.radius;
          const cz = Math.sin(c.angle) * c.radius;
          return (
            <group
              key={idx}
              position={[cx, c.y, cz]}
              rotation={[0, -c.angle + Math.PI / 2, 0]}
              scale={c.scale}
            >
              {c.puffs.map((puff, pIdx) => (
                <mesh
                  key={pIdx}
                  position={puff.p}
                  scale={puff.s}
                  material={cloudMat}
                >
                  <sphereGeometry args={[puff.r, 12, 10]} />
                </mesh>
              ))}
            </group>
          );
        })}
      </group>
    </group>
  );
}

/**
 * Full tiered island terrain (~36m x 32m) with solid closed sculpted earth-and-rock cliff walls
 * descending to y = -4.5, painterly grass top, NW/NE cliff backdrops, animated caustics/foam stream,
 * and integrated WoodenFootbridge.
 */
export function IslandTerrain({ ...props }) {
  const foamMatRef = useRef();
  const mouthPlumeRef = useRef();
  const wheelRef = useRef();
  const wheelWakeARef = useRef();
  const wheelWakeBRef = useRef();
  const wheelSplashRefs = useRef([]);

  const {
    topGeo,
    lipGeo,
    cliffGeo,
    streamGeo,
    foamGeo,
    nwCliffs,
    neRocks,
    rimRocks,
    keelRocks,
    fordStones,
    bankStones,
    bridgeTransform,
  } = useMemo(() => {
    const N_THETA = 260;
    const N_R = 72;
    const boundaryRadii = new Float32Array(N_THETA);
    const perimeterArc = new Float32Array(N_THETA + 1);
    for (let i = 0; i < N_THETA; i++) {
      const theta = (i / N_THETA) * Math.PI * 2;
      boundaryRadii[i] = getIslandBoundaryRadius(theta);
    }

    // Cumulative perimeter arc length for seamless cylindrical cliff UVs
    let totalArc = 0;
    for (let i = 0; i < N_THETA; i++) {
      perimeterArc[i] = totalArc;
      const t0 = (i / N_THETA) * Math.PI * 2;
      const t1 = ((i + 1) / N_THETA) * Math.PI * 2;
      const x0 = POLAR_CX + boundaryRadii[i] * Math.cos(t0);
      const z0 = POLAR_CZ + boundaryRadii[i] * Math.sin(t0);
      const nextIdx = (i + 1) % N_THETA;
      const x1 = POLAR_CX + boundaryRadii[nextIdx] * Math.cos(t1);
      const z1 = POLAR_CZ + boundaryRadii[nextIdx] * Math.sin(t1);
      totalArc += Math.hypot(x1 - x0, z1 - z0);
    }
    perimeterArc[N_THETA] = totalArc;

    // --- 1. Top grass/stream-bed mesh with world-space painterly UVs ---
    const topPositions = [];
    const topUvs = [];
    const topColors = [];
    const topIndices = [];

    // Vertex color multipliers over getPainterlyGrassTexture (bright sunlit tones)
    const cSunTint = new THREE.Color('#FFFFFF');
    const cMidTint = new THREE.Color('#EEF8DF');
    const cEdgeTint = new THREE.Color('#CBE2AF');
    const cPathDirt = new THREE.Color('#DFC698');
    const cStreamBed = new THREE.Color('#C4AD84');
    const cMouthDeep = new THREE.Color('#18687D');
    const cBaySand = new THREE.Color('#18687D');
    const tmpBedCol = new THREE.Color();
    const tmpCol = new THREE.Color();

    const centerEval = getTerrainElevation(POLAR_CX, POLAR_CZ);
    topPositions.push(POLAR_CX, centerEval.y, POLAR_CZ);
    topUvs.push((POLAR_CX + 26) / 52, (POLAR_CZ + 23) / 46);
    tmpCol.copy(cSunTint);
    topColors.push(tmpCol.r, tmpCol.g, tmpCol.b);

    const ringY = new Float32Array(N_THETA);

    for (let rIdx = 1; rIdx <= N_R; rIdx++) {
      const u = rIdx / N_R;
      const rFrac = Math.pow(u, 0.92);
      for (let tIdx = 0; tIdx < N_THETA; tIdx++) {
        const theta = (tIdx / N_THETA) * Math.PI * 2;
        const r = rFrac * boundaryRadii[tIdx];
        const x = POLAR_CX + r * Math.cos(theta);
        const z = POLAR_CZ + r * Math.sin(theta);

        const ev = getTerrainElevation(x, z);
        topPositions.push(x, ev.y, z);
        topUvs.push((x + 26) / 52, (z + 23) / 46);
        if (rIdx === N_R) ringY[tIdx] = ev.y;

        // Vertex color tinting: multi-octave sunlit meadow patches + darker rim + warm dirt near paths & banks
        const macroA = 0.5 + 0.5 * Math.sin(x * 0.22 + z * 0.17) * Math.cos(x * 0.14 - z * 0.25);
        const macroB = 0.5 + 0.5 * Math.sin(x * 0.43 - z * 0.37 + 1.3);
        const sunMix = macroA * 0.65 + macroB * 0.35;
        tmpCol.copy(cMidTint).lerp(cSunTint, sunMix * 0.92);
        if (sunMix < 0.36) {
          tmpCol.lerp(cEdgeTint, (0.36 - sunMix) * 0.72);
        }
        if (rFrac > 0.86) {
          tmpCol.lerp(cEdgeTint, smoothstep(0.86, 1.0, rFrac) * 0.65);
        }
        if (ev.wNE > 0.1 || ev.wNW > 0.1) {
          tmpCol.lerp(cSunTint, 0.28);
        }

        // Subtle warm dirt transition around cobblestone paths & campfire clearing
        const pathDist = distToAnyPath(x, z);
        if (pathDist < 1.15) {
          tmpCol.lerp(cPathDirt, (1 - smoothstep(0.45, 1.15, pathDist)) * 0.58);
        }
        const fireDist = Math.hypot(x, z - 0.5);
        if (fireDist < 2.2) {
          tmpCol.lerp(cPathDirt, (1 - smoothstep(1.1, 2.2, fireDist)) * 0.42);
        }
        // Soft worn dirt aprons at Crop Farm gate, Chicken Farm gate, and Pier approach
        const cropGateD = Math.hypot(x - -10.2, z - 2.9);
        if (cropGateD < 1.8) {
          tmpCol.lerp(cPathDirt, (1 - smoothstep(0.6, 1.8, cropGateD)) * 0.45);
        }
        const chickenGateD = Math.hypot(x - 10.2, z - 1.9);
        if (chickenGateD < 1.8) {
          tmpCol.lerp(cPathDirt, (1 - smoothstep(0.6, 1.8, chickenGateD)) * 0.45);
        }
        const pierEntryD = Math.hypot(x - 7.5, z - 9.4);
        if (pierEntryD < 1.7) {
          tmpCol.lerp(cPathDirt, (1 - smoothstep(0.5, 1.7, pierEntryD)) * 0.42);
        }
        // Subtle earth/moss contact grounding under landmarks
        const towerD = Math.hypot(x - 13.2, z - -13.0);
        if (towerD < 2.8) {
          tmpCol.lerp(cPathDirt, (1 - smoothstep(1.2, 2.8, towerD)) * 0.35);
        }
        const shrineD = Math.hypot(x - -13.0, z - -12.5);
        if (shrineD < 3.0) {
          tmpCol.lerp(cEdgeTint, (1 - smoothstep(1.4, 3.0, shrineD)) * 0.36);
        }
        const coopD = Math.hypot(x - 13.8, z - 1.4);
        if (coopD < 2.4) {
          tmpCol.lerp(cPathDirt, (1 - smoothstep(0.8, 2.4, coopD)) * 0.32);
        }

        // Stream bank & channel bed blending
        if (ev.streamD < 1.3 && ev.channelCut <= 0.05) {
          tmpCol.lerp(cPathDirt, (1 - smoothstep(0.65, 1.3, ev.streamD)) * 0.45);
        }
        if (ev.channelCut > 0.05) {
          tmpBedCol.copy(cStreamBed).lerp(cMouthDeep, smoothstep(0.72, 0.96, ev.streamT));
          tmpCol.lerp(tmpBedCol, clamp(ev.channelCut * 1.15, 0, 1));
        }
        if (ev.bayShore > 0.15) {
          tmpCol.lerp(cBaySand, ev.bayShore * 0.9);
        }
        topColors.push(tmpCol.r, tmpCol.g, tmpCol.b);
      }
    }

    for (let tIdx = 0; tIdx < N_THETA; tIdx++) {
      const nextT = (tIdx + 1) % N_THETA;
      topIndices.push(0, 1 + nextT, 1 + tIdx);
    }
    for (let rIdx = 1; rIdx < N_R; rIdx++) {
      const rowA = 1 + (rIdx - 1) * N_THETA;
      const rowB = 1 + rIdx * N_THETA;
      for (let tIdx = 0; tIdx < N_THETA; tIdx++) {
        const nextT = (tIdx + 1) % N_THETA;
        const a = rowA + tIdx;
        const b = rowA + nextT;
        const c = rowB + nextT;
        const d = rowB + tIdx;
        topIndices.push(a, b, c, a, c, d);
      }
    }

    const tGeo = new THREE.BufferGeometry();
    tGeo.setAttribute('position', new THREE.Float32BufferAttribute(topPositions, 3));
    tGeo.setAttribute('uv', new THREE.Float32BufferAttribute(topUvs, 2));
    tGeo.setAttribute('color', new THREE.Float32BufferAttribute(topColors, 3));
    tGeo.setIndex(topIndices);
    tGeo.computeVertexNormals();

    // --- 2. Thick, closed overhanging grass turf lip around outer rim ---
    const lipPos = [];
    const lipUvs = [];
    const lipCol = [];
    const lipIdx = [];
    const lipRings = [
      { dr: -0.25, dy: -0.02, col: new THREE.Color('#C8E4AA') },
      { dr: 0.16, dy: 0.02, col: new THREE.Color('#DDF2BD') },
      { dr: 0.22, dy: -0.15, col: new THREE.Color('#9EC87A') },
      { dr: 0.06, dy: -0.36, col: new THREE.Color('#6F9E4E') },
      { dr: -0.22, dy: -0.34, col: new THREE.Color('#537A3A') },
    ];

    for (let l = 0; l < lipRings.length; l++) {
      const { dr, dy, col } = lipRings[l];
      for (let tIdx = 0; tIdx < N_THETA; tIdx++) {
        const theta = (tIdx / N_THETA) * Math.PI * 2;
        const dx = Math.cos(theta);
        const dz = Math.sin(theta);
        const rBase = boundaryRadii[tIdx];
        const px = POLAR_CX + rBase * dx;
        const pz = POLAR_CZ + rBase * dz;
        // Keep SE bay wall flush so it never pokes into FishingAndDiveZone
        const inBayWall = px > BAY_X - 0.3 && pz > BAY_Z - 0.5;
        const effDr = inBayWall ? clamp(dr, -0.22, 0.02) : dr;
        const r = rBase + effDr;
        const lipWave = inBayWall ? 0 : 0.06 * Math.sin(theta * 18) + 0.03 * Math.cos(theta * 29);
        const wx = POLAR_CX + r * dx;
        const wy = ringY[tIdx] + dy + (l === 2 || l === 3 ? lipWave : 0);
        const wz = POLAR_CZ + r * dz;
        lipPos.push(wx, wy, wz);
        lipUvs.push((wx + 18) / 36, (wz + 16) / 32 + l * 0.03);
        lipCol.push(col.r, col.g, col.b);
      }
    }
    for (let l = 0; l < lipRings.length - 1; l++) {
      const rowA = l * N_THETA;
      const rowB = (l + 1) * N_THETA;
      for (let tIdx = 0; tIdx < N_THETA; tIdx++) {
        const nextT = (tIdx + 1) % N_THETA;
        const a = rowA + tIdx;
        const b = rowA + nextT;
        const c = rowB + nextT;
        const d = rowB + tIdx;
        // Outward-facing winding
        lipIdx.push(a, b, c, a, c, d);
      }
    }
    const lGeo = new THREE.BufferGeometry();
    lGeo.setAttribute('position', new THREE.Float32BufferAttribute(lipPos, 3));
    lGeo.setAttribute('uv', new THREE.Float32BufferAttribute(lipUvs, 2));
    lGeo.setAttribute('color', new THREE.Float32BufferAttribute(lipCol, 3));
    lGeo.setIndex(lipIdx);
    lGeo.computeVertexNormals();

    // --- 3. Sculpted floating-island cliff & tapered rocky/earthy underside keel down to y = -8.2 ---
    const cliffPos = [];
    const cliffUvs = [];
    const cliffCol = [];
    const cliffIdx = [];
    const cliffTiers = 14;
    const keelDepth = -10.5;
    const cTopSoil = new THREE.Color('#FFFFFF');
    const cMidSoil = new THREE.Color('#EFE3D4');
    const cRockStrata = new THREE.Color('#D5CCC1');
    const cDeepKeel = new THREE.Color('#BDB5AA');
    const cMossRim = new THREE.Color('#E5EED4');

    const ringCols = N_THETA + 1; // duplicate seam column so UVs wrap cleanly at theta=2*PI
    for (let tier = 0; tier <= cliffTiers; tier++) {
      const v = tier / cliffTiers;
      for (let tIdx = 0; tIdx <= N_THETA; tIdx++) {
        const wrapIdx = tIdx % N_THETA;
        const theta = (wrapIdx / N_THETA) * Math.PI * 2;
        const dx = Math.cos(theta);
        const dz = Math.sin(theta);
        const rBase = boundaryRadii[wrapIdx];
        const px = POLAR_CX + rBase * dx;
        const pz = POLAR_CZ + rBase * dz;

        // Smooth blend along South Cove bay wall (including x=17.2, z=10.2 corner) so it stays flush with FishingAndDiveZone
        const bayWallMain = smoothstep(BAY_X - 0.85, BAY_X - 0.12, px) * smoothstep(BAY_Z - 0.85, BAY_Z - 0.12, pz);
        const bayCornerEast = smoothstep(15.2, 16.6, px) * smoothstep(8.2, 9.6, pz);
        const bayBlend = Math.max(bayWallMain, bayCornerEast);
        const inBayWall = (px > BAY_X - 0.25 && pz > BAY_Z - 0.35) || (px > 15.8 && pz > 8.8);

        const startY = ringY[wrapIdx] - 0.14;
        // Slight concave undercut curve under rim, then smooth descent to floating keel
        // Match underwater tank seabed (-8.65) cleanly along the South Cove bay wall
        const effectiveKeel = lerp(keelDepth, -8.65, bayBlend);
        const yCurve = Math.pow(v, 0.94);
        const y = lerp(startY, effectiveKeel, yCurve);

        // Bold sculpted craggy rock facets & geological earth strata ledges
        const strataStep = 0.24 * Math.sin(v * Math.PI * 5.0);
        const crag =
          0.42 * Math.sin(theta * 11 + v * 3.1) +
          0.26 * Math.cos(theta * 19 - v * 4.6) +
          0.16 * Math.sin(theta * 7 - v * 2.2) +
          strataStep;

        // Graceful floating-island inward taper (broad under rim, tapering to rocky keel at y = -8.2)
        const islandTaperFrac = lerp(1.0, 0.24, Math.pow(v, 1.38));
        const cragWeight = (1 - 0.68 * v) * (1 - bayBlend * 0.92);
        const nonBayR = rBase * islandTaperFrac - 0.06 + crag * cragWeight;
        const bayFlushR = rBase - 0.05;
        const r = Math.max(0.65, lerp(nonBayR, bayFlushR, bayBlend));

        cliffPos.push(POLAR_CX + r * dx, y, POLAR_CZ + r * dz);
        cliffUvs.push(perimeterArc[tIdx] / 9.0, 1 - v * 2.1);

        tmpCol.copy(cTopSoil).lerp(cMidSoil, smoothstep(0.0, 0.36, v));
        tmpCol.lerp(cRockStrata, smoothstep(0.32, 0.72, v));
        tmpCol.lerp(cDeepKeel, smoothstep(0.68, 1.0, v));
        if (v < 0.12 && !inBayWall) {
          tmpCol.lerp(cMossRim, (1 - v / 0.12) * 0.36);
        }
        const crevice = 0.5 + 0.5 * Math.sin(theta * 11 + v * 3.1);
        tmpCol.multiplyScalar(lerp(0.84, 1.07, crevice));
        cliffCol.push(tmpCol.r, tmpCol.g, tmpCol.b);
      }
    }

    for (let tier = 0; tier < cliffTiers; tier++) {
      const rowA = tier * ringCols;
      const rowB = (tier + 1) * ringCols;
      for (let tIdx = 0; tIdx < N_THETA; tIdx++) {
        const a = rowA + tIdx;
        const b = rowA + tIdx + 1;
        const c = rowB + tIdx + 1;
        const d = rowB + tIdx;
        // Outward-facing winding so front cliff face renders solid
        cliffIdx.push(a, b, c, a, c, d);
      }
    }

    // Close solid bottom keel tip at y = -8.2
    const bottomCenterIdx = cliffPos.length / 3;
    cliffPos.push(POLAR_CX, keelDepth, POLAR_CZ);
    cliffUvs.push(0.5, 0);
    cliffCol.push(cDeepKeel.r, cDeepKeel.g, cDeepKeel.b);
    const lastRow = cliffTiers * ringCols;
    for (let tIdx = 0; tIdx < N_THETA; tIdx++) {
      cliffIdx.push(bottomCenterIdx, lastRow + tIdx, lastRow + tIdx + 1);
    }

    const cGeo = new THREE.BufferGeometry();
    cGeo.setAttribute('position', new THREE.Float32BufferAttribute(cliffPos, 3));
    cGeo.setAttribute('uv', new THREE.Float32BufferAttribute(cliffUvs, 2));
    cGeo.setAttribute('color', new THREE.Float32BufferAttribute(cliffCol, 3));
    cGeo.setIndex(cliffIdx);
    cGeo.computeVertexNormals();

    // --- 4. Meandering turquoise stream water ribbon + animated foam layer ---
    const buildRibbon = (yOffset, widthBoost) => {
      const sPos = [];
      const sUvs = [];
      const sFade = [];
      const sIdx = [];
      const nS = STREAM_SAMPLES.length;
      for (let i = 0; i < nS; i++) {
        const u = i / (nS - 1);
        const [sx, sz] = STREAM_SAMPLES[i];
        const [nx, nz] = STREAM_SAMPLES[Math.min(i + 1, nS - 1)];
        const [px, pz] = STREAM_SAMPLES[Math.max(i - 1, 0)];
        let tx = nx - px;
        let tz = nz - pz;
        const len = Math.hypot(tx, tz) || 1;
        tx /= len;
        tz /= len;
        const perpX = -tz;
        const perpZ = tx;
        const halfW =
          0.56 +
          widthBoost +
          (1 - smoothstep(0.0, 0.14, u)) * 0.48 +
          0.09 * Math.sin(u * Math.PI * 5) +
          smoothstep(0.84, 1.0, u) * 0.72;
        const waterY = lerp(-0.14, -0.35, smoothstep(0.75, 1.0, u)) + yOffset;
        const mouthFade = 1 - smoothstep(0.72, 0.94, u);

        sPos.push(sx - perpX * halfW, waterY, sz - perpZ * halfW);
        sPos.push(sx + perpX * halfW, waterY, sz + perpZ * halfW);
        sUvs.push(0, u, 1, u);
        sFade.push(mouthFade, mouthFade);

        if (i < nS - 1) {
          const base = i * 2;
          // Upward-facing winding (+Y)
          sIdx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(sPos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(sUvs, 2));
      geo.setAttribute('aMouthFade', new THREE.Float32BufferAttribute(sFade, 1));
      geo.setIndex(sIdx);
      geo.computeVertexNormals();
      return geo;
    };

    const stGeo = buildRibbon(0, 0);
    const fmGeo = buildRibbon(0.015, -0.04);

    // --- 5. NW Rocky Cliffs, NE Rear Rocks & Layered Mossy Rim Cliff Facets ---
    const nwCliffData = [
      { pos: [-18.5, 1.0, -19.2], scale: [4.2, 4.4, 3.0], rotY: 0.2 },
      { pos: [-13.0, 1.2, -20.2], scale: [4.8, 5.0, 3.2], rotY: -0.15 },
      { pos: [-7.5, 0.9, -18.8], scale: [3.8, 4.0, 2.8], rotY: 0.4 },
      { pos: [-21.0, 0.7, -14.5], scale: [3.4, 3.6, 2.8], rotY: -0.5 },
      { pos: [-21.5, 0.2, -8.5], scale: [3.0, 3.2, 2.6], rotY: 0.3 },
    ];
    const neRockData = [
      { pos: [8.5, 2.2, -20.2], scale: [3.6, 3.4, 2.8], rotY: 0.3 },
      { pos: [13.8, 2.4, -20.5], scale: [4.2, 3.8, 3.0], rotY: -0.25 },
      { pos: [19.2, 2.0, -18.0], scale: [3.4, 3.0, 2.6], rotY: 0.6 },
    ];

    // Layered mossy rock buttresses embedded around the cliff perimeter rim
    const rimRockData = [];
    const rimCount = 28;
    for (let i = 0; i < rimCount; i++) {
      const theta = (i / rimCount) * Math.PI * 2 + 0.14;
      const r = getIslandBoundaryRadius(theta);
      const x = POLAR_CX + r * Math.cos(theta);
      const z = POLAR_CZ + r * Math.sin(theta);
      // Skip South Cove bay wall so FishingAndDiveZone stays clean
      if (x > BAY_X - 0.85 && z > BAY_Z - 0.95) continue;
      const ev = getTerrainElevation(x, z);
      const hSeed = Math.abs(Math.sin(i * 19.37 + 2.1));
      const w = 1.55 + hSeed * 1.25;
      const h = 1.55 + hSeed * 1.35;
      const inset = 0.48 + hSeed * 0.22;
      rimRockData.push({
        pos: [
          POLAR_CX + (r - inset) * Math.cos(theta),
          ev.y - 1.25 - hSeed * 0.75,
          POLAR_CZ + (r - inset) * Math.sin(theta),
        ],
        scale: [w, h, w * 0.78],
        rotY: -theta + Math.PI * 0.5 + (hSeed - 0.5) * 0.65,
        hasMossCap: false,
      });
    }

    // Seal SE cove corner (x ~ 16.0..17.8, z ~ 8.8..10.4) solidly against the ocean tank
    rimRockData.push(
      { pos: [17.1, -1.65, 9.85], scale: [1.9, 2.5, 1.6], rotY: 0.4, hasMossCap: false },
      { pos: [17.5, -2.6, 9.2], scale: [2.3, 3.6, 2.0], rotY: -0.3, hasMossCap: false },
      { pos: [16.5, -3.1, 10.05], scale: [2.1, 3.8, 1.7], rotY: 0.15, hasMossCap: false }
    );

    // Lower tapered floating-island rock facets & hanging keel spires (clear of South Cove cutout)
    const keelRockData = [];
    const keelCount = 16;
    for (let i = 0; i < keelCount; i++) {
      const theta = (i / keelCount) * Math.PI * 2 + 0.27;
      const rEdge = getIslandBoundaryRadius(theta);
      const px = POLAR_CX + rEdge * Math.cos(theta);
      const pz = POLAR_CZ + rEdge * Math.sin(theta);
      if (px > BAY_X - 1.0 && pz > BAY_Z - 1.2) continue;
      const hSeed = Math.abs(Math.sin(i * 13.71 + 1.4));
      const rMid = rEdge * lerp(0.5, 0.7, hSeed);
      const x = POLAR_CX + rMid * Math.cos(theta);
      const z = POLAR_CZ + rMid * Math.sin(theta);
      if (x > BAY_X - 0.6 && z > BAY_Z - 0.8) continue;
      keelRockData.push({
        pos: [x, -5.6 - hSeed * 2.8, z],
        scale: [1.8 + hSeed * 1.1, 2.6 + hSeed * 1.8, 1.7 + hSeed * 1.0],
        rot: [0.15 * Math.sin(i), -theta + 0.4, 0.18 * Math.cos(i)],
      });
    }

    // Flat mossy stepping-stone ford across the stream at (6.2, 1.8) on Campfire <-> East Orchard route
    const fordStoneData = [
      { pos: [5.55, -0.17, 1.62], scale: [0.48, 0.34, 0.44], rotY: 0.25 },
      { pos: [6.0, -0.16, 1.75], scale: [0.52, 0.36, 0.46], rotY: -0.4 },
      { pos: [6.44, -0.16, 1.86], scale: [0.5, 0.35, 0.44], rotY: 0.62 },
      { pos: [6.88, -0.17, 1.98], scale: [0.46, 0.34, 0.42], rotY: -0.2 },
    ];

    const streamStones = [
      // Mossy spring rock pool rim at foot of NE High Ridge (8.6, -6.4)
      { pos: [9.2, 0.24, -7.05], scale: [0.9, 0.6, 0.78] },
      { pos: [8.0, 0.2, -7.0], scale: [0.78, 0.52, 0.7] },
      { pos: [9.45, 0.18, -6.1], scale: [0.72, 0.48, 0.64] },
      { pos: [7.85, 0.12, -5.9], scale: [0.6, 0.4, 0.54] },
      { pos: [8.8, 0.08, -5.45], scale: [0.5, 0.32, 0.46] },
      // Stream bank & bay-mouth mossy rocks (kept clear of the waterwheel channel at x=3.3, z=10.18)
      { pos: [7.6, 0.04, -1.8], scale: [0.52, 0.34, 0.48] },
      { pos: [5.2, 0.02, 4.8], scale: [0.48, 0.32, 0.44] },
      { pos: [2.15, -0.06, 9.95], scale: [0.40, 0.26, 0.38] },
      { pos: [4.35, -0.06, 9.85], scale: [0.42, 0.28, 0.38] },
      // SE ocean-cliff corner seal boulders (tucks right glass tank corner cleanly into cliff)
      { pos: [17.15, -0.14, 10.18], scale: [0.92, 0.72, 0.88] },
      { pos: [17.32, -0.52, 10.48], scale: [0.78, 0.65, 0.76] },
    ];

    // --- 6. Bridge placement perpendicular across the stream near (2.3, 0, 4.95) ---
    const bIdx = Math.floor(STREAM_SAMPLES.length * 0.80);
    const [bx, bz] = STREAM_SAMPLES[bIdx];
    const [bnx, bnz] = STREAM_SAMPLES[Math.min(bIdx + 1, STREAM_SAMPLES.length - 1)];
    const [bpx, bpz] = STREAM_SAMPLES[Math.max(bIdx - 1, 0)];
    const streamAngle = Math.atan2(bnz - bpz, bnx - bpx);
    const bridgeRotY = -streamAngle + Math.PI / 2;

    return {
      topGeo: tGeo,
      lipGeo: lGeo,
      cliffGeo: cGeo,
      streamGeo: stGeo,
      foamGeo: fmGeo,
      nwCliffs: nwCliffData,
      neRocks: neRockData,
      rimRocks: rimRockData,
      keelRocks: keelRockData,
      fordStones: fordStoneData,
      bankStones: streamStones,
      bridgeTransform: { position: [bx, 0, bz], rotation: [0, bridgeRotY, 0] },
    };
  }, []);

  const texMats = useMemo(() => {
    const grassTex = getPainterlyGrassTexture(14);
    const grassBump = getPainterlyGrassBump(14);
    const earthTex = getEarthStrataTexture(1, 1);
    const stoneTex = getMossyStoneTexture('mossy', 1, 1);
    const stoneBump = getStoneBumpTexture(1, 1);

    // Clone water textures so UV scrolling never leaks to other components
    const causticsTex = getWaterCausticsTexture(1, 6).clone();
    causticsTex.colorSpace = THREE.SRGBColorSpace;
    causticsTex.needsUpdate = true;
    const foamTex = getWaterFoamTexture(1, 6).clone();
    foamTex.colorSpace = THREE.SRGBColorSpace;
    foamTex.needsUpdate = true;

    // Soft radial-faded frothy whitewater foam delta texture for the stream-ocean merge
    const mfCanvas = document.createElement('canvas');
    mfCanvas.width = 128;
    mfCanvas.height = 128;
    const mfCtx = mfCanvas.getContext('2d');
    const mfGrad = mfCtx.createRadialGradient(64, 52, 8, 64, 64, 60);
    mfGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.92)');
    mfGrad.addColorStop(0.45, 'rgba(235, 253, 255, 0.55)');
    mfGrad.addColorStop(0.8, 'rgba(220, 251, 255, 0.18)');
    mfGrad.addColorStop(1.0, 'rgba(220, 251, 255, 0.0)');
    mfCtx.fillStyle = mfGrad;
    mfCtx.fillRect(0, 0, 128, 128);
    // Add frothy whitewater bubbles inside the plume
    for (let i = 0; i < 28; i++) {
      const bx = 28 + ((i * 37) % 72);
      const by = 24 + ((i * 53) % 76);
      const r = 4 + (i % 5) * 2.2;
      const bGrad = mfCtx.createRadialGradient(bx, by, 1, bx, by, r);
      bGrad.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
      bGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      mfCtx.fillStyle = bGrad;
      mfCtx.beginPath();
      mfCtx.arc(bx, by, r, 0, Math.PI * 2);
      mfCtx.fill();
    }
    const mouthFoamTex = new THREE.CanvasTexture(mfCanvas);
    mouthFoamTex.colorSpace = THREE.SRGBColorSpace;
    mouthFoamTex.needsUpdate = true;
    const alphaCanvas = document.createElement('canvas');
    alphaCanvas.width = 4;
    alphaCanvas.height = 128;
    const actx = alphaCanvas.getContext('2d');
    const agrad = actx.createLinearGradient(0, 0, 0, 128);
    agrad.addColorStop(0.0, '#ffffff');
    agrad.addColorStop(0.78, '#ffffff');
    agrad.addColorStop(0.92, '#777777');
    agrad.addColorStop(1.0, '#000000');
    actx.fillStyle = agrad;
    actx.fillRect(0, 0, 4, 128);
    const streamAlphaTex = new THREE.CanvasTexture(alphaCanvas);
    streamAlphaTex.wrapS = THREE.ClampToEdgeWrapping;
    streamAlphaTex.wrapT = THREE.ClampToEdgeWrapping;
    streamAlphaTex.needsUpdate = true;

    const applyMouthFadeShader = (mat, key) => {
      mat.customProgramCacheKey = () => key;
      mat.onBeforeCompile = (shader) => {
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nattribute float aMouthFade;\nvarying float vMouthFade;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMouthFade = aMouthFade;');
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying float vMouthFade;')
          .replace('#include <dithering_fragment>', 'gl_FragColor.a *= vMouthFade;\n#include <dithering_fragment>');
      };
      return mat;
    };

    const waterMat = applyMouthFadeShader(
      new THREE.MeshStandardMaterial({
        color: '#6CE8FA',
        map: causticsTex,
        emissive: '#1CA5BF',
        emissiveIntensity: 0.25,
        roughness: 0.14,
        metalness: 0.12,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      }),
      'stream-water-fade'
    );

    const streamFoamMat = applyMouthFadeShader(
      new THREE.MeshBasicMaterial({
        map: foamTex,
        color: '#EAFCFF',
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
      }),
      'stream-foam-fade'
    );

    return {
      grassTex,
      grassBump,
      earthTex,
      stoneTex,
      stoneBump,
      causticsTex,
      foamTex,
      mouthFoamTex,
      streamFoamMat,
      topMat: new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        map: grassTex,
        bumpMap: grassBump,
        bumpScale: 0.04,
        roughness: 0.86,
        metalness: 0,
        vertexColors: true,
      }),
      lipMat: new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        map: grassTex,
        bumpMap: grassBump,
        bumpScale: 0.032,
        roughness: 0.86,
        metalness: 0,
        vertexColors: true,
      }),
      cliffMat: new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        map: earthTex,
        bumpMap: stoneBump,
        bumpScale: 0.08,
        roughness: 0.88,
        metalness: 0,
        vertexColors: true,
        flatShading: true,
        side: THREE.DoubleSide,
      }),
      cliffRockMat: new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        map: stoneTex,
        bumpMap: stoneBump,
        bumpScale: 0.065,
        roughness: 0.86,
        metalness: 0,
        flatShading: true,
      }),
      cliffEarthBlockMat: new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        map: earthTex,
        bumpMap: stoneBump,
        bumpScale: 0.055,
        roughness: 0.88,
        metalness: 0,
        flatShading: true,
      }),
      grassCapMat: new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        map: grassTex,
        bumpMap: grassBump,
        bumpScale: 0.03,
        roughness: 0.85,
        metalness: 0,
      }),
      waterMat,
    };
  }, []);

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = clock.elapsedTime;
    texMats.causticsTex.offset.y -= dt * 0.28;
    texMats.causticsTex.offset.x = Math.sin(t * 0.45) * 0.04;
    texMats.foamTex.offset.y -= dt * 0.45;
    texMats.foamTex.offset.x = Math.cos(t * 0.7) * 0.07;

    if (texMats.streamFoamMat) {
      texMats.streamFoamMat.opacity = 0.52 + 0.14 * Math.sin(t * 2.2);
    }
    if (mouthPlumeRef.current) {
      const pulse = 1 + Math.sin(t * 1.9) * 0.08;
      mouthPlumeRef.current.scale.set(pulse, pulse, 1);
      if (mouthPlumeRef.current.material) {
        mouthPlumeRef.current.material.opacity = 0.58 + Math.sin(t * 2.3) * 0.14;
      }
    }
    if (wheelRef.current) {
      // Bottom paddles travel in local +X (downstream into the ocean bay)
      wheelRef.current.rotation.z += dt * 1.55;
    }
    if (wheelWakeARef.current) {
      const wp = (t * 0.65) % 1;
      wheelWakeARef.current.position.set(0.28 + wp * 0.85, -0.09, -0.18 - wp * 0.26);
      wheelWakeARef.current.scale.set(0.8 + wp * 0.7, 1 + wp * 0.35, 1);
      if (wheelWakeARef.current.material) {
        wheelWakeARef.current.material.opacity = (1 - wp) * 0.42;
      }
    }
    if (wheelWakeBRef.current) {
      const wp = (t * 0.65 + 0.45) % 1;
      wheelWakeBRef.current.position.set(0.28 + wp * 0.85, -0.09, 0.18 + wp * 0.26);
      wheelWakeBRef.current.scale.set(0.8 + wp * 0.7, 1 + wp * 0.35, 1);
      if (wheelWakeBRef.current.material) {
        wheelWakeBRef.current.material.opacity = (1 - wp) * 0.42;
      }
    }
    for (let i = 0; i < 10; i++) {
      const sp = wheelSplashRefs.current[i];
      if (!sp) continue;
      const phase = (t * 2.1 + i / 10) % 1;
      const zSpread = ((i % 5) - 2) * 0.095;
      const arcY = Math.sin(phase * Math.PI) * (0.14 + (i % 3) * 0.04);
      const sScale = (1 - Math.abs(phase * 2 - 1) * 0.45) * 0.85;
      sp.position.set(0.08 + phase * 0.78, -0.095 + arcY, zSpread);
      sp.scale.setScalar(Math.max(0.15, sScale));
      if (sp.material) {
        sp.material.opacity = (1 - phase) * 0.68;
      }
    }
  });

  return (
    <group {...props}>
      {/* Painterly grass top surface */}
      <mesh geometry={topGeo} material={texMats.topMat} receiveShadow />

      {/* Thick closed overhanging grass turf lip */}
      <mesh geometry={lipGeo} material={texMats.lipMat} castShadow receiveShadow />

      {/* Solid sculpted floating-island cliff & tapered underside keel down to y = -8.2 */}
      <mesh geometry={cliffGeo} material={texMats.cliffMat} castShadow receiveShadow />

      {/* Solid SE corner cliff-to-tank buttress sealing the underside cleanly */}
      <mesh position={[16.95, -4.3, 9.7]} material={texMats.cliffEarthBlockMat} castShadow receiveShadow>
        <boxGeometry args={[2.1, 8.4, 1.9]} />
      </mesh>

      {/* Lower tapered keel rock facets & hanging strata spires */}
      {keelRocks.map((kr, idx) => (
        <mesh
          key={`keel-${idx}`}
          position={kr.pos}
          rotation={kr.rot}
          scale={kr.scale}
          material={idx % 2 === 0 ? texMats.cliffRockMat : texMats.cliffEarthBlockMat}
          castShadow
          receiveShadow
        >
          <dodecahedronGeometry args={[0.85, 0]} />
        </mesh>
      ))}

      {/* Layered mossy rock facets & earth ledges along outer cliff perimeter */}
      {rimRocks.map((rk, idx) => (
        <group key={`rim-${idx}`} position={rk.pos} rotation={[0, rk.rotY, 0]} scale={rk.scale}>
          <mesh position={[0, 0.25, 0]} material={texMats.cliffRockMat} castShadow receiveShadow>
            <dodecahedronGeometry args={[0.72, 0]} />
          </mesh>
          <mesh position={[0.18, -0.15, 0.1]} material={texMats.cliffEarthBlockMat} castShadow receiveShadow>
            <dodecahedronGeometry args={[0.58, 0]} />
          </mesh>
          {rk.hasMossCap && (
            <mesh position={[0, 0.84, 0]} scale={[0.86, 0.32, 0.82]} material={texMats.grassCapMat} castShadow receiveShadow>
              <dodecahedronGeometry args={[0.54, 1]} />
            </mesh>
          )}
        </group>
      ))}

      {/* Meandering shallow turquoise stream with scrolling caustics */}
      <mesh geometry={streamGeo} material={texMats.waterMat} renderOrder={3} receiveShadow />

      {/* Animated stream foam & ripple overlay */}
      <mesh geometry={foamGeo} material={texMats.streamFoamMat} renderOrder={3} />

      {/* Mossy spring rock pool water at foot of NE High Ridge (8.6, -6.4) */}
      <group position={[8.6, -0.1, -6.4]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <circleGeometry args={[1.05, 24]} />
          <primitive object={texMats.waterMat} attach="material" />
        </mesh>
      </group>

      {/* Flat mossy stepping-stone ford across the stream at (6.2, 1.8) */}
      <group>
        {fordStones.map((fs, idx) => (
          <group key={`ford-${idx}`} position={fs.pos} rotation={[0, fs.rotY, 0]} scale={fs.scale}>
            <mesh material={texMats.cliffRockMat} castShadow receiveShadow>
              <cylinderGeometry args={[0.84, 0.96, 0.88, 7]} />
            </mesh>
            <mesh position={[0.06, 0.45, 0.04]} scale={[0.78, 0.14, 0.72]} material={texMats.grassCapMat} receiveShadow>
              <cylinderGeometry args={[0.8, 0.88, 0.4, 7]} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Soft radial-feathered whitewater foam delta where stream meets South Cove */}
      <group position={[3.25, -0.322, 10.65]} rotation={[0, -0.16, 0]}>
        <mesh ref={mouthPlumeRef} position={[0, -0.005, 0.15]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={3}>
          <planeGeometry args={[2.6, 2.2]} />
          <meshBasicMaterial
            map={texMats.mouthFoamTex}
            color="#F4FEFF"
            transparent
            opacity={0.62}
            depthWrite={false}
          />
        </mesh>
      </group>

      {/* Integrated WoodenFootbridge across the stream */}
      <WoodenFootbridge
        position={bridgeTransform.position}
        rotation={bridgeTransform.rotation}
      />

      {/* Cantilevered bank-mounted wooden waterwheel at the stream-ocean merge (support grounded on true West grass bank) */}
      <group position={[3.3, -0.22, 10.18]} rotation={[0, -1.73, 0]}>
        {/* Natural mossy stone & timber mill-pier on the dry West grass bank (local z = +1.05) */}
        <group position={[0, 0.12, 1.05]}>
          <mesh position={[0, 0.05, 0]} scale={[1.05, 0.68, 0.95]} material={texMats.cliffRockMat} castShadow receiveShadow>
            <dodecahedronGeometry args={[0.42, 0]} />
          </mesh>
          <mesh position={[-0.22, -0.02, 0.12]} scale={[0.78, 0.55, 0.72]} material={texMats.cliffEarthBlockMat} castShadow receiveShadow>
            <dodecahedronGeometry args={[0.36, 0]} />
          </mesh>
          <mesh position={[0.20, 0.0, -0.08]} scale={[0.75, 0.52, 0.70]} material={texMats.cliffRockMat} castShadow receiveShadow>
            <dodecahedronGeometry args={[0.34, 0]} />
          </mesh>
          <mesh position={[-0.14, 0.36, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.048, 0.062, 0.44, 7]} />
            <meshStandardMaterial color="#684327" roughness={0.86} />
          </mesh>
          <mesh position={[0.14, 0.36, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.048, 0.062, 0.44, 7]} />
            <meshStandardMaterial color="#684327" roughness={0.86} />
          </mesh>
          <mesh position={[0, 0.52, 0]} castShadow>
            <boxGeometry args={[0.42, 0.09, 0.20]} />
            <meshStandardMaterial color="#7A5030" roughness={0.84} />
          </mesh>
        </group>

        {/* Horizontal timber support beam cantilevering from the dry West bank pier out to the wheel hub */}
        <mesh position={[0, 0.42, 0.52]} castShadow receiveShadow>
          <boxGeometry args={[0.13, 0.13, 1.12]} />
          <meshStandardMaterial color="#6D482B" roughness={0.85} />
        </mesh>
        {/* Diagonal timber knee-brace from West bank pier up to the cantilevered axle beam */}
        <mesh position={[0, 0.27, 0.64]} rotation={[-0.42, 0, 0]} castShadow>
          <boxGeometry args={[0.095, 0.095, 0.70]} />
          <meshStandardMaterial color="#5E3C22" roughness={0.88} />
        </mesh>

        {/* Rotating wheel with double rims, radial spokes & 8 water-dipping paddles */}
        <group ref={wheelRef} position={[0, 0.42, 0]}>
          <mesh position={[0, 0, 0.14]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.068, 0.068, 0.68, 10]} />
            <meshStandardMaterial color="#8A5A36" roughness={0.82} />
          </mesh>
          {[-0.17, 0.17].map((rz, idx) => (
            <mesh key={`rim-${idx}`} position={[0, 0, rz]} castShadow>
              <torusGeometry args={[0.50, 0.038, 7, 18]} />
              <meshStandardMaterial color="#9C6940" roughness={0.8} />
            </mesh>
          ))}
          {[0, 1, 2, 3].map((s) => (
            <group key={`spoke-${s}`} rotation={[0, 0, (s * Math.PI) / 4]}>
              {[-0.17, 0.17].map((sz, idx) => (
                <mesh key={idx} position={[0, 0, sz]} castShadow>
                  <boxGeometry args={[1.0, 0.045, 0.04]} />
                  <meshStandardMaterial color="#AD764A" roughness={0.8} />
                </mesh>
              ))}
            </group>
          ))}
          {[0, 1, 2, 3, 4, 5, 6, 7].map((p) => {
            const ang = (p * Math.PI) / 4;
            return (
              <group key={`paddle-${p}`} rotation={[0, 0, ang]}>
                <mesh position={[0.52, 0, 0]} rotation={[0, 0, 0.18]} castShadow>
                  <boxGeometry args={[0.16, 0.036, 0.42]} />
                  <meshStandardMaterial color="#B98253" roughness={0.78} />
                </mesh>
              </group>
            );
          })}
        </group>

        {/* Diverging V-wake foam streaks & fine paddle spray droplets */}
        <mesh
          ref={wheelWakeARef}
          position={[0.35, -0.09, -0.22]}
          rotation={[-Math.PI / 2, 0, 0.34]}
        >
          <planeGeometry args={[0.72, 0.14]} />
          <meshBasicMaterial color="#EFFDFF" map={texMats.foamTex} transparent opacity={0.42} depthWrite={false} />
        </mesh>
        <mesh
          ref={wheelWakeBRef}
          position={[0.35, -0.09, 0.22]}
          rotation={[-Math.PI / 2, 0, -0.34]}
        >
          <planeGeometry args={[0.72, 0.14]} />
          <meshBasicMaterial color="#EFFDFF" map={texMats.foamTex} transparent opacity={0.42} depthWrite={false} />
        </mesh>
        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => (
          <mesh
            key={`splash-${i}`}
            ref={(el) => {
              wheelSplashRefs.current[i] = el;
            }}
            position={[0.15, -0.08, 0]}
          >
            <sphereGeometry args={[0.025, 6, 5]} />
            <meshBasicMaterial color="#F5FFFF" transparent opacity={0.62} depthWrite={false} />
          </mesh>
        ))}
      </group>

      {/* Tall NW rocky cliffs with layered mossy stone & lush grassy caps */}
      {nwCliffs.map((c, idx) => (
        <group key={`nw-${idx}`} position={c.pos} rotation={[0, c.rotY, 0]} scale={c.scale}>
          <mesh position={[0, 0.42, 0]} material={texMats.cliffEarthBlockMat} castShadow receiveShadow>
            <dodecahedronGeometry args={[0.72, 0]} />
          </mesh>
          <mesh position={[0.14, 0.72, -0.04]} material={texMats.cliffRockMat} castShadow receiveShadow>
            <dodecahedronGeometry args={[0.56, 0]} />
          </mesh>
          <mesh position={[-0.22, 0.56, 0.14]} material={texMats.cliffRockMat} castShadow receiveShadow>
            <dodecahedronGeometry args={[0.42, 0]} />
          </mesh>
          {/* Painterly grass cap */}
          <mesh position={[0.04, 1.04, 0]} scale={[1.08, 0.36, 0.98]} material={texMats.grassCapMat} castShadow receiveShadow>
            <dodecahedronGeometry args={[0.52, 1]} />
          </mesh>
        </group>
      ))}

      {/* Rear NE rocky outcrops behind LookoutTowerZone */}
      {neRocks.map((c, idx) => (
        <group key={`ne-${idx}`} position={c.pos} rotation={[0, c.rotY, 0]} scale={c.scale}>
          <mesh position={[0, 0.42, 0]} material={texMats.cliffRockMat} castShadow receiveShadow>
            <dodecahedronGeometry args={[0.66, 0]} />
          </mesh>
          <mesh position={[0.18, 0.3, 0.16]} material={texMats.cliffEarthBlockMat} castShadow receiveShadow>
            <dodecahedronGeometry args={[0.46, 0]} />
          </mesh>
          <mesh position={[0, 0.88, 0]} scale={[1.04, 0.35, 0.96]} material={texMats.grassCapMat} castShadow receiveShadow>
            <dodecahedronGeometry args={[0.49, 1]} />
          </mesh>
        </group>
      ))}

      {/* Mossy stones at stream spring & mouth */}
      {bankStones.map((s, idx) => (
        <mesh key={`sb-${idx}`} position={s.pos} scale={s.scale} material={texMats.cliffRockMat} castShadow receiveShadow>
          <dodecahedronGeometry args={[0.62, 0]} />
        </mesh>
      ))}
    </group>
  );
}
