import React, { useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { useWorld } from '../context/WorldContext.jsx';
import { ExplorerHero } from '../models/characters/ExplorerHero.jsx';
import {
  getTerrainHeight,
  resolveWorldCollision,
  isOutsideIsland,
  isOnBridge,
  isOnPier,
} from './worldColliders.js';
import { playStep, playJump, playLand, playGlideOpen } from '../utils/soundEffects.js';

const RESPAWN_POS = { x: 1.95, y: 0, z: 1.85, rotY: -0.55 };
const CAMPFIRE_SIT_POS = {
  x: 1.35,
  y: 0.22,
  z: 1.74,
  rotY: Math.atan2(0 - 1.35, 0.5 - 1.74),
};
const TOWER_TELESCOPE_POS = {
  x: 13.155,
  y: 7.316,
  z: -13.297,
  rotY: -0.35,
};
const TOWER_EXIT_POS = { x: 11.9, y: 2.6, z: -11.6, rotY: -0.35 };

// Camera-aligned isometric axes for camera offset [+11.5, +11.5, +11.5]
// Screen Up (W) -> NW (-1, 0, -1), Screen Right (D) -> NE (+1, 0, -1)
const INV_SQRT2 = Math.SQRT1_2;

function lerpAngle(a, b, t) {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

export function PlayerController({ pettingActive = false }) {
  const {
    playerPosRef,
    walkTargetRef,
    touchInputRef,
    playerMode,
    setPlayerMode,
    activePanel,
    closePanel,
    timeOfDay,
  } = useWorld();

  const heroGroupRef = useRef(null);
  const shadowBlobRef = useRef(null);
  const shadowMatRef = useRef(null);
  const wasGroundedRef = useRef(true);
  const dustMeshRefs = useRef([]);
  const dustCursorRef = useRef(0);
  const dustPoolRef = useRef(
    Array.from({ length: 8 }, () => ({
      active: false,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      maxLife: 0.45,
      scale: 0.16,
    }))
  );
  const stepTimerRef = useRef(0);
  const prevPanelTypeRef = useRef(null);
  const keysRef = useRef({
    forward: false,
    backward: false,
    left: false,
    right: false,
    shift: false,
    space: false,
  });
  const spaceJustPressedRef = useRef(false);
  const airTimeRef = useRef(0);
  const wasGlidingRef = useRef(false);
  const lastAnimPoseRef = useRef('idle');

  const [animPose, setAnimPose] = useState('idle');

  // Keyboard listeners
  useEffect(() => {
    const onKeyDown = (e) => {
      const code = e.code;

      if (code === 'Escape') {
        if (activePanel) {
          closePanel?.();
        }
        if (
          playerMode === 'sitting' ||
          playerMode === 'diving' ||
          playerMode === 'fishing'
        ) {
          setPlayerMode('exploring');
        }
        return;
      }

      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) {
        return;
      }

      const k = keysRef.current;
      if (code === 'KeyW' || code === 'ArrowUp') {
        k.forward = true;
        walkTargetRef.current = null;
      } else if (code === 'KeyS' || code === 'ArrowDown') {
        k.backward = true;
        walkTargetRef.current = null;
      } else if (code === 'KeyA' || code === 'ArrowLeft') {
        k.left = true;
        walkTargetRef.current = null;
      } else if (code === 'KeyD' || code === 'ArrowRight') {
        k.right = true;
        walkTargetRef.current = null;
      } else if (code === 'ShiftLeft' || code === 'ShiftRight') {
        k.shift = true;
      } else if (code === 'Space') {
        if (!activePanel && playerMode !== 'diving' && playerMode !== 'sitting') {
          e.preventDefault();
        }
        if (!k.space) {
          spaceJustPressedRef.current = true;
        }
        k.space = true;
      }
    };

    const onKeyUp = (e) => {
      const code = e.code;
      const k = keysRef.current;
      if (code === 'KeyW' || code === 'ArrowUp') k.forward = false;
      else if (code === 'KeyS' || code === 'ArrowDown') k.backward = false;
      else if (code === 'KeyA' || code === 'ArrowLeft') k.left = false;
      else if (code === 'KeyD' || code === 'ArrowRight') k.right = false;
      else if (code === 'ShiftLeft' || code === 'ShiftRight') k.shift = false;
      else if (code === 'Space') k.space = false;
    };

    const onBlur = () => {
      const k = keysRef.current;
      k.forward = false;
      k.backward = false;
      k.left = false;
      k.right = false;
      k.shift = false;
      k.space = false;
      spaceJustPressedRef.current = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [activePanel, closePanel, playerMode, setPlayerMode, walkTargetRef]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const pos = playerPosRef.current;
    const hero = heroGroupRef.current;

    if (playerMode === 'diving') {
      if (hero) hero.visible = false;
      if (shadowBlobRef.current) shadowBlobRef.current.visible = false;
      spaceJustPressedRef.current = false;
      return;
    }

    if (hero) hero.visible = true;

    // Restore hero back to Lookout Tower entrance when Experience panel closes
    const curPanelType = activePanel?.type || null;
    if (prevPanelTypeRef.current === 'experience' && curPanelType !== 'experience') {
      pos.x = TOWER_EXIT_POS.x;
      pos.y = TOWER_EXIT_POS.y;
      pos.z = TOWER_EXIT_POS.z;
      pos.rotY = TOWER_EXIT_POS.rotY;
      pos.vx = 0;
      pos.vz = 0;
      pos.vy = 0;
      pos.grounded = true;
      if (hero) {
        hero.position.set(pos.x, pos.y, pos.z);
        hero.rotation.y = pos.rotY;
      }
    }
    prevPanelTypeRef.current = curPanelType;

    if (playerMode === 'sitting' || curPanelType === 'about') {
      pos.x = CAMPFIRE_SIT_POS.x;
      pos.y = CAMPFIRE_SIT_POS.y;
      pos.z = CAMPFIRE_SIT_POS.z;
      pos.rotY = CAMPFIRE_SIT_POS.rotY;
      pos.vx = 0;
      pos.vz = 0;
      pos.vy = 0;
      pos.grounded = true;
      if (hero) {
        hero.position.set(pos.x, pos.y, pos.z);
        hero.rotation.y = pos.rotY;
      }
      if (lastAnimPoseRef.current !== 'sitting') {
        lastAnimPoseRef.current = 'sitting';
        setAnimPose('sitting');
      }
      spaceJustPressedRef.current = false;
      return;
    }

    if (curPanelType === 'experience') {
      pos.x = TOWER_TELESCOPE_POS.x;
      pos.y = TOWER_TELESCOPE_POS.y;
      pos.z = TOWER_TELESCOPE_POS.z;
      pos.rotY = TOWER_TELESCOPE_POS.rotY;
      pos.vx = 0;
      pos.vz = 0;
      pos.vy = 0;
      pos.grounded = true;
      if (hero) {
        hero.position.set(pos.x, pos.y, pos.z);
        hero.rotation.y = pos.rotY;
      }
      if (lastAnimPoseRef.current !== 'idle') {
        lastAnimPoseRef.current = 'idle';
        setAnimPose('idle');
      }
      spaceJustPressedRef.current = false;
      return;
    }

    const controlsLocked = Boolean(activePanel) || playerMode === 'fishing';
    const k = keysRef.current;
    const ti = touchInputRef?.current;

    // 1. Compute desired horizontal direction in isometric camera space
    let dirX = 0;
    let dirZ = 0;
    let usingWalkTarget = false;

    if (!controlsLocked) {
      const keyFwd = (k.forward ? 1 : 0) - (k.backward ? 1 : 0);
      const keyStrafe = (k.right ? 1 : 0) - (k.left ? 1 : 0);
      const touchFwd = ti ? ti.moveY : 0;
      const touchStrafe = ti ? ti.moveX : 0;
      const fwd = keyFwd !== 0 ? keyFwd : touchFwd;
      const strafe = keyStrafe !== 0 ? keyStrafe : touchStrafe;

      if (Math.abs(fwd) > 0.01 || Math.abs(strafe) > 0.01) {
        dirX = (-fwd + strafe) * INV_SQRT2;
        dirZ = (-fwd - strafe) * INV_SQRT2;
        const len = Math.hypot(dirX, dirZ) || 1;
        if (len > 1 || (keyFwd !== 0 || keyStrafe !== 0)) {
          dirX /= len;
          dirZ /= len;
        }
      } else if (walkTargetRef.current) {
        const tx = walkTargetRef.current.x - pos.x;
        const tz = walkTargetRef.current.z - pos.z;
        const dist = Math.hypot(tx, tz);
        if (dist < 0.24) {
          walkTargetRef.current = null;
        } else {
          dirX = tx / dist;
          dirZ = tz / dist;
          usingWalkTarget = true;
        }
      }

      // Jump trigger (keyboard Space or mobile Jump button)
      const jumpTrigger = spaceJustPressedRef.current || Boolean(ti?.jumpPressed);
      if (jumpTrigger && pos.grounded) {
        pos.vy = 7.4;
        pos.grounded = false;
        airTimeRef.current = 0;
        playJump();
      }
    }
    spaceJustPressedRef.current = false;
    if (ti) ti.jumpPressed = false;

    // 2. HangGlider state while airborne & holding Space or mobile Jump/Glide
    if (!pos.grounded) {
      airTimeRef.current += dt;
    } else {
      airTimeRef.current = 0;
    }

    const holdingGlide = k.space || Boolean(ti?.jumpHeld);
    const isGliding =
      !controlsLocked &&
      !pos.grounded &&
      holdingGlide &&
      (airTimeRef.current > 0.14 || pos.vy < 1.0);

    if (isGliding !== wasGlidingRef.current) {
      wasGlidingRef.current = isGliding;
      if (isGliding) playGlideOpen();
      setPlayerMode(isGliding ? 'gliding' : 'exploring');
    }

    // 3. Horizontal velocity & acceleration (~1.25x walk/run + brisker HangGlider glide)
    const isSprinting = (k.shift || Boolean(ti?.sprint)) && !usingWalkTarget;
    const moveSpeed = isGliding
      ? 9.4
      : isSprinting
        ? 8.0
        : 5.4;

    const accel = pos.grounded ? 16.0 : isGliding ? 5.8 : 8.5;
    const blend = 1 - Math.exp(-accel * dt);
    const targetVx = dirX * moveSpeed;
    const targetVz = dirZ * moveSpeed;

    pos.vx += (targetVx - pos.vx) * blend;
    pos.vz += (targetVz - pos.vz) * blend;

    // Gentle forward glide momentum even if no directional key is held
    if (isGliding && dirX === 0 && dirZ === 0) {
      const fSpeed = 4.8;
      pos.vx += (Math.sin(pos.rotY) * fSpeed - pos.vx) * (1 - Math.exp(-3.0 * dt));
      pos.vz += (Math.cos(pos.rotY) * fSpeed - pos.vz) * (1 - Math.exp(-3.0 * dt));
    }

    // 4. Vertical physics: stay aloft while holding Space/Jump to glide; descend only on release
    if (isGliding) {
      const floorCruiseY = getTerrainHeight(pos.x, pos.z) + 2.35;
      if (pos.y < floorCruiseY) {
        const liftTarget = Math.min(4.2, (floorCruiseY - pos.y) * 4.5);
        pos.vy += (liftTarget - pos.vy) * (1 - Math.exp(-8.0 * dt));
      } else {
        pos.vy += (0 - pos.vy) * (1 - Math.exp(-6.0 * dt));
      }
    } else {
      pos.vy -= 21.0 * dt;
    }

    // 5. Integrate & resolve collisions
    const nextX = pos.x + pos.vx * dt;
    const nextZ = pos.z + pos.vz * dt;
    const nextY = pos.y + pos.vy * dt;

    const terrainHere = getTerrainHeight(nextX, nextZ);
    const airborneHeight = Math.max(0, pos.y - terrainHere);
    const airborneAboveGround = !pos.grounded && airborneHeight > 0.35;
    const resolved = resolveWorldCollision(nextX, nextZ, 0.35, {
      allowWaterAndEdge: isGliding || airborneAboveGround,
      airborneHeight,
      isGliding,
    });

    pos.x = resolved.x;
    pos.z = resolved.z;

    const outside = isOutsideIsland(pos.x, pos.z);
    const groundY = outside ? -10 : getTerrainHeight(pos.x, pos.z);
    const prevVy = pos.vy;

    if (nextY <= groundY && pos.vy <= 0 && !outside) {
      pos.y = groundY;
      pos.vy = 0;
      pos.grounded = true;
    } else {
      pos.y = nextY;
      pos.grounded = false;
    }

    // Landing sound + dust ring on touchdown from jump or glide
    if (!wasGroundedRef.current && pos.grounded && prevVy < -0.9) {
      playLand(isOnBridge(pos.x, pos.z) || isOnPier(pos.x, pos.z));
      if (prevVy < -1.2) {
        const pool = dustPoolRef.current;
        for (let k = 0; k < 4; k++) {
          const idx = dustCursorRef.current % pool.length;
          dustCursorRef.current += 1;
          const p = pool[idx];
          const ang = (k / 4) * Math.PI * 2 + 0.4;
          p.active = true;
          p.x = pos.x + Math.cos(ang) * 0.18;
          p.y = groundY + 0.08;
          p.z = pos.z + Math.sin(ang) * 0.18;
          p.vx = Math.cos(ang) * 1.1;
          p.vy = 0.55;
          p.vz = Math.sin(ang) * 1.1;
          p.life = 0;
          p.maxLife = 0.42;
          p.scale = 0.22;
        }
      }
    }
    wasGroundedRef.current = pos.grounded;

    // 6. Respawn if fallen off island edge
    if (pos.y < -3.5) {
      pos.x = RESPAWN_POS.x;
      pos.y = getTerrainHeight(RESPAWN_POS.x, RESPAWN_POS.z);
      pos.z = RESPAWN_POS.z;
      pos.rotY = RESPAWN_POS.rotY;
      pos.vx = 0;
      pos.vy = 0;
      pos.vz = 0;
      pos.grounded = true;
      walkTargetRef.current = null;
      if (wasGlidingRef.current) {
        wasGlidingRef.current = false;
        setPlayerMode('exploring');
      }
    }

    // 7. Smooth rotation toward movement velocity
    const speedSq = pos.vx * pos.vx + pos.vz * pos.vz;
    if (speedSq > 0.08) {
      const targetRot = Math.atan2(pos.vx, pos.vz);
      pos.rotY = lerpAngle(pos.rotY, targetRot, 1 - Math.exp(-12.0 * dt));
    }

    // 8. Sync Three.js group transform + grounded drop-shadow blob (zero allocation)
    if (hero) {
      hero.position.set(pos.x, pos.y, pos.z);
      hero.rotation.y = pos.rotY;
    }

    if (shadowBlobRef.current && shadowMatRef.current) {
      if (outside) {
        shadowBlobRef.current.visible = false;
      } else {
        const alt = Math.max(0, pos.y - groundY);
        const nightFade = timeOfDay === 'twilight' ? 0.18 : 1.0;
        const altFade = Math.max(0, 1 - alt * 0.42);
        const op = 0.34 * nightFade * altFade;
        if (op < 0.025) {
          shadowBlobRef.current.visible = false;
        } else {
          shadowBlobRef.current.visible = true;
          const sScale = Math.max(0.32, 1 - alt * 0.085);
          shadowBlobRef.current.position.set(pos.x, groundY + 0.025, pos.z);
          shadowBlobRef.current.scale.set(sScale, sScale, 1);
          shadowMatRef.current.opacity = op;
        }
      }
    }

    // Subtle footstep audio + sprint dust puffs when grounded & moving
    if (pos.grounded && speedSq > 0.65) {
      stepTimerRef.current += dt * (isSprinting ? 1.3 : 1.0);
      if (stepTimerRef.current >= 0.32) {
        stepTimerRef.current = 0;
        playStep(isOnBridge(pos.x, pos.z) || isOnPier(pos.x, pos.z));
        if (isSprinting) {
          const pool = dustPoolRef.current;
          const idx = dustCursorRef.current % pool.length;
          dustCursorRef.current += 1;
          const p = pool[idx];
          p.active = true;
          p.x = pos.x;
          p.y = groundY + 0.08;
          p.z = pos.z;
          p.vx = -pos.vx * 0.12;
          p.vy = 0.45;
          p.vz = -pos.vz * 0.12;
          p.life = 0;
          p.maxLife = 0.36;
          p.scale = 0.16;
        }
      }
    } else {
      stepTimerRef.current = 0.24;
    }

    // Update dust puff pool (zero allocations)
    const pool = dustPoolRef.current;
    for (let i = 0; i < pool.length; i++) {
      const p = pool[i];
      const mesh = dustMeshRefs.current[i];
      if (!mesh) continue;
      if (!p.active) {
        mesh.visible = false;
        continue;
      }
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        mesh.visible = false;
        continue;
      }
      const prog = p.life / p.maxLife;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vy *= 0.94;
      const s = p.scale * (1 + prog * 1.1) * (1 - prog * 0.7);
      mesh.visible = true;
      mesh.position.set(p.x, p.y, p.z);
      mesh.scale.setScalar(Math.max(0.01, s));
    }

    // 9. Discrete pose transition (only updates React state on change)
    let nextPose = 'idle';
    if (isGliding) {
      nextPose = 'gliding';
    } else if (pettingActive && pos.grounded && speedSq < 0.15) {
      nextPose = 'petting';
    } else if (speedSq > 0.25) {
      nextPose = 'running';
    }

    if (nextPose !== lastAnimPoseRef.current) {
      lastAnimPoseRef.current = nextPose;
      setAnimPose(nextPose);
    }
  });

  const isGlidingPose = animPose === 'gliding';

  return (
    <>
      <group
        ref={heroGroupRef}
        position={[
          playerPosRef.current.x,
          playerPosRef.current.y,
          playerPosRef.current.z,
        ]}
        rotation={[0, playerPosRef.current.rotY, 0]}
      >
        <ExplorerHero
          pose={animPose}
          showGlider={true}
          gliderState={isGlidingPose ? 'deployed' : 'collapsed'}
        />
      </group>
      {/* Grounded contact shadow blob for crisp depth perception while jumping/gliding */}
      <mesh
        ref={shadowBlobRef}
        position={[playerPosRef.current.x, playerPosRef.current.y + 0.025, playerPosRef.current.z]}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <circleGeometry args={[0.36, 16]} />
        <meshBasicMaterial
          ref={shadowMatRef}
          color="#1D2B18"
          transparent
          opacity={0.34}
          depthWrite={false}
        />
      </mesh>
      {/* Pre-allocated landing & sprint dust puff pool */}
      {dustPoolRef.current.map((_, idx) => (
        <mesh
          key={`dust-${idx}`}
          ref={(el) => {
            dustMeshRefs.current[idx] = el;
          }}
          visible={false}
        >
          <sphereGeometry args={[1, 8, 6]} />
          <meshBasicMaterial color="#F2ECD8" transparent opacity={0.52} depthWrite={false} />
        </mesh>
      ))}
    </>
  );
}
