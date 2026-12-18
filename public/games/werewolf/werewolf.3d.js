import { createThreeStage } from '../../scripts/3d/stage.js';

export function createWw3DController({ container, onFallback }) {
  let stage = null;
  let fireLight = null;
  let groundMesh = null;
  let villagerMeshes = [];
  let initialized = false;
  let initializing = false;

  async function init() {
    if (initialized || initializing) return;
    initializing = true;

    stage = await createThreeStage({
      container,
      fov: 42,
      cameraPos: [0, 6.8, 8.8],
      lookAt: [0, 0.4, 0],
      background: 0x090d1a,
      onFrame: (now) => {
        if (fireLight) {
          fireLight.intensity = 1.6 + Math.sin(now * 0.01) * 0.35;
        }
      },
      onFallback: () => {
        initializing = false;
        onFallback?.();
      },
    });

    if (!stage) return;
    const { THREE, scene } = stage;

    // Village ground
    groundMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(6.5, 6.8, 0.3, 40),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 })
    );
    groundMesh.position.y = -0.15;
    groundMesh.receiveShadow = true;
    scene.add(groundMesh);

    // Central campfire
    const pit = new THREE.Mesh(
      new THREE.TorusGeometry(0.55, 0.14, 10, 20),
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.9 })
    );
    pit.rotation.x = Math.PI / 2;
    pit.position.y = 0.06;
    scene.add(pit);

    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.32, 0.75, 10),
      new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 1.2 })
    );
    flame.position.y = 0.38;
    scene.add(flame);

    fireLight = new THREE.PointLight(0xf97316, 1.8, 9);
    fireLight.position.set(0, 1.2, 0);
    scene.add(fireLight);

    // Outer village cottages (decorative atmosphere)
    const houseMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.75 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      const hx = Math.cos(a) * 5.0;
      const hz = Math.sin(a) * 5.0;
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.7, 0.9), houseMat);
      base.position.set(hx, 0.35, hz);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.78, 0.6, 4), roofMat);
      roof.rotation.y = Math.PI / 4;
      roof.position.set(hx, 1.0, hz);
      scene.add(base, roof);
    }

    initialized = true;
    initializing = false;
    stage.start();
  }

  function syncState(gs) {
    if (!stage || !initialized || !gs) return;
    const { THREE, scene, keyLight } = stage;

    const isNight = gs.phase === 'NIGHT';
    if (scene.background) {
      scene.background.setHex(isNight ? 0x050814 : 0x1e293b);
    }
    if (keyLight) {
      keyLight.color.setHex(isNight ? 0x60a5fa : 0xfef3c7);
      keyLight.intensity = isNight ? 0.55 : 1.55;
    }

    for (const vm of villagerMeshes) {
      scene.remove(vm);
      vm.geometry?.dispose();
      vm.material?.dispose();
    }
    villagerMeshes = [];

    const players = gs.players || [];
    players.forEach((p, idx) => {
      const a = (idx / Math.max(1, players.length)) * Math.PI * 2;
      const radius = 2.6;
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.2, 0.26, 0.72, 16),
        new THREE.MeshStandardMaterial({
          color: p.isAlive ? (p.isYou ? 0x38bdf8 : 0xcbd5e1) : 0x475569,
          roughness: 0.45,
        })
      );
      body.position.set(Math.cos(a) * radius, p.isAlive ? 0.36 : 0.14, Math.sin(a) * radius);
      if (!p.isAlive) body.rotation.z = Math.PI / 2;
      body.castShadow = true;
      scene.add(body);
      villagerMeshes.push(body);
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
      fireLight = null;
      groundMesh = null;
      villagerMeshes = [];
      initialized = false;
      initializing = false;
    },
    isReady: () => initialized,
  };
}
