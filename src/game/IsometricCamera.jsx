import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useWorld } from '../context/WorldContext.jsx';

export function IsometricCamera() {
  const { playerPosRef, playerMode, diveDepthRef, worldReady } = useWorld();

  // Pre-allocated vectors — zero allocations inside useFrame
  const targetCamPos = useRef(new THREE.Vector3(10.55, 8.2, 10.45));
  const targetLookAt = useRef(new THREE.Vector3(1.95, 0.85, 1.85));
  const currentLookAt = useRef(new THREE.Vector3(1.95, 0.85, 1.85));
  const introCamPos = useRef(new THREE.Vector3(26.0, 28.0, 26.0));
  const introLookAt = useRef(new THREE.Vector3(1.95, 3.0, 1.85));
  const initializedRef = useRef(false);
  const introProgressRef = useRef(0);
  const introActiveRef = useRef(true);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const pos = playerPosRef.current;
    const camGoal = targetCamPos.current;
    const lookGoal = targetLookAt.current;

    const w = state.size.width || 1280;
    const h = state.size.height || 720;
    const aspect = w / Math.max(1, h);
    const isPortrait = aspect < 1;
    const isCompactLandscape = !isPortrait && h < 500;
    const distScale = isPortrait
      ? 0.92
      : isCompactLandscape
        ? 0.86
        : 1.0;
    const targetFov = isPortrait ? 40 : isCompactLandscape ? 38 : 40;

    if (!introActiveRef.current && Math.abs(state.camera.fov - targetFov) > 0.1) {
      state.camera.fov = targetFov;
      state.camera.updateProjectionMatrix();
    }

    if (playerMode === 'diving') {
      lookGoal.set(pos.x, pos.y + 0.15, pos.z);
      camGoal.set(
        Math.min(16.2, Math.max(3.2, pos.x + 4.6 * distScale)),
        Math.min(-0.85, pos.y + 1.8 * distScale),
        Math.min(21.0, Math.max(11.0, pos.z + 5.6 * distScale))
      );
    } else if (playerMode === 'sitting') {
      lookGoal.set(0.55, 0.55, 0.85);
      camGoal.set(0.55 + 4.05 * distScale, 3.2, 0.85 + 4.05 * distScale);
    } else if (playerMode === 'fishing') {
      lookGoal.set(7.8, -0.2, 14.0);
      camGoal.set(7.8 + 5.9 * distScale, 5.2, 14.0 + 5.8 * distScale);
    } else if (playerMode === 'gliding') {
      // Subtle smooth zoom-out while gliding
      lookGoal.set(pos.x, pos.y + 0.9, pos.z);
      camGoal.set(
        pos.x + 11.0 * distScale,
        pos.y + 10.6 * distScale,
        pos.z + 11.0 * distScale
      );
    } else {
      // Closer adventure follow camera (~14.7 units on desktop, scaled for portrait/landscape)
      lookGoal.set(pos.x, pos.y + (isCompactLandscape ? 0.65 : 0.85), pos.z);
      camGoal.set(
        pos.x + 8.6 * distScale,
        pos.y + 8.2 * distScale,
        pos.z + 8.6 * distScale
      );
    }

    if (!initializedRef.current) {
      initializedRef.current = true;
      introCamPos.current.set(camGoal.x + 17, camGoal.y + 21, camGoal.z + 17);
      introLookAt.current.set(lookGoal.x, lookGoal.y + 2.4, lookGoal.z);
      state.camera.position.copy(introCamPos.current);
      currentLookAt.current.copy(introLookAt.current);
      state.camera.lookAt(currentLookAt.current);
      return;
    }

    if (introActiveRef.current) {
      if (worldReady) {
        introProgressRef.current = Math.min(1, introProgressRef.current + dt / 1.55);
      }
      const t = introProgressRef.current;
      const ease = 1 - Math.pow(1 - t, 3);
      introCamPos.current.set(
        camGoal.x + 17 * (1 - ease),
        camGoal.y + 21 * (1 - ease),
        camGoal.z + 17 * (1 - ease)
      );
      introLookAt.current.set(
        lookGoal.x,
        lookGoal.y + 2.4 * (1 - ease),
        lookGoal.z
      );
      state.camera.position.copy(introCamPos.current);
      currentLookAt.current.copy(introLookAt.current);
      state.camera.lookAt(currentLookAt.current);

      const introFov = targetFov + 13 * (1 - ease);
      if (Math.abs(state.camera.fov - introFov) > 0.08) {
        state.camera.fov = introFov;
        state.camera.updateProjectionMatrix();
      }
      if (t >= 1) {
        introActiveRef.current = false;
        state.camera.fov = targetFov;
        state.camera.updateProjectionMatrix();
      }
      return;
    }

    const damp = playerMode === 'diving' ? 7.5 : playerMode === 'gliding' ? 4.8 : 6.4;
    const alpha = 1 - Math.exp(-damp * dt);

    state.camera.position.lerp(camGoal, alpha);
    currentLookAt.current.lerp(lookGoal, alpha);
    state.camera.lookAt(currentLookAt.current);
  });

  return null;
}
