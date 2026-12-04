import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  getWoodPlankTexture,
  getWoodBumpTexture,
  getCanvasFabricTexture,
  getOutlineMaterial,
} from '../utils/stylizedMaterials';

const COLORS = {
  rope: '#C9AD7E',
  ropeDark: '#9D7F50',
  canvasBase: '#4E8EBD',
  canvasLight: '#68A9D8',
  canvasPatch: '#3A729C',
  stitchCream: '#D8EAF7',
  stitchDark: '#264964',
};

/**
 * Generates a curved, tapered timber spar BufferGeometry along 3D control points
 * with UVs and solid end caps.
 */
function createTaperedCurvedSpar(points, rStart, rEnd, tubularSegs = 12, radialSegs = 8) {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubularSegs, false);

  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= tubularSegs; i++) {
    const u = i / tubularSegs;
    const p = curve.getPointAt(u);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const r = THREE.MathUtils.lerp(rStart, rEnd, u);

    for (let j = 0; j <= radialSegs; j++) {
      const v = j / radialSegs;
      const theta = v * Math.PI * 2;
      const sin = Math.sin(theta);
      const cos = -Math.cos(theta);

      positions.push(
        p.x + r * (cos * N.x + sin * B.x),
        p.y + r * (cos * N.y + sin * B.y),
        p.z + r * (cos * N.z + sin * B.z)
      );
      uvs.push(u * 2.0, v);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  // Start cap
  const startCenterIdx = positions.length / 3;
  const p0 = curve.getPointAt(0);
  positions.push(p0.x, p0.y, p0.z);
  uvs.push(0, 0.5);
  for (let j = 0; j < radialSegs; j++) {
    indices.push(startCenterIdx, j + 1, j);
  }

  // End cap
  const endCenterIdx = positions.length / 3;
  const p1 = curve.getPointAt(1);
  const lastRow = tubularSegs * stride;
  positions.push(p1.x, p1.y, p1.z);
  uvs.push(1, 0.5);
  for (let j = 0; j < radialSegs; j++) {
    indices.push(endCenterIdx, lastRow + j, lastRow + j + 1);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Inflates a BufferGeometry uniformly along its vertex normals for crisp cartoon outlines
 * without origin-scaling offset artifacts.
 */
function createNormalOutlineGeometry(sourceGeom, thickness = 0.0032) {
  const geom = sourceGeom.clone();
  const pos = geom.attributes.position;
  const norm = geom.attributes.normal;
  if (pos && norm) {
    for (let i = 0; i < pos.count; i++) {
      pos.setXYZ(
        i,
        pos.getX(i) + norm.getX(i) * thickness,
        pos.getY(i) + norm.getY(i) * thickness,
        pos.getZ(i) + norm.getZ(i) * thickness
      );
    }
    pos.needsUpdate = true;
  }
  return geom;
}

/**
 * Builds a single scalloped, slightly cambered wing bay BufferGeometry
 * with UV coordinates and precomputed flutter weights for zero-alloc useFrame cloth ripple.
 */
function createScallopedBayGeometry(x0, zLead0, x1, zLead1, zTrail0, zTrail1, y0, y1, scallopDepth = 0.14) {
  const segsX = 8;
  const segsZ = 5;
  const positions = [];
  const uvs = [];
  const indices = [];
  const baseY = [];
  const vWeights = [];

  for (let iz = 0; iz <= segsZ; iz++) {
    const v = iz / segsZ; // 0 = leading edge, 1 = trailing edge
    for (let ix = 0; ix <= segsX; ix++) {
      const u = ix / segsX; // 0 = inner rib, 1 = outer rib
      const x = THREE.MathUtils.lerp(x0, x1, u);
      const zLead = THREE.MathUtils.lerp(zLead0, zLead1, u);
      const zTrailBase = THREE.MathUtils.lerp(zTrail0, zTrail1, u);
      const scallopOffset = Math.sin(u * Math.PI) * scallopDepth;
      const zTrail = zTrailBase + scallopOffset;
      const z = THREE.MathUtils.lerp(zLead, zTrail, v);

      const yBase = THREE.MathUtils.lerp(y0, y1, u);
      const camber = Math.sin(v * Math.PI) * 0.028 + Math.sin(u * Math.PI) * v * 0.020;
      const finalY = yBase + camber;

      positions.push(x, finalY, z);
      uvs.push(u, v);
      baseY.push(finalY);
      vWeights.push(v * v * (0.35 + 0.65 * Math.sin(u * Math.PI)));
    }
  }

  const rowStride = segsX + 1;
  for (let iz = 0; iz < segsZ; iz++) {
    for (let ix = 0; ix < segsX; ix++) {
      const a = iz * rowStride + ix;
      const b = a + 1;
      const c = a + rowStride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  geom.userData.baseY = new Float32Array(baseY);
  geom.userData.vWeights = new Float32Array(vWeights);
  return geom;
}

function useGliderMaterials() {
  return useMemo(() => {
    const plankMap = getWoodPlankTexture('plank', 1, 1);
    const plankBump = getWoodBumpTexture('plank', 1, 1);
    const darkWoodMap = getWoodPlankTexture('dark', 1, 1);
    const darkWoodBump = getWoodBumpTexture('dark', 1, 1);

    const sailBaseMap = getCanvasFabricTexture(COLORS.canvasBase, COLORS.stitchCream);
    const sailLightMap = getCanvasFabricTexture(COLORS.canvasLight, COLORS.stitchCream);
    const sailPatchMap = getCanvasFabricTexture(COLORS.canvasPatch, COLORS.stitchCream);

    return {
      woodMid: new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        map: plankMap,
        bumpMap: plankBump,
        bumpScale: 0.022,
        roughness: 0.82,
        metalness: 0,
      }),
      woodLight: new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        map: plankMap,
        bumpMap: plankBump,
        bumpScale: 0.018,
        roughness: 0.80,
        metalness: 0,
      }),
      woodDark: new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        map: darkWoodMap,
        bumpMap: darkWoodBump,
        bumpScale: 0.022,
        roughness: 0.84,
        metalness: 0,
      }),
      gripWood: new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        map: plankMap,
        bumpMap: plankBump,
        bumpScale: 0.015,
        roughness: 0.80,
        metalness: 0,
      }),
      rope: new THREE.MeshStandardMaterial({
        color: COLORS.rope,
        roughness: 0.88,
        metalness: 0,
      }),
      ropeDark: new THREE.MeshStandardMaterial({
        color: COLORS.ropeDark,
        roughness: 0.88,
        metalness: 0,
      }),
      sailBase: new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        map: sailBaseMap,
        roughness: 0.85,
        metalness: 0,
        side: THREE.DoubleSide,
      }),
      sailLight: new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        map: sailLightMap,
        roughness: 0.85,
        metalness: 0,
        side: THREE.DoubleSide,
      }),
      sailPatch: new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        map: sailPatchMap,
        roughness: 0.85,
        metalness: 0,
        side: THREE.DoubleSide,
      }),
      stitch: new THREE.MeshStandardMaterial({
        color: COLORS.stitchDark,
        roughness: 0.86,
        metalness: 0,
      }),
      stitchLight: new THREE.MeshStandardMaterial({
        color: COLORS.stitchCream,
        roughness: 0.86,
        metalness: 0,
      }),
      outline: getOutlineMaterial('#2B2017'),
    };
  }, []);
}

function RopeLashing({ position = [0, 0, 0], rotation = [0, 0, 0], radius = 0.028, bands = 3, crossWrap = false, materials }) {
  const offsets = useMemo(() => {
    const arr = [];
    const span = 0.032;
    for (let i = 0; i < bands; i++) {
      const t = bands === 1 ? 0 : (i / (bands - 1) - 0.5) * span;
      arr.push(t);
    }
    return arr;
  }, [bands]);

  return (
    <group position={position} rotation={rotation}>
      {offsets.map((offset, idx) => (
        <mesh
          key={idx}
          position={[0, offset, 0]}
          material={idx % 2 === 0 ? materials.rope : materials.ropeDark}
          castShadow
          receiveShadow
        >
          <torusGeometry args={[radius, 0.0085, 6, 14]} />
        </mesh>
      ))}
      {crossWrap && (
        <>
          <mesh rotation={[0.65, 0, 0.4]} material={materials.ropeDark} castShadow>
            <torusGeometry args={[radius * 1.08, 0.0075, 6, 14]} />
          </mesh>
          <mesh rotation={[-0.65, 0, -0.4]} material={materials.rope} castShadow>
            <torusGeometry args={[radius * 1.08, 0.0075, 6, 14]} />
          </mesh>
        </>
      )}
    </group>
  );
}

const PATCH_SPECS = [
  { pos: [-0.24, 0.420, -0.04], rot: [0.04, 0.14, -0.04], size: [0.16, 0.005, 0.14], mat: 'sailPatch', bayIdx: 0 },
  { pos: [0.24, 0.420, -0.03], rot: [0.04, -0.18, 0.04], size: [0.15, 0.005, 0.12], mat: 'sailLight', bayIdx: 3 },
  { pos: [-0.63, 0.436, -0.14], rot: [0.05, 0.10, -0.05], size: [0.18, 0.005, 0.13], mat: 'sailLight', bayIdx: 1 },
  { pos: [0.63, 0.436, -0.15], rot: [0.05, -0.12, 0.05], size: [0.17, 0.005, 0.14], mat: 'sailPatch', bayIdx: 4 },
  { pos: [-1.02, 0.452, -0.22], rot: [0.04, 0.22, -0.05], size: [0.12, 0.005, 0.10], mat: 'sailPatch', bayIdx: 2 },
  { pos: [1.02, 0.452, -0.22], rot: [0.04, -0.20, 0.05], size: [0.12, 0.005, 0.10], mat: 'sailPatch', bayIdx: 5 },
];

/**
 * Deployed HangGlider (~2.56m wingspan)
 * Local origin (0, 0, 0) sits at the bottom-most resting plane of the hanging grip handles
 * so standalone deployed rendering sits cleanly at y = 0, while the main center spar sits at y = 0.38.
 */
function DeployedGlider() {
  const sailRef = useRef(null);
  const patchRefs = useRef([]);
  const materials = useGliderMaterials();

  const sparY = 0.38;

  const sparGeoms = useMemo(() => {
    const spine = createTaperedCurvedSpar(
      [
        new THREE.Vector3(0, sparY + 0.010, -0.50),
        new THREE.Vector3(0, sparY + 0.018, -0.10),
        new THREE.Vector3(0, sparY + 0.014, 0.33),
      ],
      0.022,
      0.025,
      10,
      8
    );
    const spineOutline = createNormalOutlineGeometry(spine, 0.0028);

    const buildWingSpars = (side) => {
      const leading = createTaperedCurvedSpar(
        [
          new THREE.Vector3(-side * 0.02, sparY + 0.012, 0.23),
          new THREE.Vector3(side * 0.42, sparY + 0.036, 0.115),
          new THREE.Vector3(side * 0.86, sparY + 0.056, -0.02),
          new THREE.Vector3(side * 1.29, sparY + 0.072, -0.175),
        ],
        0.026,
        0.017,
        14,
        8
      );
      const leadingOutline = createNormalOutlineGeometry(leading, 0.0028);

      const innerRib = createTaperedCurvedSpar(
        [
          new THREE.Vector3(side * 0.42, sparY + 0.032, 0.14),
          new THREE.Vector3(side * 0.425, sparY + 0.026, -0.15),
          new THREE.Vector3(side * 0.43, sparY + 0.016, -0.46),
        ],
        0.018,
        0.014,
        10,
        7
      );

      const outerRib = createTaperedCurvedSpar(
        [
          new THREE.Vector3(side * 0.84, sparY + 0.052, 0.01),
          new THREE.Vector3(side * 0.845, sparY + 0.045, -0.22),
          new THREE.Vector3(side * 0.85, sparY + 0.036, -0.45),
        ],
        0.017,
        0.013,
        10,
        7
      );

      const tipRib = createTaperedCurvedSpar(
        [
          new THREE.Vector3(side * 1.22, sparY + 0.068, -0.12),
          new THREE.Vector3(side * 1.23, sparY + 0.062, -0.30),
          new THREE.Vector3(side * 1.24, sparY + 0.056, -0.44),
        ],
        0.015,
        0.011,
        8,
        7
      );

      const rearBrace = createTaperedCurvedSpar(
        [
          new THREE.Vector3(-side * 0.02, sparY + 0.012, -0.33),
          new THREE.Vector3(side * 0.44, sparY + 0.024, -0.35),
          new THREE.Vector3(side * 0.90, sparY + 0.042, -0.37),
        ],
        0.017,
        0.013,
        10,
        7
      );

      return { leading, leadingOutline, innerRib, outerRib, tipRib, rearBrace };
    };

    return {
      spine,
      spineOutline,
      left: buildWingSpars(1),
      right: buildWingSpars(-1),
    };
  }, [sparY]);

  const bayGeometries = useMemo(() => {
    const wingSpecs = [
      [0.02, 0.22, 0.42, 0.11, -0.34, -0.36, sparY + 0.008, sparY + 0.024, 0.135],
      [0.42, 0.11, 0.84, -0.02, -0.36, -0.38, sparY + 0.024, sparY + 0.046, 0.125],
      [0.84, -0.02, 1.23, -0.15, -0.38, -0.40, sparY + 0.046, sparY + 0.066, 0.105],
    ];

    const all = [];
    for (let i = 0; i < wingSpecs.length; i++) {
      const [x0, zl0, x1, zl1, zt0, zt1, y0, y1, sc] = wingSpecs[i];
      all.push({
        key: `r-${i}`,
        bayIdx: i,
        geom: createScallopedBayGeometry(-x1, zl1, -x0, zl0, zt1, zt0, y1, y0, sc),
        matKey: i === 1 ? 'sailLight' : 'sailBase',
      });
      all.push({
        key: `l-${i}`,
        bayIdx: i + 3,
        geom: createScallopedBayGeometry(x0, zl0, x1, zl1, zt0, zt1, y0, y1, sc),
        matKey: i === 1 ? 'sailLight' : 'sailBase',
      });
    }
    return all;
  }, [sparY]);

  // Subtle cloth flutter in useFrame with ZERO allocations
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (sailRef.current) {
      sailRef.current.rotation.x = Math.sin(t * 2.5) * 0.008;
    }

    for (let b = 0; b < bayGeometries.length; b++) {
      const { geom, bayIdx } = bayGeometries[b];
      const posAttr = geom.attributes.position;
      const arr = posAttr.array;
      const baseY = geom.userData.baseY;
      const weights = geom.userData.vWeights;
      const phase = t * 5.4 + bayIdx * 1.15;
      for (let k = 0; k < baseY.length; k++) {
        const wave = Math.sin(phase + k * 0.42) * 0.013;
        arr[k * 3 + 1] = baseY[k] + wave * weights[k];
      }
      posAttr.needsUpdate = true;
    }

    for (let i = 0; i < PATCH_SPECS.length; i++) {
      const patchGroup = patchRefs.current[i];
      if (!patchGroup) continue;
      const spec = PATCH_SPECS[i];
      const phase = t * 5.4 + spec.bayIdx * 1.15;
      patchGroup.position.y = spec.pos[1] + Math.sin(phase + 9.0) * 0.0055;
    }
  });

  return (
    <group>
      {/* Central fore-aft spine spar + uniform normal-extruded outline */}
      <mesh geometry={sparGeoms.spine} material={materials.woodDark} castShadow receiveShadow />
      <mesh geometry={sparGeoms.spineOutline} material={materials.outline} />

      {/* Left & Right swept wing spars + ribs + rope lashings */}
      {[-1, 1].map((side) => {
        const wing = side === 1 ? sparGeoms.left : sparGeoms.right;
        return (
          <group key={side}>
            <mesh geometry={wing.leading} material={materials.woodMid} castShadow receiveShadow />
            <mesh geometry={wing.leadingOutline} material={materials.outline} />

            <mesh geometry={wing.innerRib} material={materials.woodLight} castShadow receiveShadow />
            <mesh geometry={wing.outerRib} material={materials.woodLight} castShadow receiveShadow />
            <mesh geometry={wing.tipRib} material={materials.woodMid} castShadow receiveShadow />
            <mesh geometry={wing.rearBrace} material={materials.woodDark} castShadow receiveShadow />

            <RopeLashing
              position={[side * 0.42, sparY + 0.036, 0.112]}
              rotation={[0, side * -0.28, Math.PI / 2]}
              radius={0.031}
              bands={3}
              crossWrap
              materials={materials}
            />
            <RopeLashing
              position={[side * 0.84, sparY + 0.055, -0.02]}
              rotation={[0, side * -0.28, Math.PI / 2]}
              radius={0.028}
              bands={3}
              crossWrap
              materials={materials}
            />
            <RopeLashing
              position={[side * 1.22, sparY + 0.070, -0.15]}
              rotation={[0, side * -0.28, Math.PI / 2]}
              radius={0.025}
              bands={3}
              materials={materials}
            />
            <RopeLashing
              position={[side * 0.425, sparY + 0.024, -0.35]}
              rotation={[Math.PI / 2, 0, 0]}
              radius={0.025}
              bands={2}
              crossWrap
              materials={materials}
            />
            <RopeLashing
              position={[side * 0.845, sparY + 0.042, -0.37]}
              rotation={[Math.PI / 2, 0, 0]}
              radius={0.023}
              bands={2}
              materials={materials}
            />
          </group>
        );
      })}

      {/* Center apex & rear spine lashings */}
      <RopeLashing
        position={[0, sparY + 0.016, 0.22]}
        rotation={[Math.PI / 4, 0, Math.PI / 4]}
        radius={0.042}
        bands={3}
        crossWrap
        materials={materials}
      />
      <RopeLashing
        position={[0, sparY + 0.015, -0.33]}
        rotation={[0, 0, Math.PI / 2]}
        radius={0.034}
        bands={3}
        crossWrap
        materials={materials}
      />

      {/* Patched & Stitched Weathered Blue Canvas Sails */}
      <group ref={sailRef}>
        {bayGeometries.map((bay) => (
          <mesh
            key={bay.key}
            geometry={bay.geom}
            material={materials[bay.matKey]}
            castShadow
            receiveShadow
          />
        ))}

        {PATCH_SPECS.map((patch, i) => (
          <group
            key={i}
            ref={(el) => {
              patchRefs.current[i] = el;
            }}
            position={patch.pos}
            rotation={patch.rot}
          >
            <mesh material={materials[patch.mat]} castShadow receiveShadow>
              <boxGeometry args={patch.size} />
            </mesh>
            {[-0.3, 0, 0.3].map((f, si) => (
              <mesh
                key={si}
                position={[patch.size[0] * f, 0.0025, patch.size[2] * 0.46]}
                material={materials.stitchLight}
              >
                <boxGeometry args={[patch.size[0] * 0.18, 0.004, 0.010]} />
              </mesh>
            ))}
            {[-0.25, 0.25].map((f, si) => (
              <mesh
                key={`s-${si}`}
                position={[patch.size[0] * 0.46, 0.0025, patch.size[2] * f]}
                material={materials.stitch}
              >
                <boxGeometry args={[0.010, 0.004, patch.size[2] * 0.22]} />
              </mesh>
            ))}
          </group>
        ))}
      </group>

      {/* Hanging Wooden Grip Handles below the center spar (bottom rests cleanly at y = 0) */}
      {[-1, 1].map((side) => (
        <group key={`handle-${side}`}>
          <mesh
            position={[side * 0.14, 0.20, 0.02]}
            rotation={[0, 0, side * 0.48]}
            material={materials.rope}
            castShadow
            receiveShadow
          >
            <cylinderGeometry args={[0.010, 0.010, 0.40, 7]} />
          </mesh>
          <mesh
            position={[side * 0.28, 0.21, 0.02]}
            rotation={[0, 0, side * -0.22]}
            material={materials.ropeDark}
            castShadow
            receiveShadow
          >
            <cylinderGeometry args={[0.008, 0.008, 0.39, 7]} />
          </mesh>
          {/* Centered group for grip bar so outline scale stays radial */}
          <group position={[side * 0.24, 0.016, 0.02]} rotation={[Math.PI / 2, 0, side * 0.15]}>
            <mesh material={materials.gripWood} castShadow receiveShadow>
              <cylinderGeometry args={[0.016, 0.015, 0.145, 9]} />
            </mesh>
            <mesh material={materials.outline} scale={[1.10, 1.03, 1.10]}>
              <cylinderGeometry args={[0.016, 0.015, 0.145, 9]} />
            </mesh>
          </group>
          <mesh position={[side * 0.24, 0.036, 0.02]} material={materials.rope} castShadow>
            <sphereGeometry args={[0.021, 8, 8]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/**
 * Collapsed HangGlider (~1.1m compact bundle of lashed wooden poles & rolled blue canvas)
 * Bottom-most resting surface sits cleanly on y = 0.
 */
function CollapsedGlider() {
  const materials = useGliderMaterials();

  // Lowest pole center at y = 0.024 with radius 0.024 => bottom at y = 0.000
  const poleOffsets = useMemo(
    () => [
      { y: 0.024, z: -0.042, len: 1.08, r: 0.024, rotY: 0.02, mat: 'woodDark' },
      { y: 0.024, z: 0.008, len: 1.12, r: 0.024, rotY: -0.01, mat: 'woodMid' },
      { y: 0.028, z: 0.056, len: 1.04, r: 0.022, rotY: 0.025, mat: 'woodLight' },
      { y: 0.064, z: -0.055, len: 1.06, r: 0.022, rotY: -0.02, mat: 'woodMid' },
      { y: 0.068, z: 0.044, len: 1.10, r: 0.023, rotY: 0.015, mat: 'woodDark' },
      { y: 0.104, z: -0.026, len: 1.02, r: 0.021, rotY: 0.01, mat: 'woodLight' },
      { y: 0.108, z: 0.024, len: 1.09, r: 0.021, rotY: -0.02, mat: 'woodMid' },
    ],
    []
  );

  return (
    <group>
      {poleOffsets.map((p, idx) => (
        <group key={idx} position={[0, p.y, p.z]} rotation={[0, p.rotY, Math.PI / 2]}>
          <mesh material={materials[p.mat]} castShadow receiveShadow>
            <cylinderGeometry args={[p.r * 0.88, p.r, p.len, 9]} />
          </mesh>
          <mesh material={materials.outline} scale={[1.05, 1.01, 1.05]}>
            <cylinderGeometry args={[p.r * 0.88, p.r, p.len, 9]} />
          </mesh>
        </group>
      ))}

      {/* Rolled patched blue canvas tucked neatly along the bundle */}
      <mesh
        position={[0.02, 0.088, 0.0]}
        rotation={[0, 0.015, Math.PI / 2]}
        material={materials.sailBase}
        castShadow
        receiveShadow
      >
        <cylinderGeometry args={[0.043, 0.039, 0.88, 12]} />
      </mesh>
      <mesh
        position={[-0.14, 0.095, 0.018]}
        rotation={[0, 0.03, Math.PI / 2]}
        material={materials.sailLight}
        castShadow
        receiveShadow
      >
        <cylinderGeometry args={[0.038, 0.041, 0.34, 10]} />
      </mesh>
      <mesh
        position={[0.18, 0.092, -0.012]}
        rotation={[0, -0.02, Math.PI / 2]}
        material={materials.sailPatch}
        castShadow
        receiveShadow
      >
        <cylinderGeometry args={[0.040, 0.037, 0.22, 10]} />
      </mesh>

      {/* Thick rope lashings binding the bundle at 3 stations */}
      {[-0.36, 0.0, 0.36].map((xPos, idx) => (
        <RopeLashing
          key={idx}
          position={[xPos, 0.068, 0.002]}
          rotation={[0, 0, Math.PI / 2]}
          radius={0.074}
          bands={3}
          crossWrap={idx === 1}
          materials={materials}
        />
      ))}
    </group>
  );
}

export function HangGlider({ state = 'deployed', ...props }) {
  return (
    <group {...props}>
      {state === 'collapsed' ? <CollapsedGlider /> : <DeployedGlider />}
    </group>
  );
}

export default HangGlider;
