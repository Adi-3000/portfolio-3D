import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useWorld } from '../context/WorldContext.jsx';

export function IsometricCamera() {
  const { playerPosRef, playerMode, diveDepthRef } = useWorld();

  // Pre-allocated vectors — zero allocations inside useFrame
  const targetCamPos = useRef(new THREE.Vector3(10.55, 8.2, 10.45));
  const targetLookAt = useRef(new THREE.Vector3(1.95, 0.85, 1.85));
  const currentLookAt = useRef(new THREE.Vector3(1.95, 0.85, 1.85));
  const initializedRef = useRef(false);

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

    if (Math.abs(state.camera.fov - targetFov) > 0.1) {
      state.camera.fov = targetFov;
      state.camera.updateProjectionMatrix();
    }

    if (playerMode === 'diving') {
      const d = diveDepthRef.current || 0;
      lookGoal.set(8.2, -1.0 - d * 5.2, 15.2);
      camGoal.set(
        8.2 + 7.3 * distScale,
        -0.5 - d * 5.0,
        15.2 + 7.0 * distScale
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
      state.camera.position.copy(camGoal);
      currentLookAt.current.copy(lookGoal);
      state.camera.lookAt(currentLookAt.current);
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
