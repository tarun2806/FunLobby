import { createThreeStage } from '../../scripts/3d/stage.js';

const PODIUM_COLORS = [0x38bdf8, 0xf472b6, 0xfbbf24, 0x34d399, 0xa78bfa, 0xfb7185, 0x2dd4bf, 0xf97316];

export function createQb3DController({ container, onFallback }) {
  let stage = null;
  let podiumMeshes = [];
  let spotRing = null;
  let initialized = false;
  let initializing = false;

  async function init() {
    if (initialized || initializing) return;
    initializing = true;

    stage = await createThreeStage({
      container,
      fov: 42,
      cameraPos: [0, 4.6, 8.6],
      lookAt: [0, 0.8, 0],
      background: 0x0b0a1a,
      onFrame: (now) => {
        if (spotRing) {
          spotRing.rotation.z = now * 0.0005;
        }
      },
      onFallback: () => {
        initializing = false;
        onFallback?.();
      },
    });

    if (!stage) return;
    const { THREE, scene } = stage;

    // Studio stage floor
    const floor = new THREE.Mesh(
      new THREE.CylinderGeometry(5.8, 6.0, 0.3, 48),
      new THREE.MeshStandardMaterial({ color: 0x13162d, roughness: 0.35, metalness: 0.45 })
    );
    floor.position.y = -0.15;
    floor.receiveShadow = true;
    scene.add(floor);

    spotRing = new THREE.Mesh(
      new THREE.RingGeometry(4.2, 4.4, 48),
      new THREE.MeshBasicMaterial({ color: 0x6366f1, side: THREE.DoubleSide })
    );
    spotRing.rotation.x = -Math.PI / 2;
    spotRing.position.y = 0.02;
    scene.add(spotRing);

    initialized = true;
    initializing = false;
    stage.start();
  }

  function syncState(gs) {
    if (!stage || !initialized || !gs) return;
    const { THREE, scene } = stage;

    for (const pm of podiumMeshes) {
      scene.remove(pm);
      pm.geometry?.dispose();
      pm.material?.dispose();
    }
    podiumMeshes = [];

    const players = gs.players || [];
    const maxScore = Math.max(100, ...players.map((p) => p.score || 0));
    const count = players.length;

    players.forEach((p, idx) => {
      const angle = ((idx / Math.max(1, count)) - 0.5) * Math.PI * 0.85;
      const radius = 3.2;
      const h = 0.7 + ((p.score || 0) / maxScore) * 1.4;
      const col = PODIUM_COLORS[idx % PODIUM_COLORS.length];

      const podium = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.5, h, 20),
        new THREE.MeshStandardMaterial({
          color: col,
          emissive: p.hasAnswered ? col : 0x000000,
          emissiveIntensity: p.hasAnswered ? 0.35 : 0.08,
          roughness: 0.3,
          metalness: 0.35,
        })
      );
      podium.position.set(Math.sin(angle) * radius, h / 2, -Math.cos(angle) * radius + 1.5);
      podium.castShadow = true;
      scene.add(podium);
      podiumMeshes.push(podium);
    });
  }

  return {
    init,
    syncState,
    start: () => stage?.start(),
    stop: () => stage?.stop(),
    dispose: () => {
      stage?.dispose();
      stage = null;
      podiumMeshes = [];
      spotRing = null;
      initialized = false;
      initializing = false;
    },
    isReady: () => initialized,
  };
}
