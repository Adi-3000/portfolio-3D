import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { getToonGradient, getOutlineMaterial } from '../utils/stylizedMaterials';

const CHICKEN_PALETTES = {
  white: {
    body: '#F7F3E8',
    wing: '#EAE1CE',
    wingTip: '#DFD4BC',
    tail: '#EFE8D8',
    breast: '#FBF8F1',
  },
  brown: {
    body: '#B86434',
    wing: '#994D24',
    wingTip: '#7F3C18',
    tail: '#87401C',
    breast: '#CA7A48',
  },
  russet: {
    body: '#9E4226',
    wing: '#7E311A',
    wingTip: '#5E2210',
    tail: '#6E2A14',
    breast: '#B85A3A',
  },
  golden: {
    body: '#DDA142',
    wing: '#C48528',
    wingTip: '#A36B1B',
    tail: '#B3751F',
    breast: '#ECC06A',
  },
};

const PUPPY_PAWS = [
  { x: -0.068, z: 0.088, isFront: true, side: -1 },
  { x: 0.068, z: 0.088, isFront: true, side: 1 },
  { x: -0.07, z: -0.095, isFront: false, side: -1 },
  { x: 0.07, z: -0.095, isFront: false, side: 1 },
];

const CHICKEN_TAIL_PLUMES = [
  { x: 0.0, y: 0.062, z: -0.004, rotX: 0.0, rotZ: 0.0, r: 0.048, h: 0.155, useTailCol: true },
  { x: -0.026, y: 0.048, z: 0.004, rotX: 0.06, rotZ: 0.28, r: 0.042, h: 0.138, useTailCol: false },
  { x: 0.026, y: 0.048, z: 0.004, rotX: 0.06, rotZ: -0.28, r: 0.042, h: 0.138, useTailCol: false },
  { x: -0.046, y: 0.032, z: 0.012, rotX: 0.14, rotZ: 0.52, r: 0.036, h: 0.118, useTailCol: true },
  { x: 0.046, y: 0.032, z: 0.012, rotX: 0.14, rotZ: -0.52, r: 0.036, h: 0.118, useTailCol: true },
];

/**
 * Shared mutable world position of the patrolling GoldenPuppy, updated every frame
 * when `patrol` is active so WorldInteractions can detect proximity and anchor
 * the floating [E] Pet Puppy prompt & heart burst without React re-renders.
 */
export const PUPPY_WORLD_POS = { x: 0, y: 0, z: 2.8 };

/**
 * Friendly golden retriever puppy (~0.48m tall, grounded at y = 0, facing +Z).
 * Supports state: 'idle' | 'happy' | 'running' | 'sitting' and phaseOffset,
 * plus optional campfire patrol & player proximity greeting (`patrol`, `patrolCenter`,
 * `playerPosRef`, `isPetted`).
 */
export function GoldenPuppy({
  state = 'idle',
  phaseOffset = 0,
  runRadius = 0.55,
  patrol = false,
  patrolCenter = [0, 0.5],
  playerPosRef = null,
  isPetted = false,
  ...props
}) {
  const roamGroupRef = useRef();
  const hopGroupRef = useRef();
  const bodyRef = useRef();
  const collarRef = useRef();
  const collarTagRef = useRef();
  const headRef = useRef();
  const tailRef = useRef();
  const earLeftRef = useRef();
  const earRightRef = useRef();
  const tongueRef = useRef();
  const legRefs = useRef([]);
  const eyeLeftRef = useRef();
  const eyeRightRef = useRef();

  // Pre-allocated state refs for zero-allocation patrol & proximity blending
  const patrolPhaseRef = useRef(phaseOffset);
  const sitBlendRef = useRef(0);
  const speedBlendRef = useRef(1);
  const petBlendRef = useRef(0);
  const yawRef = useRef(0);
  const isGreetingRef = useRef(false);
  const worldPosVecRef = useRef(new THREE.Vector3());

  useMemo(() => {}, []);

  const { gradientMap, outlineMat } = useMemo(
    () => ({
      gradientMap: getToonGradient(4),
      outlineMat: getOutlineMaterial('#2D1B10'),
    }),
    []
  );

  useFrame(({ clock }, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = clock.getElapsedTime() + phaseOffset;

    if (patrol) {
      const cx = patrolCenter[0] ?? 0;
      const cz = patrolCenter[1] ?? 0.5;

      // Read puppy's current world position (zero allocations)
      let worldX = cx;
      let worldZ = cz;
      if (roamGroupRef.current) {
        roamGroupRef.current.getWorldPosition(worldPosVecRef.current);
        worldX = worldPosVecRef.current.x;
        worldZ = worldPosVecRef.current.z;
      }

      // Hysteresis around player proximity (< 2.4m to sit & greet, > 2.65m to resume patrol)
      const pPos = playerPosRef?.current;
      if (pPos) {
        const dist = Math.hypot(pPos.x - worldX, pPos.z - worldZ);
        if (!isGreetingRef.current && dist < 2.4) {
          isGreetingRef.current = true;
        } else if (isGreetingRef.current && dist > 2.65) {
          isGreetingRef.current = false;
        }
      } else {
        isGreetingRef.current = false;
      }

      const greeting = isGreetingRef.current;
      const sitAlpha = 1 - Math.exp(-7.0 * dt);
      const speedAlpha = 1 - Math.exp(-9.0 * dt);
      const petAlpha = 1 - Math.exp(-9.0 * dt);

      sitBlendRef.current += ((greeting ? 1 : 0) - sitBlendRef.current) * sitAlpha;
      speedBlendRef.current += ((greeting ? 0 : 1) - speedBlendRef.current) * speedAlpha;
      petBlendRef.current += ((greeting && isPetted ? 1 : 0) - petBlendRef.current) * petAlpha;

      const s = sitBlendRef.current;
      const w = speedBlendRef.current;
      const pet = petBlendRef.current;

      // Advance patrol phase only when moving; modulated orbit (~2.3m radius) + playful weave
      // stays well clear of the central stone firepit (r ~ 0.86m)
      patrolPhaseRef.current += dt * 0.44 * w;
      const th = patrolPhaseRef.current;
      const rNow = 2.3 + 0.28 * Math.sin(th * 2.0 + 0.4) + 0.12 * Math.cos(th * 3.0);
      const pxLocal = cx + Math.cos(th) * rNow;
      const pzLocal = cz + Math.sin(th) * rNow;

      const thNext = th + 0.02;
      const rNext = 2.3 + 0.28 * Math.sin(thNext * 2.0 + 0.4) + 0.12 * Math.cos(thNext * 3.0);
      const dx = cx + Math.cos(thNext) * rNext - pxLocal;
      const dz = cz + Math.sin(thNext) * rNext - pzLocal;

      const targetYaw =
        greeting && pPos ? Math.atan2(pPos.x - worldX, pPos.z - worldZ) : Math.atan2(dx, dz);
      let yawDiff = targetYaw - yawRef.current;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      yawRef.current += yawDiff * Math.min(1, dt * 6.5);

      if (roamGroupRef.current) {
        roamGroupRef.current.position.set(pxLocal, 0, pzLocal);
        roamGroupRef.current.rotation.y = yawRef.current;
      }
      const basePos = props.position;
      PUPPY_WORLD_POS.x = pxLocal + (basePos ? basePos[0] : 0);
      PUPPY_WORLD_POS.y = basePos ? basePos[1] : 0;
      PUPPY_WORLD_POS.z = pzLocal + (basePos ? basePos[2] : 0);

      const trotCycle = th * 18.0;

      // Tail: lively trot wag -> fast happy seated sweep
      if (tailRef.current) {
        const wagSpeed = 11.5 + (14.5 - 11.5) * s + pet * 4.0;
        const wagAmp = 0.36 + (0.54 - 0.36) * s + pet * 0.14;
        tailRef.current.position.set(
          0,
          0.23 + (0.105 - 0.23) * s,
          -0.145 + (-0.132 + 0.145) * s
        );
        tailRef.current.rotation.y = Math.sin(t * wagSpeed) * wagAmp;
        tailRef.current.rotation.z = Math.cos(t * wagSpeed) * (wagAmp * 0.32);
        tailRef.current.rotation.x = -0.52 + (-0.82 + 0.52) * s + Math.sin(t * 4.0) * 0.08;
      }

      // Hop / trot bounce + joyful petted hop
      if (hopGroupRef.current) {
        const trotBounce = Math.abs(Math.sin(trotCycle)) * 0.028 * w;
        const petHopWave = Math.abs(Math.sin(t * 7.2));
        const petHop = petHopWave * 0.135 * pet;
        const petSquash = Math.max(0, 1 - petHopWave * 3.5) * pet;

        hopGroupRef.current.position.set(0, trotBounce + petHop, Math.sin(t * 2.4) * 0.02 * pet);
        hopGroupRef.current.rotation.set(
          Math.cos(trotCycle) * 0.045 * w + Math.sin(t * 7.2) * 0.07 * pet,
          Math.sin(t * 0.9) * 0.04 * s,
          Math.sin(trotCycle * 0.5) * 0.03 * w
        );
        hopGroupRef.current.scale.set(
          1 + petSquash * 0.06,
          1 - petSquash * 0.07,
          1 + petSquash * 0.06
        );
      }

      // Legs: smooth blend between diagonal trot cycle and seated folded haunches
      for (let i = 0; i < PUPPY_PAWS.length; i++) {
        const leg = legRefs.current[i];
        if (!leg) continue;
        const paw = PUPPY_PAWS[i];

        const legPhase =
          trotCycle + (paw.isFront ? 0 : Math.PI) + (paw.side > 0 ? Math.PI : 0);
        const trotSwing = Math.sin(legPhase) * 0.55 * w;
        const trotLift = Math.max(0, Math.cos(legPhase)) * 0.032 * w;

        if (paw.isFront) {
          leg.position.set(paw.x, trotLift * (1 - s), paw.z + 0.005 * s);
          leg.rotation.set(trotSwing * (1 - s) + -0.08 * s, 0, 0);
        } else {
          leg.position.set(
            paw.x * (1 + 0.24 * s),
            trotLift * (1 - s) + 0.012 * s,
            paw.z + 0.052 * s
          );
          leg.rotation.set(trotSwing * (1 - s) + -1.18 * s, paw.side * 0.16 * s, 0);
        }
      }

      // Torso & Collar
      if (bodyRef.current) {
        const pantFreq = 6.5 + s * 2.0 + pet * 3.0;
        const breathe = Math.sin(t * pantFreq) * (0.022 + pet * 0.012);
        bodyRef.current.position.set(
          0,
          0.195 + (0.165 - 0.195) * s,
          -0.005 + (-0.022 + 0.005) * s
        );
        bodyRef.current.rotation.set(-0.52 * s, 0, Math.sin(t * 8.0) * 0.035 * pet);
        bodyRef.current.scale.set(1 + breathe * 0.55, 1 + breathe, 1);
      }

      if (collarRef.current) {
        collarRef.current.position.set(
          0,
          0.272 + 0.003 * s,
          0.092 + (0.058 - 0.092) * s
        );
        collarRef.current.rotation.set(0.38 + (0.08 - 0.38) * s, 0, 0);
      }

      if (collarTagRef.current) {
        const jingleSpeed = 10.0 + pet * 4.5;
        const jingleAmp = 0.24 * w + 0.12 * s + 0.22 * pet;
        collarTagRef.current.rotation.z = Math.sin(t * jingleSpeed) * jingleAmp;
        collarTagRef.current.rotation.x =
          Math.PI / 2 + 0.15 + Math.cos(t * jingleSpeed * 0.7) * (jingleAmp * 0.45);
      }

      // Head: curious glances toward the campfire while patrolling, happy tilt toward hero when seated
      if (headRef.current) {
        let fireAngle = Math.atan2(cx - pxLocal, cz - pzLocal) - yawRef.current;
        while (fireAngle > Math.PI) fireAngle -= Math.PI * 2;
        while (fireAngle < -Math.PI) fireAngle += Math.PI * 2;
        const clampedFireLook = Math.max(-0.55, Math.min(0.55, fireAngle));
        const glanceWeight = Math.max(0, Math.sin(t * 0.65)) * (1 - s);

        headRef.current.position.set(
          0,
          0.305 + (0.326 - 0.305) * s,
          0.115 + (0.068 - 0.115) * s
        );
        headRef.current.rotation.y =
          clampedFireLook * glanceWeight + Math.sin(t * 0.9) * 0.12 * s;
        headRef.current.rotation.z =
          Math.sin(t * (2.0 + pet * 2.4)) * (0.06 + 0.1 * s + 0.06 * pet);
        headRef.current.rotation.x =
          -0.05 - 0.08 * s + Math.sin(t * (4.0 + pet * 2.5)) * (0.04 + 0.05 * pet);
      }

      // Ears & tongue & blink
      if (earLeftRef.current && earRightRef.current) {
        const earBounce =
          Math.sin(trotCycle - 0.4) * 0.14 * w +
          Math.sin(t * 6.4 - 0.5) * (0.08 * s + 0.2 * pet);
        earLeftRef.current.rotation.z = 0.24 + earBounce;
        earRightRef.current.rotation.z = -0.24 - earBounce;
        earLeftRef.current.rotation.x = 0.1 + 0.1 * w + Math.cos(t * 6.4) * 0.08 * pet;
        earRightRef.current.rotation.x = 0.1 + 0.1 * w + Math.cos(t * 6.4) * 0.08 * pet;
      }

      if (tongueRef.current) {
        const pantRate = 10.5 + pet * 3.5;
        tongueRef.current.rotation.x = 0.52 + Math.sin(t * pantRate) * (0.14 + 0.08 * pet);
      }

      const blinkCycle = (t * 0.26) % 1.0;
      const blinkScaleY = blinkCycle > 0.94 ? 0.12 : 1.0;
      if (eyeLeftRef.current && eyeRightRef.current) {
        eyeLeftRef.current.scale.y = blinkScaleY;
        eyeRightRef.current.scale.y = blinkScaleY;
      }
      return;
    }

    const isHappy = state === 'happy';
    const isRunning = state === 'running';
    const isSitting = state === 'sitting';

    // Periodic idle play-bow / curious sniff window (every ~8s)
    const idleCycle = (t * 0.125) % 1.0;
    let bowAmount = 0;
    if (state === 'idle' && idleCycle > 0.58 && idleCycle < 0.84) {
      const u = (idleCycle - 0.58) / 0.26;
      bowAmount = Math.sin(u * Math.PI);
    }

    // 1. Running patrol path around origin when state === 'running'
    if (roamGroupRef.current) {
      if (isRunning && runRadius > 0) {
        const ang = t * 1.95;
        const rx = runRadius;
        const rz = runRadius * 0.82;
        const x = Math.cos(ang) * rx;
        const z = Math.sin(ang) * rz;
        const dx = -rx * Math.sin(ang);
        const dz = rz * Math.cos(ang);
        roamGroupRef.current.position.set(x, 0, z);
        roamGroupRef.current.rotation.y = Math.atan2(dx, dz);
      } else {
        roamGroupRef.current.position.set(0, 0, 0);
        roamGroupRef.current.rotation.y = 0;
      }
    }

    // 2. Tail position & wag
    if (tailRef.current) {
      if (isSitting) {
        // Tail rests lower behind seated rump and sweeps gently across ground
        tailRef.current.position.set(0, 0.105, -0.132);
        tailRef.current.rotation.y = Math.sin(t * 7.4) * 0.42;
        tailRef.current.rotation.z = Math.cos(t * 7.4) * 0.18;
        tailRef.current.rotation.x = -0.82 + Math.sin(t * 3.7) * 0.06;
      } else if (isRunning) {
        tailRef.current.position.set(0, 0.23, -0.145);
        tailRef.current.rotation.y = Math.sin(t * 14.0) * 0.32;
        tailRef.current.rotation.z = Math.cos(t * 14.0) * 0.12;
        tailRef.current.rotation.x = -0.68 + Math.sin(t * 12.0) * 0.14;
      } else {
        tailRef.current.position.set(0, 0.23, -0.145);
        const wagSpeed = isHappy ? 16.0 : 8.2 + bowAmount * 6.5;
        const wagAmp = isHappy ? 0.62 : 0.32 + bowAmount * 0.28;
        tailRef.current.rotation.y = Math.sin(t * wagSpeed) * wagAmp;
        tailRef.current.rotation.z = Math.cos(t * wagSpeed) * (wagAmp * 0.36);
        tailRef.current.rotation.x = -0.34 + bowAmount * 0.18 + Math.sin(t * (wagSpeed * 0.5)) * 0.09;
      }
    }

    // 3. Hop / Gallop / Sit posture on hopGroupRef
    if (hopGroupRef.current) {
      if (isRunning) {
        const gallop = t * 12.5;
        const bound = Math.max(0, Math.sin(gallop));
        const pitch = Math.cos(gallop) * 0.14;
        hopGroupRef.current.position.set(0, bound * 0.075, 0);
        hopGroupRef.current.rotation.set(pitch, 0, Math.sin(gallop * 0.5) * 0.04);
        hopGroupRef.current.scale.set(1, 1, 1);
      } else if (isSitting) {
        hopGroupRef.current.position.set(0, 0, 0);
        hopGroupRef.current.rotation.set(0, Math.sin(t * 0.9) * 0.04, 0);
        hopGroupRef.current.scale.set(1, 1, 1);
      } else if (isHappy) {
        const hopPhase = t * 6.4;
        const hopWave = Math.abs(Math.sin(hopPhase));
        const squash = Math.max(0, 1 - hopWave * 3.5);
        hopGroupRef.current.position.set(0, hopWave * 0.125, Math.sin(t * 2.1) * 0.045);
        hopGroupRef.current.rotation.set(Math.sin(hopPhase) * 0.08, Math.sin(t * 3.2) * 0.18, Math.sin(t * 6.4) * 0.05);
        hopGroupRef.current.scale.set(1 + squash * 0.06, 1 - squash * 0.07, 1 + squash * 0.06);
      } else {
        hopGroupRef.current.position.set(0, 0, 0);
        hopGroupRef.current.rotation.set(
          bowAmount * 0.22 + Math.sin(t * 2.4) * 0.014,
          Math.sin(t * 1.1) * 0.06,
          Math.sin(t * 2.2) * 0.015
        );
        hopGroupRef.current.scale.set(1, 1 - bowAmount * 0.04, 1);
      }
    }

    // 4. Leg & Paw articulation across all 4 states
    for (let i = 0; i < PUPPY_PAWS.length; i++) {
      const leg = legRefs.current[i];
      if (!leg) continue;
      const paw = PUPPY_PAWS[i];

      if (isSitting) {
        if (paw.isFront) {
          // Upright planted front legs
          leg.position.set(paw.x, 0, paw.z + 0.005);
          leg.rotation.set(-0.08, 0, 0);
        } else {
          // Folded hind haunches resting cleanly along y = 0
          leg.position.set(paw.x * 1.24, 0.012, paw.z + 0.052);
          leg.rotation.set(-1.18, paw.side * 0.16, 0);
        }
      } else if (isRunning) {
        // Energetic bounding gallop (front pair leads, hind pair pushes off)
        const gallop = t * 12.5;
        const phase = paw.isFront
          ? gallop + (paw.side > 0 ? 0.25 : 0)
          : gallop + Math.PI + (paw.side > 0 ? 0.25 : 0);
        const swing = Math.sin(phase);
        const lift = Math.max(0, Math.cos(phase));
        leg.position.set(paw.x, lift * 0.036, paw.z);
        leg.rotation.set(swing * 0.72, 0, 0);
      } else if (isHappy) {
        const stepPhase = t * 12.8 + (paw.isFront ? 0 : Math.PI * 0.5) + (paw.side > 0 ? 0 : Math.PI);
        const lift = Math.max(0, Math.sin(stepPhase));
        leg.position.set(paw.x, lift * 0.032, paw.z);
        leg.rotation.set((paw.isFront ? -0.35 : 0.25) * lift, 0, 0);
      } else if (paw.isFront && bowAmount > 0.05) {
        const tap = paw.side > 0 ? Math.sin(t * 8.0) * 0.25 : 0;
        leg.position.set(paw.x, paw.side > 0 ? Math.max(0, tap) * 0.03 : 0, paw.z);
        leg.rotation.set(-bowAmount * 0.35 - Math.max(0, tap) * 0.3, 0, 0);
      } else {
        leg.position.set(paw.x, 0, paw.z);
        leg.rotation.set(0, 0, 0);
      }
    }

    // 5. Torso & Collar placement (tilted upright for sitting, horizontal for standing/running)
    if (bodyRef.current) {
      const pantFreq = isRunning ? 10.5 : isHappy ? 7.8 : 3.4;
      const pantAmp = isRunning ? 0.025 : isHappy ? 0.032 : 0.02;
      const breathe = Math.sin(t * pantFreq) * pantAmp;

      if (isSitting) {
        bodyRef.current.position.set(0, 0.165, -0.022);
        bodyRef.current.rotation.set(-0.52, 0, 0);
      } else {
        bodyRef.current.position.set(0, 0.195, -0.005);
        bodyRef.current.rotation.set(0, 0, isHappy ? Math.sin(t * 8.0) * 0.04 : 0);
      }
      bodyRef.current.scale.set(1 + breathe * 0.55, 1 + breathe, 1);
    }

    if (collarRef.current) {
      if (isSitting) {
        collarRef.current.position.set(0, 0.275, 0.058);
        collarRef.current.rotation.set(0.08, 0, 0);
      } else {
        collarRef.current.position.set(0, 0.272, 0.092);
        collarRef.current.rotation.set(0.38, 0, 0);
      }
    }

    // Dangling gold collar tag jingle
    if (collarTagRef.current) {
      const jingleSpeed = isRunning ? 15.0 : isHappy ? 13.5 : 4.2;
      const jingleAmp = isRunning ? 0.45 : isHappy ? 0.38 : 0.08 + bowAmount * 0.16;
      collarTagRef.current.rotation.z = Math.sin(t * jingleSpeed) * jingleAmp;
      collarTagRef.current.rotation.x = Math.PI / 2 + 0.15 + Math.cos(t * jingleSpeed * 0.7) * (jingleAmp * 0.45);
    }

    // 6. Head placement, curious tilts, sniffs & joyful bobs
    if (headRef.current) {
      const sniffTwitch = Math.sin(t * 14.0) * Math.max(0, Math.sin(t * 1.3)) * 0.025;
      if (isSitting) {
        headRef.current.position.set(0, 0.326, 0.068);
        headRef.current.rotation.z = Math.sin(t * 1.3) * 0.15;
        headRef.current.rotation.x = -0.10 + Math.sin(t * 2.2) * 0.04 + sniffTwitch;
        headRef.current.rotation.y = Math.sin(t * 0.85) * 0.18;
      } else if (isRunning) {
        headRef.current.position.set(0, 0.305, 0.115);
        headRef.current.rotation.z = Math.sin(t * 6.25) * 0.06;
        headRef.current.rotation.x = -0.06 + Math.sin(t * 12.5) * 0.08;
        headRef.current.rotation.y = Math.sin(t * 2.0) * 0.08;
      } else if (isHappy) {
        headRef.current.position.set(0, 0.305, 0.115);
        headRef.current.rotation.z = Math.sin(t * 3.8) * 0.18;
        headRef.current.rotation.x = -0.10 + Math.sin(t * 6.4) * 0.12 + sniffTwitch;
        headRef.current.rotation.y = Math.sin(t * 2.6) * 0.16;
      } else {
        headRef.current.position.set(0, 0.305, 0.115);
        headRef.current.rotation.z = Math.sin(t * 1.4) * 0.11 + bowAmount * 0.12;
        headRef.current.rotation.x = -bowAmount * 0.25 + Math.sin(t * 2.4) * 0.045 + sniffTwitch;
        headRef.current.rotation.y = Math.sin(t * 0.95) * 0.14;
      }
    }

    // Floppy ear bounce & wind stream when running
    if (earLeftRef.current && earRightRef.current) {
      if (isRunning) {
        const earFlap = Math.sin(t * 12.5 - 0.4) * 0.32;
        earLeftRef.current.rotation.z = 0.34 + earFlap;
        earRightRef.current.rotation.z = -0.34 - earFlap;
        earLeftRef.current.rotation.x = 0.28 + Math.cos(t * 12.5) * 0.18;
        earRightRef.current.rotation.x = 0.28 + Math.cos(t * 12.5) * 0.18;
      } else {
        const earBounce = isHappy
          ? Math.sin(t * 6.4 - 0.5) * 0.28
          : Math.sin(t * 3.2) * 0.05 + bowAmount * 0.14;
        earLeftRef.current.rotation.z = 0.22 + earBounce;
        earRightRef.current.rotation.z = -0.22 - earBounce;
        earLeftRef.current.rotation.x = 0.08 + (isHappy ? Math.cos(t * 6.4) * 0.12 : bowAmount * 0.15);
        earRightRef.current.rotation.x = 0.08 + (isHappy ? Math.cos(t * 6.4) * 0.12 : bowAmount * 0.15);
      }
    }

    // Cheerful panting tongue flutter
    if (tongueRef.current) {
      const pantRate = isRunning ? 14.0 : isHappy ? 12.5 : 5.8;
      const pantOffset = Math.sin(t * pantRate) * (isRunning || isHappy ? 0.2 : 0.08);
      tongueRef.current.rotation.x = 0.52 + pantOffset;
    }

    // Periodic natural eye blink
    const blinkCycle = (t * 0.26) % 1.0;
    const blinkScaleY = blinkCycle > 0.94 ? 0.12 : 1.0;
    if (eyeLeftRef.current && eyeRightRef.current) {
      eyeLeftRef.current.scale.y = blinkScaleY;
      eyeRightRef.current.scale.y = blinkScaleY;
    }
  });

  return (
    <group {...props}>
      <group ref={roamGroupRef}>
        <group ref={hopGroupRef}>
          {/* Four sturdy legs + cream paws resting cleanly on y = 0 */}
          {PUPPY_PAWS.map((p, idx) => (
            <group
              key={idx}
              ref={(el) => {
                legRefs.current[idx] = el;
              }}
              position={[p.x, 0, p.z]}
            >
              <mesh position={[0, 0.022, 0.012]} scale={[1.02, 0.72, 1.28]} castShadow receiveShadow>
                <sphereGeometry args={[0.031, 10, 10]} />
                <meshToonMaterial color="#F8E6BA" gradientMap={gradientMap} />
              </mesh>
              <mesh
                position={[0, 0.022, 0.012]}
                scale={[1.08, 0.77, 1.34]}
                material={outlineMat}
              >
                <sphereGeometry args={[0.031, 10, 10]} />
              </mesh>

              <mesh position={[0, 0.09, 0]} castShadow receiveShadow>
                <cylinderGeometry args={[0.028, 0.025, 0.135, 10]} />
                <meshToonMaterial color="#F3B749" gradientMap={gradientMap} />
              </mesh>
              <mesh position={[0, 0.09, 0]} scale={[1.07, 1.01, 1.07]} material={outlineMat}>
                <cylinderGeometry args={[0.028, 0.025, 0.135, 10]} />
              </mesh>
            </group>
          ))}

          {/* Torso & chest assembly */}
          <group ref={bodyRef} position={[0, 0.195, -0.005]}>
            <mesh scale={[0.92, 0.88, 1.45]} castShadow receiveShadow>
              <sphereGeometry args={[0.108, 16, 14]} />
              <meshToonMaterial color="#F3B749" gradientMap={gradientMap} />
            </mesh>
            <mesh scale={[0.96, 0.92, 1.49]} material={outlineMat}>
              <sphereGeometry args={[0.108, 16, 14]} />
            </mesh>

            <mesh position={[0, -0.045, 0.01]} scale={[0.74, 0.55, 1.15]}>
              <sphereGeometry args={[0.09, 12, 10]} />
              <meshToonMaterial color="#F9E8BE" gradientMap={gradientMap} />
            </mesh>
            <mesh position={[0, 0.01, 0.115]} scale={[0.78, 0.85, 0.55]} castShadow receiveShadow>
              <sphereGeometry args={[0.088, 12, 10]} />
              <meshToonMaterial color="#F9E8BE" gradientMap={gradientMap} />
            </mesh>
          </group>

          {/* Red Collar + Gleaming Gold Medal Tag */}
          <group ref={collarRef} position={[0, 0.272, 0.092]} rotation={[0.38, 0, 0]}>
            <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
              <torusGeometry args={[0.078, 0.015, 8, 18]} />
              <meshToonMaterial color="#C9382E" gradientMap={gradientMap} />
            </mesh>
            <mesh rotation={[Math.PI / 2, 0, 0]} scale={[1.03, 1.03, 1.04]} material={outlineMat}>
              <torusGeometry args={[0.078, 0.015, 8, 18]} />
            </mesh>
            <mesh position={[0, -0.012, 0.08]} castShadow>
              <torusGeometry args={[0.009, 0.0028, 6, 10]} />
              <meshStandardMaterial color="#F5C542" metalness={0.75} roughness={0.22} />
            </mesh>
            <mesh ref={collarTagRef} position={[0, -0.028, 0.084]} rotation={[Math.PI / 2 + 0.15, 0, 0]} castShadow>
              <cylinderGeometry args={[0.02, 0.02, 0.008, 14]} />
              <meshStandardMaterial
                color="#FAD04C"
                emissive="#A67412"
                emissiveIntensity={0.22}
                metalness={0.78}
                roughness={0.2}
              />
            </mesh>
          </group>

          {/* Upturned wagging tail */}
          <group ref={tailRef} position={[0, 0.23, -0.145]}>
            <mesh position={[0, 0.055, -0.02]} rotation={[-0.35, 0, 0]} castShadow>
              <cylinderGeometry args={[0.019, 0.026, 0.12, 8]} />
              <meshToonMaterial color="#F3B749" gradientMap={gradientMap} />
            </mesh>
            <mesh
              position={[0, 0.055, -0.02]}
              rotation={[-0.35, 0, 0]}
              scale={[1.09, 1.02, 1.09]}
              material={outlineMat}
            >
              <cylinderGeometry args={[0.019, 0.026, 0.12, 8]} />
            </mesh>
            <mesh position={[0, 0.125, -0.032]} rotation={[0.1, 0, 0]} castShadow>
              <sphereGeometry args={[0.023, 10, 10]} />
              <meshToonMaterial color="#F8E6BA" gradientMap={gradientMap} />
            </mesh>
            <mesh position={[0, 0.125, -0.032]} scale={1.1} material={outlineMat}>
              <sphereGeometry args={[0.023, 10, 10]} />
            </mesh>
          </group>

          {/* Head, floppy ears, sculpted muzzle & cheeks, wet nose, eyes & panting tongue */}
          <group ref={headRef} position={[0, 0.305, 0.115]}>
            <mesh position={[0, 0.068, 0.015]} scale={[1.04, 0.96, 1.0]} castShadow receiveShadow>
              <sphereGeometry args={[0.105, 16, 14]} />
              <meshToonMaterial color="#F3B749" gradientMap={gradientMap} />
            </mesh>
            <mesh
              position={[0, 0.068, 0.015]}
              scale={[1.08, 1.0, 1.04]}
              material={outlineMat}
            >
              <sphereGeometry args={[0.105, 16, 14]} />
            </mesh>

            <mesh position={[0, 0.036, 0.104]} scale={[0.92, 0.72, 0.92]} castShadow receiveShadow>
              <sphereGeometry args={[0.052, 12, 10]} />
              <meshToonMaterial color="#F9E8BE" gradientMap={gradientMap} />
            </mesh>
            <mesh position={[0, 0.036, 0.104]} scale={[0.97, 0.77, 0.97]} material={outlineMat}>
              <sphereGeometry args={[0.052, 12, 10]} />
            </mesh>

            {[-1, 1].map((side) => (
              <group key={side}>
                <mesh
                  position={[side * 0.036, 0.028, 0.095]}
                  scale={[0.88, 0.76, 0.8]}
                  castShadow
                  receiveShadow
                >
                  <sphereGeometry args={[0.034, 10, 10]} />
                  <meshToonMaterial color="#FCECC6" gradientMap={gradientMap} />
                </mesh>
                <mesh
                  position={[side * 0.044, 0.104, 0.088]}
                  rotation={[0, 0, -side * 0.22]}
                  scale={[1.1, 0.55, 0.7]}
                >
                  <sphereGeometry args={[0.016, 8, 8]} />
                  <meshToonMaterial color="#F9C966" gradientMap={gradientMap} />
                </mesh>
              </group>
            ))}

            <mesh position={[0, 0.004, 0.096]} rotation={[0.28, 0, 0]}>
              <sphereGeometry args={[0.028, 10, 8]} />
              <meshToonMaterial color="#6B2B2B" gradientMap={gradientMap} />
            </mesh>
            <mesh
              ref={tongueRef}
              position={[0, -0.004, 0.117]}
              rotation={[0.52, 0, 0]}
              scale={[0.86, 0.44, 1.28]}
            >
              <sphereGeometry args={[0.022, 10, 8]} />
              <meshToonMaterial color="#EE7882" gradientMap={gradientMap} />
            </mesh>

            <mesh position={[0, 0.057, 0.148]} scale={[1.18, 0.85, 0.9]}>
              <sphereGeometry args={[0.0185, 10, 8]} />
              <meshStandardMaterial color="#221A16" roughness={0.18} metalness={0.08} />
            </mesh>
            <mesh position={[0.005, 0.063, 0.162]}>
              <sphereGeometry args={[0.0042, 6, 6]} />
              <meshBasicMaterial color="#FFFFFF" />
            </mesh>

            {[
              { side: -1, ref: eyeLeftRef },
              { side: 1, ref: eyeRightRef },
            ].map(({ side, ref }) => (
              <group key={side} ref={ref} position={[side * 0.048, 0.082, 0.097]}>
                <mesh>
                  <sphereGeometry args={[0.0175, 12, 10]} />
                  <meshStandardMaterial color="#1C1614" roughness={0.18} />
                </mesh>
                <mesh position={[side * 0.005, 0.006, 0.0145]}>
                  <sphereGeometry args={[0.0058, 6, 6]} />
                  <meshBasicMaterial color="#FFFFFF" />
                </mesh>
                <mesh position={[-side * 0.004, -0.004, 0.014]}>
                  <sphereGeometry args={[0.0026, 6, 6]} />
                  <meshBasicMaterial color="#FFFFFF" />
                </mesh>
              </group>
            ))}

            <group ref={earLeftRef} position={[0.092, 0.095, 0.005]} rotation={[0.08, 0, 0.22]}>
              <mesh position={[0.018, -0.048, 0]} scale={[0.55, 1.25, 0.85]} castShadow>
                <sphereGeometry args={[0.048, 10, 10]} />
                <meshToonMaterial color="#DF972B" gradientMap={gradientMap} />
              </mesh>
              <mesh
                position={[0.018, -0.048, 0]}
                scale={[0.6, 1.3, 0.9]}
                material={outlineMat}
              >
                <sphereGeometry args={[0.048, 10, 10]} />
              </mesh>
            </group>
            <group ref={earRightRef} position={[-0.092, 0.095, 0.005]} rotation={[0.08, 0, -0.22]}>
              <mesh position={[-0.018, -0.048, 0]} scale={[0.55, 1.25, 0.85]} castShadow>
                <sphereGeometry args={[0.048, 10, 10]} />
                <meshToonMaterial color="#DF972B" gradientMap={gradientMap} />
              </mesh>
              <mesh
                position={[-0.018, -0.048, 0]}
                scale={[0.6, 1.3, 0.9]}
                material={outlineMat}
              >
                <sphereGeometry args={[0.048, 10, 10]} />
              </mesh>
            </group>
          </group>
        </group>
      </group>
    </group>
  );
}

/**
 * Stylized farm hen (~0.42m tall, grounded at y = 0, facing +Z).
 * variant: 'white' | 'brown'
 * behavior: 'pecking' | 'hopping' | 'walking' | 'idle'
 * Every behavior includes active local movement, alternating leg stepping, head-bob,
 * pecking/clucking, wing flaps, and staccato avian glances.
 * Supports behavior: 'pecking' | 'hopping' | 'walking' | 'idle' | 'nesting',
 * optional hasEgg (shows warm cream egg peeking underneath when nesting),
 * and optional targetSpot ([x, z] local attraction target when feed is scattered).
 */
export function Chicken({
  variant = 'white',
  behavior = 'pecking',
  phaseOffset = 0,
  roamRadius = 0.36,
  hasEgg = false,
  targetSpot = null,
  ...props
}) {
  const palette = CHICKEN_PALETTES[variant] || CHICKEN_PALETTES.white;

  const { gradientMap, outlineMat } = useMemo(
    () => ({
      gradientMap: getToonGradient(4),
      outlineMat: getOutlineMaterial('#2B1A10'),
    }),
    []
  );

  const strutGroupRef = useRef();
  const hopGroupRef = useRef();
  const bodyPivotRef = useRef();
  const headPivotRef = useRef();
  const lowerBeakRef = useRef();
  const leftWingRef = useRef();
  const rightWingRef = useRef();
  const tailRef = useRef();
  const leftLegRef = useRef();
  const rightLegRef = useRef();
  const eyeLeftRef = useRef();
  const eyeRightRef = useRef();
  const posRef = useRef({ x: 0, z: 0, yaw: 0 });

  useFrame(({ clock }, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = clock.getElapsedTime() + phaseOffset;

    if (!hopGroupRef.current || !bodyPivotRef.current || !headPivotRef.current) return;

    let hopY = 0;
    let bodyBaseY = 0.125;
    let bodyScaleX = 1;
    let bodyScaleY = 1;
    let bodyScaleZ = 1;
    let bodyPitch = 0;
    let bodyRoll = 0;
    let bodyBobY = 0;
    let headPitch = 0;
    let headYaw = 0;
    let headRoll = 0;
    let beakOpen = 0;
    let wingFlap = 0;
    let wingSpread = 0;
    let tailPitch = 0;
    let tailYaw = 0;
    let legLRot = 0;
    let legRRot = 0;
    let legLY = 0;
    let legRY = 0;

    const isNesting = behavior === 'nesting';
    const hasTarget = !isNesting && Array.isArray(targetSpot) && targetSpot.length >= 2;

    // Continuous smooth figure-8 / elliptical yard patrol for roaming chickens
    const walkSpeed =
      behavior === 'walking' ? 1.55 : behavior === 'hopping' ? 1.15 : behavior === 'pecking' ? 0.65 : 0.55;
    let moveFactor = 1.0;
    let isTrottingToTarget = false;
    let isPeckingAtTarget = false;

    if (hasTarget && strutGroupRef.current) {
      const dx = targetSpot[0] - posRef.current.x;
      const dz = targetSpot[1] - posRef.current.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.08) {
        isTrottingToTarget = true;
        const stepDist = Math.min(dist, 1.65 * dt);
        posRef.current.x += (dx / dist) * stepDist;
        posRef.current.z += (dz / dist) * stepDist;
        const desiredYaw = Math.atan2(dx, dz);
        let diff = desiredYaw - posRef.current.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        posRef.current.yaw += diff * Math.min(1, dt * 10);
      } else {
        isPeckingAtTarget = true;
      }
    }

    if (isNesting) {
      // Cozy tucked broody pose settled onto straw nest
      moveFactor = 0;
      bodyBaseY = 0.044;
      const breathe = Math.sin(t * 2.4);
      bodyScaleX = 1.04 + breathe * 0.018;
      bodyScaleY = 0.92 + breathe * 0.024;
      bodyScaleZ = 1.02 + breathe * 0.015;
      bodyPitch = 0.06 + breathe * 0.018;
      bodyRoll = Math.sin(t * 1.1) * 0.025;
      headPitch = 0.08 + Math.sin(t * 2.2) * 0.055;
      headYaw = Math.sin(t * 0.95) * 0.16;
      headRoll = Math.sin(t * 1.4) * 0.065;
      wingFlap = -0.06 + Math.sin(t * 1.8) * 0.015;
      wingSpread = -0.05;
      tailPitch = -0.14 + Math.sin(t * 1.6) * 0.03;
      legLRot = -1.22;
      legRRot = -1.22;
      legLY = -0.06;
      legRY = -0.06;
      beakOpen = Math.max(0, Math.sin(t * 3.1) - 0.85) * 0.35;
    } else if (isTrottingToTarget) {
      // Brisk eager trot toward scattered feed
      const stridePhase = t * 13.0;
      const step = Math.sin(stridePhase);
      const liftL = Math.max(0, Math.cos(stridePhase));
      const liftR = Math.max(0, -Math.cos(stridePhase));
      legLRot = step * 0.56;
      legRRot = -step * 0.56;
      legLY = liftL * 0.03;
      legRY = liftR * 0.03;
      bodyBobY = Math.abs(step) * 0.018;
      bodyRoll = step * 0.075;
      bodyPitch = 0.14 + Math.abs(step) * 0.04;
      headPitch = Math.sin(stridePhase * 2) * 0.16;
      headYaw = Math.sin(t * 3.2) * 0.08;
      wingFlap = Math.abs(step) * 0.18 + 0.06;
      tailPitch = Math.sin(stridePhase * 2) * 0.1;
      beakOpen = Math.max(0, Math.sin(t * 8.0) - 0.65) * 0.45;
    } else if (isPeckingAtTarget) {
      // Lively rapid head-bob pecking at scattered golden grain
      const peckWave = Math.max(0, Math.sin(t * 15.5));
      const peckEnv = Math.pow(peckWave, 1.15);
      const shuffle = Math.sin(t * 9.5);
      bodyBobY = -peckEnv * 0.015;
      bodyPitch = 0.28 + peckEnv * 0.62;
      headPitch = 0.22 + peckEnv * 0.52;
      headYaw = Math.sin(t * 5.2) * 0.22;
      headRoll = Math.sin(t * 7.4) * 0.08;
      beakOpen = peckWave * 0.45;
      tailPitch = peckEnv * 0.28;
      wingFlap = peckEnv * 0.16;
      legLRot = shuffle * 0.16;
      legRRot = -shuffle * 0.16;
      legLY = Math.max(0, shuffle) * 0.012;
      legRY = Math.max(0, -shuffle) * 0.012;
    } else if (behavior === 'walking') {
      // Brisk strutting walk with alternating leg stride & classic avian head-bob forward/back
      const stridePhase = t * 9.8;
      const step = Math.sin(stridePhase);
      const liftL = Math.max(0, Math.cos(stridePhase));
      const liftR = Math.max(0, -Math.cos(stridePhase));
      legLRot = step * 0.48;
      legRRot = -step * 0.48;
      legLY = liftL * 0.026;
      legRY = liftR * 0.026;
      bodyBobY = Math.abs(step) * 0.016;
      bodyRoll = step * 0.065;
      bodyPitch = 0.08 + Math.abs(step) * 0.04;
      headPitch = Math.sin(stridePhase * 2) * 0.14;
      headYaw = Math.sin(t * 2.1) * 0.14;
      wingFlap = Math.abs(step) * 0.09;
      tailPitch = Math.sin(stridePhase * 2) * 0.08;
      beakOpen = Math.max(0, Math.sin(t * 6.0) - 0.72) * 0.5;
    } else if (behavior === 'pecking') {
      // 4-phase routine: walk forward -> scratch ground -> quick triple peck -> alert look
      const cycle = (t * 0.42) % 1.0;
      if (cycle < 0.30) {
        // Strutting step toward next feed spot
        const step = Math.sin(t * 8.6);
        legLRot = step * 0.42;
        legRRot = -step * 0.42;
        legLY = Math.max(0, Math.cos(t * 8.6)) * 0.022;
        legRY = Math.max(0, -Math.cos(t * 8.6)) * 0.022;
        bodyBobY = Math.abs(step) * 0.014;
        bodyRoll = step * 0.05;
        headPitch = Math.sin(t * 17.2) * 0.1;
      } else if (cycle < 0.50) {
        moveFactor = 0.1;
        const u = (cycle - 0.30) / 0.20;
        const scratch = Math.sin(u * Math.PI * 2);
        legLRot = scratch * 0.48;
        legLY = Math.max(0, scratch) * 0.024;
        legRRot = -scratch * 0.16;
        bodyPitch = 0.18;
        wingFlap = Math.abs(scratch) * 0.22;
        headPitch = -0.15;
      } else if (cycle < 0.82) {
        moveFactor = 0.05;
        const u = (cycle - 0.50) / 0.32;
        const peckWave = Math.max(0, Math.sin(u * Math.PI * 3));
        const peckEnv = Math.pow(peckWave, 1.3);
        bodyPitch = peckEnv * 0.68;
        headPitch = peckEnv * 0.42;
        beakOpen = peckWave * 0.34;
        tailPitch = peckEnv * 0.24;
        wingFlap = peckEnv * 0.08;
      } else {
        moveFactor = 0.2;
        const u = (cycle - 0.82) / 0.18;
        headYaw = Math.round(Math.sin(u * Math.PI * 4) * 2) * 0.22;
        headRoll = Math.sin(u * Math.PI * 2) * 0.14;
        beakOpen = Math.max(0, Math.sin(u * Math.PI * 6)) * 0.14;
      }
    } else if (behavior === 'hopping') {
      // Strut -> crouch -> flutter hop -> landing strut
      const cycle = (t * 0.72) % 1.0;
      if (cycle < 0.16) {
        moveFactor = 0.25;
        const crouch = Math.sin((cycle / 0.16) * Math.PI);
        bodyBobY = -crouch * 0.024;
        bodyPitch = crouch * 0.18;
        tailPitch = crouch * 0.15;
      } else if (cycle < 0.56) {
        const air = (cycle - 0.16) / 0.4;
        const arc = Math.sin(air * Math.PI);
        hopY = arc * 0.16;
        bodyPitch = -0.18 * arc;
        wingFlap = Math.sin(air * Math.PI * 5.0) * 0.55 + 0.42;
        wingSpread = arc * 0.18;
        tailPitch = -0.28 * arc;
        legLRot = arc * 0.48;
        legRRot = arc * 0.38;
        beakOpen = arc * 0.28;
      } else {
        // Strutting steps after landing
        const step = Math.sin(t * 9.0);
        legLRot = step * 0.4;
        legRRot = -step * 0.4;
        legLY = Math.max(0, Math.cos(t * 9.0)) * 0.02;
        legRY = Math.max(0, -Math.cos(t * 9.0)) * 0.02;
        headYaw = Math.sin(t * 3.5) * 0.24;
        tailYaw = Math.sin(t * 5.0) * 0.14;
      }
    } else {
      // 'idle': leisurely stroll + curious bird head turns + periodic feather-ruffle wing shake
      const cycle = (t * 0.32) % 1.0;
      const step = Math.sin(t * 7.2);
      legLRot = step * 0.36;
      legRRot = -step * 0.36;
      legLY = Math.max(0, Math.cos(t * 7.2)) * 0.02;
      legRY = Math.max(0, -Math.cos(t * 7.2)) * 0.02;
      bodyBobY = Math.abs(step) * 0.012;
      bodyRoll = step * 0.045;
      tailPitch = Math.sin(t * 2.2) * 0.08;

      if (cycle > 0.68 && cycle < 0.88) {
        moveFactor = 0.2;
        const u = (cycle - 0.68) / 0.2;
        const shake = Math.sin(u * Math.PI * 8);
        wingFlap = Math.abs(shake) * 0.35 + 0.12;
        bodyRoll = shake * 0.12;
        tailYaw = shake * 0.22;
      } else if (cycle >= 0.88) {
        moveFactor = 0.2;
        const u = (cycle - 0.88) / 0.12;
        const preen = Math.sin(u * Math.PI);
        headYaw = preen * 0.85;
        headPitch = preen * 0.45;
        beakOpen = preen * 0.22;
      } else {
        headYaw = Math.round(Math.sin(t * 2.2) * 2.0) * 0.2;
        headPitch = Math.sin(t * 14.4) * 0.08;
        headRoll = Math.sin(t * 1.5) * 0.08;
        beakOpen = Math.max(0, Math.sin(t * 5.2) - 0.65) * 0.45;
      }
    }

    // Apply smooth elliptical patrol path, nesting rest, or targetSpot attraction (+Z forward)
    if (strutGroupRef.current) {
      const blend = Math.min(1, dt * 5.5);
      if (hasTarget) {
        strutGroupRef.current.position.set(posRef.current.x, 0, posRef.current.z);
        strutGroupRef.current.rotation.y = posRef.current.yaw;
      } else if (isNesting) {
        posRef.current.x += (0 - posRef.current.x) * blend;
        posRef.current.z += (0 - posRef.current.z) * blend;
        strutGroupRef.current.position.set(posRef.current.x, 0, posRef.current.z);
        let diff = 0 - posRef.current.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        posRef.current.yaw += diff * blend;
        strutGroupRef.current.rotation.y = posRef.current.yaw;
      } else if (roamRadius > 0) {
        const wT = t * walkSpeed;
        const rx = roamRadius;
        const rz = roamRadius * 0.72;
        const sx = Math.sin(wT) * rx;
        const sz = Math.sin(wT * 2.0) * rz * 0.52;
        const dx = Math.cos(wT) * rx * walkSpeed * moveFactor;
        const dz = Math.cos(wT * 2.0) * rz * 1.04 * walkSpeed * moveFactor;
        posRef.current.x += (sx - posRef.current.x) * blend;
        posRef.current.z += (sz - posRef.current.z) * blend;
        strutGroupRef.current.position.set(posRef.current.x, 0, posRef.current.z);
        if (Math.hypot(dx, dz) > 0.001) {
          const desiredYaw = Math.atan2(dx, dz);
          let diff = desiredYaw - posRef.current.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          posRef.current.yaw += diff * blend;
          strutGroupRef.current.rotation.y = posRef.current.yaw;
        }
      } else {
        posRef.current.x = 0;
        posRef.current.z = 0;
        posRef.current.yaw = 0;
        strutGroupRef.current.position.set(0, 0, 0);
        strutGroupRef.current.rotation.y = 0;
      }
    }

    hopGroupRef.current.position.y = hopY;
    bodyPivotRef.current.position.y = bodyBaseY + bodyBobY;
    bodyPivotRef.current.scale.set(bodyScaleX, bodyScaleY, bodyScaleZ);
    bodyPivotRef.current.rotation.set(bodyPitch, 0, bodyRoll);
    headPivotRef.current.rotation.set(headPitch, headYaw, headRoll);

    if (lowerBeakRef.current) {
      lowerBeakRef.current.rotation.x = Math.PI / 2 - 0.12 + beakOpen;
    }

    if (leftWingRef.current && rightWingRef.current) {
      leftWingRef.current.rotation.z = 0.08 + wingFlap;
      rightWingRef.current.rotation.z = -0.08 - wingFlap;
      leftWingRef.current.rotation.y = 0.08 + wingSpread;
      rightWingRef.current.rotation.y = -0.08 - wingSpread;
    }
    if (tailRef.current) {
      tailRef.current.rotation.x = -0.55 + tailPitch;
      tailRef.current.rotation.y = tailYaw;
    }
    if (leftLegRef.current && rightLegRef.current) {
      leftLegRef.current.visible = !isNesting;
      rightLegRef.current.visible = !isNesting;
      leftLegRef.current.rotation.x = legLRot;
      rightLegRef.current.rotation.x = legRRot;
      leftLegRef.current.position.y = 0.12 + legLY;
      rightLegRef.current.position.y = 0.12 + legRY;
    }

    const blinkCycle = (t * 0.31) % 1.0;
    const blinkScaleY = blinkCycle > 0.95 ? 0.15 : 1.0;
    if (eyeLeftRef.current && eyeRightRef.current) {
      eyeLeftRef.current.scale.y = blinkScaleY;
      eyeRightRef.current.scale.y = blinkScaleY;
    }
  });

  return (
    <group {...props}>
      <group ref={strutGroupRef}>
        {/* Warm cream/white egg peeking out underneath when nesting with hasEgg */}
        <mesh
          visible={behavior === 'nesting' && hasEgg}
          position={[0.022, 0.04, 0.036]}
          rotation={[0.28, 0.15, 0.22]}
          scale={[0.82, 1.12, 0.82]}
          castShadow
        >
          <sphereGeometry args={[0.042, 12, 10]} />
          <meshToonMaterial color="#FAF2DF" gradientMap={gradientMap} />
        </mesh>
        <group ref={hopGroupRef}>
          {[
            { xPos: -0.046, ref: leftLegRef },
            { xPos: 0.046, ref: rightLegRef },
          ].map(({ xPos, ref }, idx) => (
            <group key={idx} ref={ref} position={[xPos, 0.12, 0]}>
              <mesh position={[0, -0.054, 0]} castShadow receiveShadow>
                <cylinderGeometry args={[0.011, 0.013, 0.12, 8]} />
                <meshToonMaterial color="#E68A24" gradientMap={gradientMap} />
              </mesh>
              {[-0.38, 0, 0.38].map((toeYaw, tIdx) => (
                <group key={tIdx} position={[0, -0.114, 0]} rotation={[0, toeYaw, 0]}>
                  <mesh
                    position={[0, 0, 0.026]}
                    rotation={[Math.PI / 2, 0, 0]}
                    castShadow
                  >
                    <cylinderGeometry args={[0.005, 0.006, 0.056, 6]} />
                    <meshToonMaterial color="#E68A24" gradientMap={gradientMap} />
                  </mesh>
                </group>
              ))}
              <mesh position={[0, -0.114, -0.02]} rotation={[Math.PI / 2, 0, 0]} castShadow>
                <cylinderGeometry args={[0.005, 0.006, 0.036, 6]} />
                <meshToonMaterial color="#E68A24" gradientMap={gradientMap} />
              </mesh>
            </group>
          ))}

          <group ref={bodyPivotRef} position={[0, 0.125, 0]}>
            <mesh
              position={[0, 0.072, -0.012]}
              rotation={[-0.18, 0, 0]}
              scale={[0.92, 0.9, 1.28]}
              castShadow
              receiveShadow
            >
              <sphereGeometry args={[0.104, 16, 14]} />
              <meshToonMaterial color={palette.body} gradientMap={gradientMap} />
            </mesh>
            <mesh
              position={[0, 0.072, -0.012]}
              rotation={[-0.18, 0, 0]}
              scale={[0.96, 0.94, 1.32]}
              material={outlineMat}
            >
              <sphereGeometry args={[0.104, 16, 14]} />
            </mesh>

            <mesh position={[0, 0.072, 0.068]} scale={[0.86, 0.88, 0.86]} castShadow receiveShadow>
              <sphereGeometry args={[0.082, 14, 12]} />
              <meshToonMaterial color={palette.breast} gradientMap={gradientMap} />
            </mesh>

            {[
              { ref: leftWingRef, side: 1 },
              { ref: rightWingRef, side: -1 },
            ].map(({ ref, side }) => (
              <group
                key={side}
                ref={ref}
                position={[side * 0.088, 0.085, -0.005]}
                rotation={[0.08, side * 0.08, side * 0.08]}
              >
                <mesh
                  position={[side * 0.012, -0.01, -0.006]}
                  scale={[0.4, 0.68, 1.08]}
                  castShadow
                  receiveShadow
                >
                  <sphereGeometry args={[0.078, 12, 10]} />
                  <meshToonMaterial color={palette.wing} gradientMap={gradientMap} />
                </mesh>
                <mesh
                  position={[side * 0.012, -0.01, -0.006]}
                  scale={[0.45, 0.73, 1.13]}
                  material={outlineMat}
                >
                  <sphereGeometry args={[0.078, 12, 10]} />
                </mesh>
                <mesh
                  position={[side * 0.014, -0.022, -0.048]}
                  rotation={[-0.18, 0, 0]}
                  scale={[0.34, 0.52, 0.92]}
                  castShadow
                >
                  <sphereGeometry args={[0.056, 10, 8]} />
                  <meshToonMaterial color={palette.tail} gradientMap={gradientMap} />
                </mesh>
                <mesh
                  position={[side * 0.01, -0.026, -0.084]}
                  rotation={[-0.32, 0, 0]}
                  scale={[0.26, 0.36, 0.78]}
                  castShadow
                >
                  <sphereGeometry args={[0.044, 8, 8]} />
                  <meshToonMaterial color={palette.wingTip} gradientMap={gradientMap} />
                </mesh>
              </group>
            ))}

            <group ref={tailRef} position={[0, 0.11, -0.115]} rotation={[-0.55, 0, 0]}>
              {CHICKEN_TAIL_PLUMES.map((p, pi) => (
                <group key={pi}>
                  <mesh
                    position={[p.x, p.y, p.z]}
                    rotation={[p.rotX, 0, p.rotZ]}
                    scale={[0.34, 1.0, 0.62]}
                    castShadow
                  >
                    <coneGeometry args={[p.r, p.h, 8]} />
                    <meshToonMaterial
                      color={p.useTailCol ? palette.tail : palette.wing}
                      gradientMap={gradientMap}
                    />
                  </mesh>
                  <mesh
                    position={[p.x, p.y, p.z]}
                    rotation={[p.rotX, 0, p.rotZ]}
                    scale={[0.39, 1.04, 0.67]}
                    material={outlineMat}
                  >
                    <coneGeometry args={[p.r, p.h, 8]} />
                  </mesh>
                </group>
              ))}
            </group>

            <group ref={headPivotRef} position={[0, 0.13, 0.082]}>
              <mesh position={[0, 0.045, 0.012]} rotation={[0.18, 0, 0]} castShadow receiveShadow>
                <cylinderGeometry args={[0.042, 0.058, 0.1, 12]} />
                <meshToonMaterial color={palette.body} gradientMap={gradientMap} />
              </mesh>

              <mesh position={[0, 0.1, 0.026]} castShadow receiveShadow>
                <sphereGeometry args={[0.056, 14, 12]} />
                <meshToonMaterial color={palette.body} gradientMap={gradientMap} />
              </mesh>
              <mesh position={[0, 0.1, 0.026]} scale={1.06} material={outlineMat}>
                <sphereGeometry args={[0.056, 14, 12]} />
              </mesh>

              <group position={[0, 0.155, 0.025]}>
                <mesh position={[0, 0.01, 0.022]} scale={[0.58, 1.05, 0.85]} castShadow>
                  <sphereGeometry args={[0.016, 8, 8]} />
                  <meshToonMaterial color="#D93829" gradientMap={gradientMap} />
                </mesh>
                <mesh position={[0, 0.018, 0.005]} scale={[0.6, 1.25, 0.95]} castShadow>
                  <sphereGeometry args={[0.019, 8, 8]} />
                  <meshToonMaterial color="#D93829" gradientMap={gradientMap} />
                </mesh>
                <mesh position={[0, 0.016, -0.014]} scale={[0.58, 1.18, 0.9]} castShadow>
                  <sphereGeometry args={[0.018, 8, 8]} />
                  <meshToonMaterial color="#D93829" gradientMap={gradientMap} />
                </mesh>
                <mesh position={[0, 0.008, -0.03]} scale={[0.52, 0.95, 0.82]} castShadow>
                  <sphereGeometry args={[0.014, 8, 8]} />
                  <meshToonMaterial color="#D93829" gradientMap={gradientMap} />
                </mesh>
              </group>

              <mesh position={[0, 0.098, 0.092]} rotation={[Math.PI / 2 + 0.08, 0, 0]} castShadow>
                <coneGeometry args={[0.017, 0.046, 8]} />
                <meshToonMaterial color="#F2992E" gradientMap={gradientMap} />
              </mesh>
              <mesh
                ref={lowerBeakRef}
                position={[0, 0.086, 0.086]}
                rotation={[Math.PI / 2 - 0.12, 0, 0]}
                castShadow
              >
                <coneGeometry args={[0.013, 0.036, 8]} />
                <meshToonMaterial color="#E0821D" gradientMap={gradientMap} />
              </mesh>

              {[-0.008, 0.008].map((wx, wi) => (
                <mesh key={wi} position={[wx, 0.066, 0.072]} scale={[0.7, 1.25, 0.75]} castShadow>
                  <sphereGeometry args={[0.013, 8, 8]} />
                  <meshToonMaterial color="#D93829" gradientMap={gradientMap} />
                </mesh>
              ))}

              {[
                { side: -1, ref: eyeLeftRef },
                { side: 1, ref: eyeRightRef },
              ].map(({ side, ref }) => (
                <group key={side} ref={ref} position={[side * 0.045, 0.108, 0.048]}>
                  <mesh>
                    <sphereGeometry args={[0.0098, 8, 8]} />
                    <meshStandardMaterial color="#1C1816" roughness={0.2} />
                  </mesh>
                  <mesh position={[side * 0.003, 0.003, 0.0072]}>
                    <sphereGeometry args={[0.0032, 6, 6]} />
                    <meshBasicMaterial color="#FFFFFF" />
                  </mesh>
                </group>
              ))}
            </group>
          </group>
        </group>
      </group>
    </group>
  );
}

const BIRD_PALETTES = {
  seagull: {
    body: '#F8F6F0',
    belly: '#FFFFFF',
    innerWing: '#ECEBE6',
    wingTip: '#53626F',
    tail: '#E6E4DD',
    tailTip: '#485662',
    head: '#FAF8F2',
    beak: '#F29D2E',
  },
  bluebird: {
    body: '#4589C8',
    belly: '#F4DFC4',
    innerWing: '#3A79B5',
    wingTip: '#244C75',
    tail: '#2E6298',
    tailTip: '#1F4266',
    head: '#4B90D1',
    beak: '#E69F38',
  },
  goldfinch: {
    body: '#F0BD3A',
    belly: '#FFF2C8',
    innerWing: '#3A342C',
    wingTip: '#24201B',
    tail: '#2E2923',
    tailTip: '#1E1A16',
    head: '#E6AF2E',
    beak: '#DF8B3C',
  },
  robin: {
    body: '#7E5D47',
    belly: '#E46E3C',
    innerWing: '#6C4E3B',
    wingTip: '#453226',
    tail: '#5A4131',
    tailTip: '#3D2B20',
    head: '#73533F',
    beak: '#E8A53A',
  },
};

const clampBird = (v, min, max) => (v < min ? min : v > max ? max : v);

/**
 * Stylized Zelda-inspired flying bird with two-segment articulated wings,
 * alternating active wingbeats + soaring glides, and smooth banked turns.
 * Variants: 'seagull' | 'bluebird' | 'goldfinch' | 'robin'.
 */
export function FlyingBird({
  variant = 'seagull',
  radiusX = 0,
  radiusZ = 0,
  verticalAmp = 0.28,
  speed = 0.65,
  figureEight = false,
  phaseOffset = 0,
  flapSpeed = 9.5,
  scale = 1,
  ...props
}) {
  const flightGroupRef = useRef();
  const bodyRef = useRef();
  const leftInnerWingRef = useRef();
  const leftOuterWingRef = useRef();
  const rightInnerWingRef = useRef();
  const rightOuterWingRef = useRef();
  const tailRef = useRef();
  const headRef = useRef();

  const palette = BIRD_PALETTES[variant] || BIRD_PALETTES.seagull;
  const isGull = variant === 'seagull';

  const { gradientMap, outlineMat } = useMemo(
    () => ({
      gradientMap: getToonGradient(4),
      outlineMat: getOutlineMaterial('#261F1C'),
    }),
    []
  );

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime() + phaseOffset;

    // 1. Flight path & tangent orientation (when radiusX/Z > 0)
    let isGlidingTurn = false;
    if (flightGroupRef.current) {
      if (radiusX > 0.01 || radiusZ > 0.01) {
        const ang = t * speed;
        let x;
        let z;
        let dx;
        let dz;
        let ddx;
        let ddz;

        if (figureEight) {
          x = Math.sin(ang) * radiusX;
          z = Math.sin(ang * 2) * (radiusZ * 0.55);
          dx = radiusX * speed * Math.cos(ang);
          dz = radiusZ * 0.55 * 2 * speed * Math.cos(ang * 2);
          ddx = -radiusX * speed * speed * Math.sin(ang);
          ddz = -radiusZ * 0.55 * 4 * speed * speed * Math.sin(ang * 2);
        } else {
          x = Math.cos(ang) * radiusX;
          z = Math.sin(ang) * radiusZ;
          dx = -radiusX * speed * Math.sin(ang);
          dz = radiusZ * speed * Math.cos(ang);
          ddx = -radiusX * speed * speed * Math.cos(ang);
          ddz = -radiusZ * speed * speed * Math.sin(ang);
        }

        const y = Math.sin(ang * 1.5 + 0.6) * verticalAmp;
        const dy = verticalAmp * 1.5 * speed * Math.cos(ang * 1.5 + 0.6);

        const horizSpeedSq = dx * dx + dz * dz + 1e-5;
        const horizSpeed = Math.sqrt(horizSpeedSq);
        const curvature = (dx * ddz - dz * ddx) / (horizSpeedSq * horizSpeed);
        const bank = clampBird(-curvature * (isGull ? 1.85 : 1.15), -0.52, 0.52);
        const pitch = clampBird(-Math.atan2(dy, horizSpeed), -0.35, 0.35);

        isGlidingTurn = dy < -0.08 || Math.abs(bank) > 0.24;

        flightGroupRef.current.position.set(x, y, z);
        flightGroupRef.current.rotation.set(0, Math.atan2(dx, dz), 0);
        flightGroupRef.current.rotateX(pitch);
        flightGroupRef.current.rotateZ(bank);
      } else {
        // Stationary hover/soar loop (for close-up showcase inspection)
        flightGroupRef.current.position.set(0, Math.sin(t * 2.1) * 0.08, 0);
        flightGroupRef.current.rotation.set(
          Math.sin(t * 1.4) * 0.06,
          Math.sin(t * 0.7) * 0.22,
          Math.sin(t * 1.1) * 0.1
        );
      }
    }

    // 2. Wingbeat vs soaring glide blend (~4.2s flapping, ~2.2s glide)
    const glideCycle = ((t * 0.16 + phaseOffset * 0.3) % 1 + 1) % 1;
    let glideFactor = 0;
    if (glideCycle > 0.62) {
      const u = (glideCycle - 0.62) / 0.38;
      glideFactor = Math.sin(u * Math.PI);
    }
    if (isGlidingTurn) {
      glideFactor = Math.max(glideFactor, 0.65);
    }
    const flapEnv = 1.0 - glideFactor * 0.88;

    const flapPhase = t * flapSpeed;
    const flapWave = Math.sin(flapPhase);
    const outerLagWave = Math.sin(flapPhase - 0.65);

    // 3. Body vertical heave synced with downstroke
    if (bodyRef.current) {
      bodyRef.current.position.y = -flapWave * 0.022 * flapEnv + glideFactor * 0.018;
      bodyRef.current.rotation.x = flapWave * 0.055 * flapEnv - 0.04;
    }

    // 4. Two-segment articulated wing animation (gull arch during glides)
    const glideDihedral = isGull ? 0.12 : 0.08;
    const innerAngle = glideDihedral * glideFactor + flapWave * 0.62 * flapEnv;
    const outerAngle = (isGull ? -0.18 : -0.06) * glideFactor + outerLagWave * 0.54 * flapEnv;
    const wingSweep = flapWave * 0.12 * flapEnv - glideFactor * 0.08;

    if (leftInnerWingRef.current) {
      leftInnerWingRef.current.rotation.z = -innerAngle;
      leftInnerWingRef.current.rotation.y = wingSweep;
    }
    if (leftOuterWingRef.current) {
      leftOuterWingRef.current.rotation.z = -outerAngle;
    }
    if (rightInnerWingRef.current) {
      rightInnerWingRef.current.rotation.z = innerAngle;
      rightInnerWingRef.current.rotation.y = -wingSweep;
    }
    if (rightOuterWingRef.current) {
      rightOuterWingRef.current.rotation.z = outerAngle;
    }

    // 5. Tail pitch & subtle head lookout turns
    if (tailRef.current) {
      tailRef.current.rotation.x = 0.08 - flapWave * 0.08 * flapEnv + glideFactor * 0.12;
    }
    if (headRef.current) {
      headRef.current.rotation.y = Math.sin(t * 1.45) * 0.14;
      headRef.current.rotation.x = Math.cos(t * 2.1) * 0.06;
    }
  });

  const bodyLen = isGull ? 1.55 : 1.32;
  const wingSpanScale = isGull ? 1.32 : 0.92;

  return (
    <group {...props}>
      <group ref={flightGroupRef} scale={scale}>
        <group ref={bodyRef}>
          {/* Torso */}
          <mesh scale={[0.78, 0.72, bodyLen]} castShadow>
            <sphereGeometry args={[0.062, 12, 10]} />
            <meshToonMaterial color={palette.body} gradientMap={gradientMap} />
          </mesh>
          <mesh scale={[0.83, 0.77, bodyLen * 1.04]} material={outlineMat}>
            <sphereGeometry args={[0.062, 12, 10]} />
          </mesh>

          {/* Soft Belly / Chest Patch */}
          <mesh position={[0, -0.012, 0.016]} scale={[0.68, 0.58, bodyLen * 0.85]}>
            <sphereGeometry args={[0.058, 10, 8]} />
            <meshToonMaterial color={palette.belly} gradientMap={gradientMap} />
          </mesh>

          {/* Head + Beak + Eyes */}
          <group ref={headRef} position={[0, 0.022, isGull ? 0.095 : 0.075]}>
            <mesh scale={[0.92, 0.92, 1.05]} castShadow>
              <sphereGeometry args={[0.042, 10, 10]} />
              <meshToonMaterial color={palette.head} gradientMap={gradientMap} />
            </mesh>
            <mesh scale={[0.98, 0.98, 1.11]} material={outlineMat}>
              <sphereGeometry args={[0.042, 10, 10]} />
            </mesh>

            {/* Tapered Beak (+Z forward) */}
            <mesh
              position={[0, -0.004, isGull ? 0.056 : 0.046]}
              rotation={[Math.PI / 2 + 0.08, 0, 0]}
              castShadow
            >
              <coneGeometry args={[isGull ? 0.012 : 0.01, isGull ? 0.048 : 0.032, 7]} />
              <meshToonMaterial color={palette.beak} gradientMap={gradientMap} />
            </mesh>

            {/* Crisp Eyes */}
            {[-1, 1].map((side) => (
              <group key={side} position={[side * 0.03, 0.008, 0.022]}>
                <mesh>
                  <sphereGeometry args={[0.0075, 6, 6]} />
                  <meshStandardMaterial color="#1B1614" roughness={0.2} />
                </mesh>
                <mesh position={[side * 0.0022, 0.002, 0.0052]}>
                  <sphereGeometry args={[0.0025, 5, 5]} />
                  <meshBasicMaterial color="#FFFFFF" />
                </mesh>
              </group>
            ))}
          </group>

          {/* Fanned Tail */}
          <group ref={tailRef} position={[0, 0.008, isGull ? -0.092 : -0.078]}>
            <mesh position={[0, 0, -0.038]} scale={[0.95, 0.16, 1.1]} castShadow>
              <coneGeometry args={[0.052, 0.11, 5]} />
              <meshToonMaterial color={palette.tail} gradientMap={gradientMap} />
            </mesh>
            <mesh position={[0, 0.001, -0.068]} scale={[0.98, 0.16, 0.5]}>
              <boxGeometry args={[0.082, 0.04, 0.045]} />
              <meshToonMaterial color={palette.tailTip} gradientMap={gradientMap} />
            </mesh>
          </group>

          {/* Tucked Feet */}
          {[-0.014, 0.014].map((fx, fi) => (
            <mesh
              key={fi}
              position={[fx, -0.036, -0.045]}
              rotation={[Math.PI / 2 + 0.2, 0, 0]}
            >
              <cylinderGeometry args={[0.004, 0.005, 0.032, 5]} />
              <meshToonMaterial color="#E68F33" gradientMap={gradientMap} />
            </mesh>
          ))}

          {/* Left Articulated Wing (extends along +X) */}
          <group
            ref={leftInnerWingRef}
            position={[0.034, 0.016, 0.016]}
            scale={[wingSpanScale, 1, 1]}
          >
            <mesh position={[0.068, 0, -0.008]} scale={[1.0, 0.18, 0.62]} castShadow>
              <boxGeometry args={[0.145, 0.055, 0.125]} />
              <meshToonMaterial color={palette.innerWing} gradientMap={gradientMap} />
            </mesh>
            <mesh position={[0.068, 0, -0.008]} scale={[1.04, 0.22, 0.67]} material={outlineMat}>
              <boxGeometry args={[0.145, 0.055, 0.125]} />
            </mesh>
            <group ref={leftOuterWingRef} position={[0.135, 0, -0.01]}>
              <mesh
                position={[0.068, 0, -0.018]}
                rotation={[0, 0.24, -Math.PI / 2]}
                scale={[0.22, 1.0, 0.56]}
                castShadow
              >
                <coneGeometry args={[0.055, 0.155, 5]} />
                <meshToonMaterial color={palette.wingTip} gradientMap={gradientMap} />
              </mesh>
            </group>
          </group>

          {/* Right Articulated Wing (extends along -X) */}
          <group
            ref={rightInnerWingRef}
            position={[-0.034, 0.016, 0.016]}
            scale={[wingSpanScale, 1, 1]}
          >
            <mesh position={[-0.068, 0, -0.008]} scale={[1.0, 0.18, 0.62]} castShadow>
              <boxGeometry args={[0.145, 0.055, 0.125]} />
              <meshToonMaterial color={palette.innerWing} gradientMap={gradientMap} />
            </mesh>
            <mesh position={[-0.068, 0, -0.008]} scale={[1.04, 0.22, 0.67]} material={outlineMat}>
              <boxGeometry args={[0.145, 0.055, 0.125]} />
            </mesh>
            <group ref={rightOuterWingRef} position={[-0.135, 0, -0.01]}>
              <mesh
                position={[-0.068, 0, -0.018]}
                rotation={[0, -0.24, Math.PI / 2]}
                scale={[0.22, 1.0, 0.56]}
                castShadow
              >
                <coneGeometry args={[0.055, 0.155, 5]} />
                <meshToonMaterial color={palette.wingTip} gradientMap={gradientMap} />
              </mesh>
            </group>
          </group>
        </group>
      </group>
    </group>
  );
}

const SONGBIRD_VARIANTS = ['bluebird', 'goldfinch', 'robin'];

/**
 * Flock of stylized birds soaring together across a shared figure-8 or elliptical route.
 * Pass variant="seagull" for coastal gulls, or variant="songbird" for mixed meadow birds.
 */
export function BirdFlock({
  count = 4,
  variant = 'seagull',
  radiusX = 7.5,
  radiusZ = 5.5,
  verticalAmp = 0.65,
  speed = 0.38,
  figureEight = true,
  spread = 0.85,
  phaseOffset = 0,
  birdScale = 1.0,
  ...props
}) {
  const members = useMemo(() => {
    const arr = [];
    for (let i = 0; i < count; i++) {
      const side = i === 0 ? 0 : i % 2 === 1 ? 1 : -1;
      const rank = Math.ceil(i / 2);
      const birdVariant =
        variant === 'songbird'
          ? SONGBIRD_VARIANTS[i % SONGBIRD_VARIANTS.length]
          : variant;
      arr.push({
        key: i,
        variant: birdVariant,
        localPos: [side * rank * spread * 0.65, ((i % 3) - 1) * 0.28, -rank * spread * 0.55],
        rX: radiusX + ((i % 3) - 1) * 0.55,
        rZ: radiusZ + (((i + 1) % 3) - 1) * 0.45,
        vAmp: verticalAmp + (i % 2) * 0.14,
        phase: phaseOffset - i * 0.28,
        flapSpeed: (birdVariant === 'seagull' ? 7.8 : 11.4) + (i % 3) * 0.75,
        scale: birdScale * (0.92 + (i % 3) * 0.08),
      });
    }
    return arr;
  }, [count, variant, radiusX, radiusZ, verticalAmp, spread, phaseOffset, birdScale]);

  return (
    <group {...props}>
      {members.map((m) => (
        <FlyingBird
          key={m.key}
          position={m.localPos}
          variant={m.variant}
          radiusX={m.rX}
          radiusZ={m.rZ}
          verticalAmp={m.vAmp}
          speed={speed}
          figureEight={figureEight}
          phaseOffset={m.phase}
          flapSpeed={m.flapSpeed}
          scale={m.scale}
        />
      ))}
    </group>
  );
}

export function MeadowBunny({
  position = [0, 0, 0],
  color = '#F5EDE0',
  phaseOffset = 0,
  hopRadius = 1.4,
}) {
  const rootRef = useRef(null);
  const bodyRef = useRef(null);
  const headRef = useRef(null);
  const earLeftRef = useRef(null);
  const earRightRef = useRef(null);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime() + phaseOffset;
    if (!rootRef.current || !bodyRef.current) return;

    // Gentle figure-8 grazing & rhythmic hop-and-pause cycle
    const ang = t * 0.42;
    const x = position[0] + Math.sin(ang) * hopRadius;
    const z = position[2] + Math.sin(ang * 0.7 + 0.8) * hopRadius * 0.75;
    const hopCycle = (t * 1.35) % 2.4;
    const isHopping = hopCycle < 0.72;
    const hopNorm = isHopping ? hopCycle / 0.72 : 0;
    const hopArc = isHopping ? Math.sin(hopNorm * Math.PI) : 0;
    const hopY = hopArc * 0.28;

    rootRef.current.position.set(x, position[1] + hopY, z);
    const vx = Math.cos(ang) * hopRadius * 0.42;
    const vz = Math.cos(ang * 0.7 + 0.8) * hopRadius * 0.75 * 0.294;
    rootRef.current.rotation.y = Math.atan2(vx, vz);

    // Squash on takeoff/landing, stretch mid-air
    const stretchY = isHopping ? 1 + hopArc * 0.14 : 1 - Math.abs(Math.sin(t * 3.2)) * 0.03;
    const squashXZ = isHopping ? 1 - hopArc * 0.08 : 1 + Math.abs(Math.sin(t * 3.2)) * 0.02;
    bodyRef.current.scale.set(0.96 * squashXZ, 0.96 * stretchY, 0.96 * squashXZ);
    bodyRef.current.rotation.x = isHopping ? Math.cos(hopNorm * Math.PI) * -0.24 : 0.05;

    // Curious head sniff during pause, steady forward tilt during hop
    if (headRef.current) {
      headRef.current.rotation.x = isHopping ? 0.12 : 0.06 + Math.sin(t * 7.5) * 0.05;
      headRef.current.rotation.y = isHopping ? 0 : Math.sin(t * 1.9) * 0.12;
    }

    // Long ear flop during hop + gentle twitch while resting
    const earFlop = isHopping ? -0.35 - hopArc * 0.38 : -0.30 + Math.sin(t * 4.2) * 0.06;
    if (earLeftRef.current) {
      earLeftRef.current.rotation.x = earFlop;
      earLeftRef.current.rotation.z = 0.22 + (isHopping ? 0.08 : Math.sin(t * 6.1) * 0.04);
    }
    if (earRightRef.current) {
      earRightRef.current.rotation.x = earFlop;
      earRightRef.current.rotation.z = -0.22 - (isHopping ? 0.08 : Math.cos(t * 5.7) * 0.04);
    }
  });

  return (
    <group ref={rootRef} position={position}>
      <group ref={bodyRef} scale={0.96}>
        {/* Rounded hindquarters / pear-shaped torso */}
        <mesh position={[0, 0.125, -0.045]} scale={[0.98, 0.90, 1.24]} castShadow>
          <sphereGeometry args={[0.145, 14, 10]} />
          <meshStandardMaterial color={color} roughness={0.86} />
        </mesh>
        {/* Narrower shoulders */}
        <mesh position={[0, 0.155, 0.065]} scale={[0.84, 0.88, 0.95]} castShadow>
          <sphereGeometry args={[0.115, 12, 10]} />
          <meshStandardMaterial color={color} roughness={0.86} />
        </mesh>
        {/* Soft white chest bib & belly */}
        <mesh position={[0, 0.115, 0.085]} scale={[0.82, 0.90, 0.90]} castShadow>
          <sphereGeometry args={[0.098, 10, 8]} />
          <meshStandardMaterial color="#FFFFFF" roughness={0.88} />
        </mesh>

        {/* Muscular folded hind thighs & long flat hind feet + tucked front paws */}
        {[-1, 1].map((side) => (
          <group key={`limbs-${side}`}>
            {/* Hind thigh */}
            <mesh position={[side * 0.088, 0.088, -0.062]} scale={[0.72, 0.88, 1.15]} castShadow>
              <sphereGeometry args={[0.072, 10, 8]} />
              <meshStandardMaterial color={color} roughness={0.86} />
            </mesh>
            {/* Long flat hind foot */}
            <mesh position={[side * 0.084, 0.022, -0.01]} scale={[0.56, 0.34, 1.65]} castShadow>
              <sphereGeometry args={[0.056, 10, 8]} />
              <meshStandardMaterial color="#FFFDF9" roughness={0.86} />
            </mesh>
            {/* Tucked front foreleg & paw */}
            <mesh position={[side * 0.052, 0.068, 0.115]} rotation={[0.25, 0, 0]} castShadow>
              <cylinderGeometry args={[0.024, 0.021, 0.09, 8]} />
              <meshStandardMaterial color={color} roughness={0.86} />
            </mesh>
            <mesh position={[side * 0.052, 0.024, 0.135]} scale={[0.78, 0.56, 1.2]} castShadow>
              <sphereGeometry args={[0.030, 8, 6]} />
              <meshStandardMaterial color="#FFFFFF" roughness={0.86} />
            </mesh>
          </group>
        ))}

        {/* Expressive head group (with cheeks, muzzle, sparkling eyes & long tapered ears) */}
        <group ref={headRef} position={[0, 0.245, 0.125]}>
          {/* Cranium */}
          <mesh scale={[0.96, 0.90, 1.04]} castShadow>
            <sphereGeometry args={[0.102, 14, 10]} />
            <meshStandardMaterial color={color} roughness={0.85} />
          </mesh>
          {/* Chubby cheeks */}
          {[-0.048, 0.048].map((cx, i) => (
            <mesh key={`cheek-${i}`} position={[cx, -0.018, 0.058]} scale={[1.05, 0.88, 0.95]} castShadow>
              <sphereGeometry args={[0.048, 10, 8]} />
              <meshStandardMaterial color={color} roughness={0.86} />
            </mesh>
          ))}
          {/* Soft white muzzle */}
          <mesh position={[0, -0.024, 0.086]} scale={[1.1, 0.82, 0.85]}>
            <sphereGeometry args={[0.040, 10, 8]} />
            <meshStandardMaterial color="#FFFFFF" roughness={0.86} />
          </mesh>
          {/* Cute pink button nose */}
          <mesh position={[0, -0.008, 0.118]} scale={[1.15, 0.82, 0.75]}>
            <sphereGeometry args={[0.017, 8, 6]} />
            <meshStandardMaterial color="#F2829B" roughness={0.5} />
          </mesh>
          {/* Dark eyes with white catchlight */}
          {[-1, 1].map((side) => (
            <group key={`eye-${side}`} position={[side * 0.058, 0.018, 0.064]}>
              <mesh>
                <sphereGeometry args={[0.019, 8, 8]} />
                <meshStandardMaterial color="#18202C" roughness={0.22} />
              </mesh>
              <mesh position={[side * 0.005, 0.007, 0.014]}>
                <sphereGeometry args={[0.0065, 6, 6]} />
                <meshBasicMaterial color="#FFFFFF" />
              </mesh>
            </group>
          ))}

          {/* Long, tapered, swept-back rabbit ears */}
          {[-1, 1].map((side) => (
            <group
              key={`ear-${side}`}
              ref={side < 0 ? earLeftRef : earRightRef}
              position={[side * 0.042, 0.072, -0.015]}
              rotation={[-0.32, 0, side * -0.22]}
            >
              {/* Outer tapered ear blade */}
              <mesh position={[0, 0.095, 0]} scale={[0.92, 1.0, 0.45]} castShadow>
                <cylinderGeometry args={[0.019, 0.031, 0.19, 8]} />
                <meshStandardMaterial color={color} roughness={0.86} />
              </mesh>
              <mesh position={[0, 0.19, 0]} scale={[0.92, 1.15, 0.45]} castShadow>
                <sphereGeometry args={[0.019, 8, 6]} />
                <meshStandardMaterial color={color} roughness={0.86} />
              </mesh>
              {/* Soft pink inner ear channel */}
              <mesh position={[0, 0.095, 0.009]} scale={[0.58, 1.0, 0.25]}>
                <cylinderGeometry args={[0.013, 0.022, 0.155, 8]} />
                <meshStandardMaterial color="#F6AEC0" roughness={0.8} />
              </mesh>
            </group>
          ))}
        </group>

        {/* Fluffy multi-puff cotton tail */}
        <group position={[0, 0.135, -0.195]}>
          <mesh castShadow>
            <sphereGeometry args={[0.052, 10, 8]} />
            <meshStandardMaterial color="#FFFFFF" roughness={0.9} />
          </mesh>
          <mesh position={[0, 0.018, -0.024]}>
            <sphereGeometry args={[0.036, 8, 6]} />
            <meshStandardMaterial color="#FFFFFF" roughness={0.9} />
          </mesh>
        </group>
      </group>
    </group>
  );
}
