import { createThreeStage } from '../../scripts/3d/stage.js';

const CELL = 0.54;

export function createBs3DController({ container, onFallback }) {
  let stage = null;
  let waterMesh = null;
  let dynamicMeshes = [];
  let initialized = false;
  let initializing = false;
  let lastShotCount = 0;

  async function init() {
    if (initialized || initializing) return;
    initializing = true;

    stage = await createThreeStage({
      container,
      fov: 40,
      cameraPos: [0, 7.6, 7.2],
      lookAt: [0, 0, 0],
      background: 0x050d17,
      onFrame: (now) => {
        if (waterMesh) {
          waterMesh.position.y = Math.sin(now * 0.0018) * 0.025;
        }
      },
      onFallback: () => {
        initializing = false;
        onFallback?.();
      },
    });

    if (!stage) return;
    const { THREE, scene } = stage;

    // Ocean plane
    waterMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 8),
      new THREE.MeshStandardMaterial({
        color: 0x0c3454,
        roughness: 0.22,
        metalness: 0.35,
      })
    );
    waterMesh.rotation.x = -Math.PI / 2;
    waterMesh.receiveShadow = true;
    scene.add(waterMesh);

    // Two 10x10 tactical grid frames (Home Waters Left, Enemy Radar Right)
    for (const offsetX of [-3.1, 3.1]) {
      const grid = new THREE.GridHelper(10 * CELL, 10, 0x00e5ff, 0x164e63);
      grid.position.set(offsetX, 0.03, 0);
      scene.add(grid);
    }

    stage.attachCameraPresets([
      { label: 'Fleet 3D', pos: [0, 7.2, 7.6] },
      { label: 'Battle Cam', pos: [2.8, 5.4, 6.8] },
      { label: 'Overhead', pos: [0, 10.4, 0.5] },
    ], 0);
    stage.introFlyIn([0, 11.5, 10.5], 740);

    initialized = true;
    initializing = false;
    stage.start();
  }

  function syncState(gs) {
    if (!stage || !initialized || !gs) return;
    const { THREE, scene } = stage;

    for (const m of dynamicMeshes) {
      scene.remove(m);
      m.geometry?.dispose();
      m.material?.dispose();
    }
    dynamicMeshes = [];

    const me = gs.players?.find((p) => p.isYou);
    const opp = gs.players?.find((p) => !p.isYou);

    // Render Home Waters ships (offsetX = -3.1)
    if (me?.ships) {
      const shipMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.4, metalness: 0.45 });
      for (const ship of me.ships) {
        if (!ship.coordinates?.length) continue;
        const xs = ship.coordinates.map((c) => c.x);
        const ys = ship.coordinates.map((c) => c.y);
        const minX = Math.min(...xs);
        const maxX = Math.max(...xs);
        const minY = Math.min(...ys);
        const maxY = Math.max(...ys);
        const w = (maxX - minX + 1) * CELL * 0.86;
        const d = (maxY - minY + 1) * CELL * 0.86;
        const cx = ((minX + maxX) / 2 - 4.5) * CELL - 3.1;
        const cz = ((minY + maxY) / 2 - 4.5) * CELL;
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, 0.24, d), shipMat);
        mesh.position.set(cx, 0.14, cz);
        mesh.castShadow = true;
        scene.add(mesh);
        dynamicMeshes.push(mesh);
      }
    }

    // Render Sunk Enemy Ships (Fog of War preserved: opp.ships only has sunk ships!)
    if (opp?.ships) {
      const sunkMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.5, metalness: 0.3 });
      for (const ship of opp.ships) {
        if (!ship.coordinates?.length) continue;
        const xs = ship.coordinates.map((c) => c.x);
        const ys = ship.coordinates.map((c) => c.y);
        const minX = Math.min(...xs);
        const maxX = Math.max(...xs);
        const minY = Math.min(...ys);
        const maxY = Math.max(...ys);
        const w = (maxX - minX + 1) * CELL * 0.86;
        const d = (maxY - minY + 1) * CELL * 0.86;
        const cx = ((minX + maxX) / 2 - 4.5) * CELL + 3.1;
        const cz = ((minY + maxY) / 2 - 4.5) * CELL;
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, 0.22, d), sunkMat);
        mesh.position.set(cx, 0.12, cz);
        scene.add(mesh);
        dynamicMeshes.push(mesh);
      }
    }

    const totalShots = (me?.shotsReceived?.length || 0) + (opp?.shotsReceived?.length || 0);
    if (totalShots > lastShotCount) {
      const latestOpp = opp?.shotsReceived?.[opp.shotsReceived.length - 1];
      if (latestOpp && (latestOpp.result === 'HIT' || latestOpp.result === 'SUNK')) {
        const bx = (latestOpp.x - 4.5) * CELL + 3.1;
        const bz = (latestOpp.y - 4.5) * CELL;
        stage.spawnBurst({ position: [bx, 0.2, bz], color: 0xef4444, count: 16 });
        stage.shake(latestOpp.result === 'SUNK' ? 0.1 : 0.055, 220);
      }
    }
    lastShotCount = totalShots;

    // Render shot pegs on both grids
    const renderPegs = (shots, offsetX) => {
      for (const s of shots || []) {
        const isHit = s.result === 'HIT' || s.result === 'SUNK';
        const peg = new THREE.Mesh(
          new THREE.CylinderGeometry(0.11, 0.13, isHit ? 0.34 : 0.14, 12),
          new THREE.MeshStandardMaterial({
            color: isHit ? 0xff2a55 : 0x94a3b8,
            emissive: isHit ? 0xef4444 : 0x000000,
            emissiveIntensity: isHit ? 0.65 : 0,
          })
        );
        peg.position.set((s.x - 4.5) * CELL + offsetX, isHit ? 0.22 : 0.08, (s.y - 4.5) * CELL);
        scene.add(peg);
        dynamicMeshes.push(peg);
      }
    };

    renderPegs(me?.shotsReceived, -3.1);
    renderPegs(me?.shotsFired, 3.1);
  }

  return {
    init,
    syncState,
    start: () => stage?.start(),
    stop: () => stage?.stop(),
    dispose: () => {
      stage?.dispose();
      stage = null;
      waterMesh = null;
      dynamicMeshes = [];
      initialized = false;
      initializing = false;
    },
    isReady: () => initialized,
  };
}
