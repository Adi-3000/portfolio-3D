import * as THREE from 'three';
import {
  getTerrainElevation,
  getIslandBoundaryRadius,
  distToStream,
  STREAM_CONTROL_POINTS,
  POLAR_CX,
  POLAR_CZ,
  BAY_X,
  BAY_Z,
} from '../models/world/IslandTerrain.jsx';
import { getDenseFoliageColliders } from '../models/world/FoliageAndPaths.jsx';

const clamp = (v, min, max) => (v < min ? min : v > max ? max : v);
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

// Recompute exact WoodenFootbridge transform matching IslandTerrain.jsx (module-load only, zero per-frame alloc)
const BRIDGE_TRANSFORM = (() => {
  const curve = new THREE.CatmullRomCurve3(
    STREAM_CONTROL_POINTS.map(([x, z]) => new THREE.Vector3(x, 0, z)),
    false,
    'catmullrom',
    0.45
  );
  const pts = curve.getPoints((STREAM_CONTROL_POINTS.length - 1) * 18);
  const bIdx = Math.floor(pts.length * 0.8);
  const bPt = pts[bIdx];
  const nextPt = pts[Math.min(bIdx + 1, pts.length - 1)];
  const prevPt = pts[Math.max(bIdx - 1, 0)];
  const streamAngle = Math.atan2(nextPt.z - prevPt.z, nextPt.x - prevPt.x);
  const rotY = -streamAngle + Math.PI / 2;
  return {
    x: bPt.x,
    z: bPt.z,
    rotY,
    cos: Math.cos(rotY),
    sin: Math.sin(rotY),
    halfSpan: 1.45,
    halfWidth: 0.66,
    archPeak: 0.34,
  };
})();

// WoodenPier in FishingAndDiveZone ([8.2, 0, 14.8]) with PIER_OFFSET_X = -0.7 => center X = 7.5
// minZ = 9.35 overlaps the stone path before the bay cliff boundary so walking onto the pier is effortless
const PIER_BOUNDS = {
  minX: 6.27,
  maxX: 8.73,
  minZ: 9.35,
  maxZ: 14.72,
  deckY: 0.0,
};

// Mossy stepping-stone ford on Campfire <-> East Orchard path
const FORD_CENTER = { x: 6.2, z: 1.8, radius: 1.35 };

// Static circle colliders (world space)
const CIRCLE_COLLIDERS = [
  // Campfire stone pit ring (CampfireZone at [0, 0, 0.5], scale=1.15)
  { x: 0.0, z: 0.5, r: 0.96 },
  // Campfire wood stump + backpack
  { x: -1.65, z: -0.85, r: 0.48 },
  // Crossroads Messenger Postbox
  { x: 3.4, z: -1.6, r: 0.36 },
  // Rune Shrine central altar & pillars (RuneShrineZone at [-13.0, 0.7, -12.5], scale=1.22)
  { x: -13.0, z: -12.5, r: 1.75 },
  // Lookout Tower main base & flanking boulders (LookoutTowerZone at [13.2, 2.6, -13.0], scale=1.2)
  { x: 13.2, z: -13.0, r: 1.75 },
  { x: 11.5, z: -13.7, r: 0.78 },
  { x: 15.0, z: -13.8, r: 0.85 },
  // Spring rock pool boulders near (8.6, -6.4)
  { x: 8.0, z: -7.0, r: 0.6 },
  { x: 9.45, z: -6.1, r: 0.55 },
];

// Oriented bounding box colliders (world space, rotated around Y)
const OBB_COLLIDERS = [
  // West Valley CropFarmZone ([-14.2, 0, 3.2], rotY = 1.35) perimeter fence segments
  ...buildZoneFenceOBBs(-14.2, 3.2, 1.35, 4.1, 3.8, 1.05).map((o) => ({ ...o, h: 0.72 })),
  // East Orchard ChickenFarmZone ([13.8, 0, 1.4], rotY = -Math.PI / 2, scale=1.08) perimeter fence segments
  ...buildZoneFenceOBBs(13.8, 1.4, -Math.PI / 2, 3.88, 3.45, 1.04).map((o) => ({ ...o, h: 0.72 })),
  // Chicken coop structure inside ChickenFarmZone (tall solid building)
  { cx: 15.69, cz: -0.60, hx: 0.92, hz: 0.82, rotY: -0.22, h: 2.2 },
];

function buildZoneFenceOBBs(zx, zz, rotY, halfW, halfD, gateHalfW) {
  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);
  const toWorld = (lx, lz) => ({
    cx: zx + lx * cos + lz * sin,
    cz: zz - lx * sin + lz * cos,
  });

  const thick = 0.14;
  const frontSegW = (halfW - gateHalfW) * 0.5;
  const frontSegCenter = gateHalfW + frontSegW;

  const locals = [
    // Back rail
    { lx: 0, lz: -halfD, hx: halfW, hz: thick },
    // Left rail
    { lx: -halfW, lz: 0, hx: thick, hz: halfD },
    // Right rail
    { lx: halfW, lz: 0, hx: thick, hz: halfD },
    // Front-left rail (leaving center gate open)
    { lx: -frontSegCenter, lz: halfD, hx: frontSegW, hz: thick },
    // Front-right rail
    { lx: frontSegCenter, lz: halfD, hx: frontSegW, hz: thick },
  ];

  return locals.map((seg) => {
    const w = toWorld(seg.lx, seg.lz);
    return { cx: w.cx, cz: w.cz, hx: seg.hx, hz: seg.hz, rotY };
  });
}

function worldToBridgeLocal(x, z) {
  const dx = x - BRIDGE_TRANSFORM.x;
  const dz = z - BRIDGE_TRANSFORM.z;
  const lx = dx * BRIDGE_TRANSFORM.cos - dz * BRIDGE_TRANSFORM.sin;
  const lz = dx * BRIDGE_TRANSFORM.sin + dz * BRIDGE_TRANSFORM.cos;
  return { lx, lz };
}

export function isOnBridge(x, z) {
  const { lx, lz } = worldToBridgeLocal(x, z);
  return Math.abs(lx) <= BRIDGE_TRANSFORM.halfSpan + 0.18 && Math.abs(lz) <= BRIDGE_TRANSFORM.halfWidth + 0.1;
}

export function isOnPier(x, z) {
  return (
    x >= PIER_BOUNDS.minX &&
    x <= PIER_BOUNDS.maxX &&
    z >= PIER_BOUNDS.minZ &&
    z <= PIER_BOUNDS.maxZ
  );
}

/**
 * Returns the walkable surface height at (x, z), smoothly handling
 * the arched WoodenFootbridge and the SE WoodenPier deck.
 */
export function getTerrainHeight(x, z) {
  const terrainY = getTerrainElevation(x, z).y;

  // 1. Arched WoodenFootbridge deck
  const { lx, lz } = worldToBridgeLocal(x, z);
  if (Math.abs(lx) <= BRIDGE_TRANSFORM.halfSpan + 0.25 && Math.abs(lz) <= BRIDGE_TRANSFORM.halfWidth + 0.12) {
    const normX = clamp(Math.abs(lx) / BRIDGE_TRANSFORM.halfSpan, 0, 1);
    const archY = BRIDGE_TRANSFORM.archPeak * (1 - normX * normX) + 0.08;
    const endBlend = 1 - smoothstep(BRIDGE_TRANSFORM.halfSpan - 0.15, BRIDGE_TRANSFORM.halfSpan + 0.25, Math.abs(lx));
    const bridgeY = terrainY + (archY - terrainY) * endBlend;
    return Math.max(terrainY, bridgeY);
  }

  // 2. WoodenPier deck in South Cove bay
  if (isOnPier(x, z)) {
    // Smooth entry ramp from shore path (z: 10.35 -> 10.7) onto pier deck (y = 0)
    const entryBlend = smoothstep(10.35, 10.7, z);
    return terrainY * (1 - entryBlend) + PIER_BOUNDS.deckY * entryBlend;
  }

  return terrainY;
}

/**
 * Returns true if (x, z) is outside the main island landmass (and not on the pier).
 */
export function isOutsideIsland(x, z) {
  if (isOnPier(x, z)) return false;
  if (x > BAY_X + 0.15 && z > BAY_Z + 0.15) return true;

  const dx = x - POLAR_CX;
  const dz = z - POLAR_CZ;
  const r = Math.hypot(dx, dz);
  const theta = Math.atan2(dz, dx);
  const rMax = getIslandBoundaryRadius(theta);
  return r > rMax - 0.12;
}

function pushOutCircle(x, z, cx, cz, minDist) {
  const dx = x - cx;
  const dz = z - cz;
  const d2 = dx * dx + dz * dz;
  if (d2 >= minDist * minDist) return { x, z };
  const d = Math.sqrt(d2);
  if (d < 1e-5) return { x: cx + minDist, z: cz };
  const scale = minDist / d;
  return { x: cx + dx * scale, z: cz + dz * scale };
}

function pushOutOBB(x, z, obb, radius) {
  const dx = x - obb.cx;
  const dz = z - obb.cz;
  const cos = Math.cos(obb.rotY);
  const sin = Math.sin(obb.rotY);
  const lx = dx * cos - dz * sin;
  const lz = dx * sin + dz * cos;

  const ex = obb.hx + radius;
  const ez = obb.hz + radius;
  if (Math.abs(lx) >= ex || Math.abs(lz) >= ez) return { x, z };

  const penX = ex - Math.abs(lx);
  const penZ = ez - Math.abs(lz);
  let outLx = lx;
  let outLz = lz;
  if (penX < penZ) {
    outLx = lx >= 0 ? ex : -ex;
  } else {
    outLz = lz >= 0 ? ez : -ez;
  }

  return {
    x: obb.cx + outLx * cos + outLz * sin,
    z: obb.cz - outLx * sin + outLz * cos,
  };
}

/**
 * Resolves horizontal collisions against landmarks, fences, stream banks,
 * and island/bay water edges (excluding the footbridge and pier walkways).
 */
export function resolveWorldCollision(x, z, radius = 0.35, options = {}) {
  const { allowWaterAndEdge = false, airborneHeight = 0, isGliding = false } = options;
  let rx = x;
  let rz = z;

  // 1. Static circle colliders (fire pit, shrine altar, tower base, boulders)
  for (let i = 0; i < CIRCLE_COLLIDERS.length; i++) {
    const c = CIRCLE_COLLIDERS[i];
    const res = pushOutCircle(rx, rz, c.x, c.z, c.r + radius);
    rx = res.x;
    rz = res.z;
  }

  // 1b. Trees, bushes, rocks, logs, benches, crates, cairns (skipped when gliding)
  if (!isGliding) {
    const foliageCols = getDenseFoliageColliders();
    for (let i = 0; i < foliageCols.length; i++) {
      const f = foliageCols[i];
      if (allowWaterAndEdge && airborneHeight > f.h) continue;
      const res = pushOutCircle(rx, rz, f.x, f.z, f.r + radius);
      rx = res.x;
      rz = res.z;
    }
  }

  // 2. Oriented bounding boxes (farm fences & chicken coop; can glide/jump over low fences)
  for (let i = 0; i < OBB_COLLIDERS.length; i++) {
    const obb = OBB_COLLIDERS[i];
    if (allowWaterAndEdge && obb.h && airborneHeight > obb.h * 0.65) continue;
    const res = pushOutOBB(rx, rz, obb, radius);
    rx = res.x;
    rz = res.z;
  }

  // 3. Footbridge side rope railings (keep hero on bridge deck when crossing)
  const bLocal = worldToBridgeLocal(rx, rz);
  if (Math.abs(bLocal.lx) <= BRIDGE_TRANSFORM.halfSpan - 0.05 && Math.abs(bLocal.lz) <= BRIDGE_TRANSFORM.halfWidth + 0.45) {
    const maxLat = BRIDGE_TRANSFORM.halfWidth - radius * 0.4;
    if (Math.abs(bLocal.lz) > maxLat && Math.abs(bLocal.lz) < BRIDGE_TRANSFORM.halfWidth + 0.28) {
      const clampedLz = Math.sign(bLocal.lz) * maxLat;
      rx = BRIDGE_TRANSFORM.x + bLocal.lx * BRIDGE_TRANSFORM.cos + clampedLz * BRIDGE_TRANSFORM.sin;
      rz = BRIDGE_TRANSFORM.z - bLocal.lx * BRIDGE_TRANSFORM.sin + clampedLz * BRIDGE_TRANSFORM.cos;
    }
  }

  const onBridge = isOnBridge(rx, rz);
  const onPier = isOnPier(rx, rz);

  // 4. Invisible wall around pier deck edges (prevents falling off pier even when jumping/gliding)
  if (onPier) {
    if (rz > 10.65) {
      rx = clamp(rx, PIER_BOUNDS.minX + radius * 0.55, PIER_BOUNDS.maxX - radius * 0.55);
      rz = Math.min(rz, PIER_BOUNDS.maxZ - radius * 0.5);
    }
    return { x: rx, z: rz };
  }

  // 5. Stream channel water edge (can jump/glide over stream; grounded walkers use bridge/ford)
  if (!allowWaterAndEdge) {
    const nearFord = Math.hypot(rx - FORD_CENTER.x, rz - FORD_CENTER.z) < FORD_CENTER.radius;
    if (!onBridge && !nearFord) {
      const { dist: streamD } = distToStream(rx, rz);
      const minStreamClearance = 0.42 + radius;
      if (streamD < minStreamClearance) {
        // Nudge away from stream using small finite-difference gradient
        const eps = 0.08;
        const gx = distToStream(rx + eps, rz).dist - distToStream(rx - eps, rz).dist;
        const gz = distToStream(rx, rz + eps).dist - distToStream(rx, rz - eps).dist;
        const gLen = Math.hypot(gx, gz);
        if (gLen > 1e-4) {
          const push = minStreamClearance - streamD;
          rx += (gx / gLen) * push;
          rz += (gz / gLen) * push;
        }
      }
    }
  }

  // 6. SE bay shoreline (excluding pier entry)
  if (rx > BAY_X - 0.15 && rz > BAY_Z - 0.15) {
    const inPierCorridor =
      rx >= PIER_BOUNDS.minX &&
      rx <= PIER_BOUNDS.maxX &&
      rz <= PIER_BOUNDS.maxZ;
    if (!inPierCorridor) {
      const penX = rx - (BAY_X - 0.15);
      const penZ = rz - (BAY_Z - 0.15);
      if (penX < penZ) {
        rx = BAY_X - 0.15;
      } else {
        rz = BAY_Z - 0.15;
      }
    }
  }

  // 7. Outer island cliff boundary (skip inside pier corridor)
  const inPierCorridor =
    rx >= PIER_BOUNDS.minX &&
    rx <= PIER_BOUNDS.maxX &&
    rz >= PIER_BOUNDS.minZ &&
    rz <= PIER_BOUNDS.maxZ;
  if (!inPierCorridor) {
    const dx = rx - POLAR_CX;
    const dz = rz - POLAR_CZ;
    const r = Math.hypot(dx, dz);
    const theta = Math.atan2(dz, dx);
    const maxSafeR = getIslandBoundaryRadius(theta) - 0.48 - radius * 0.4;
    if (r > maxSafeR && r > 1e-4) {
      const s = maxSafeR / r;
      rx = POLAR_CX + dx * s;
      rz = POLAR_CZ + dz * s;
    }
  }

  return { x: rx, z: rz };
}
