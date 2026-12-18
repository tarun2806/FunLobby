import { createThreeStage } from '../../scripts/3d/stage.js';
import { Easing } from '../../scripts/3d/tweens.js';

const CELL = 0.62;
const TOKEN_COLORS = [0xef4444, 0x22c55e, 0xeab308, 0x3b82f6];

export function createLudo3DController({ container, onFallback }) {
  let stage = null;
  let tokenMeshes = [];
  let diceMesh = null;
  let initialized = false;
  let initializing = false;
  let isTop = false;

  async function init() {
    if (initialized || initializing) return;
    initializing = true;

    stage = await createThreeStage({
      container,
      fov: 38,
      cameraPos: [8.4, 11.2, 8.8],
      lookAt: [0, 0, 0],
      background: 0x090f1d,
      onFallback: () => {
        initializing = false;
        onFallback?.();
      },
    });

    if (!stage) return;
    const { THREE, scene } = stage;

    // Board base
    const boardBase = new THREE.Mesh(
      new THREE.BoxGeometry(15 * CELL + 0.5, 0.36, 15 * CELL + 0.5),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.15 })
    );
    boardBase.position.y = -0.2;
    boardBase.receiveShadow = true;
    boardBase.castShadow = true;
    scene.add(boardBase);

    // 4 Colored Corner Yards
    const yardOffsets = [
      [-4.5, -4.5, TOKEN_COLORS[0]],
      [-4.5, 4.5, TOKEN_COLORS[1]],
      [4.5, 4.5, TOKEN_COLORS[2]],
      [4.5, -4.5, TOKEN_COLORS[3]],
    ];
    for (const [gx, gz, col] of yardOffsets) {
      const yard = new THREE.Mesh(
        new THREE.BoxGeometry(6 * CELL - 0.08, 0.08, 6 * CELL - 0.08),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.45 })
      );
      yard.position.set(gx * CELL, 0.02, gz * CELL);
      yard.receiveShadow = true;
      scene.add(yard);
    }

    // Track tiles
    const tileGeo = new THREE.BoxGeometry(CELL * 0.92, 0.06, CELL * 0.92);
    const tileMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.65 });
    for (let r = 0; r < 15; r++) {
      for (let c = 0; c < 15; c++) {
        const inCorner = (r < 6 && c < 6) || (r < 6 && c > 8) || (r > 8 && c < 6) || (r > 8 && c > 8);
        const inCenter = r >= 6 && r <= 8 && c >= 6 && c <= 8;
        if (inCorner || inCenter) continue;
        const m = new THREE.Mesh(tileGeo, tileMat);
        m.position.set((c - 7) * CELL, 0.01, (r - 7) * CELL);
        m.receiveShadow = true;
        scene.add(m);
      }
    }

    // Center Finish Pyramid
    const pyramid = new THREE.Mesh(
      new THREE.ConeGeometry(1.1, 0.65, 4),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.3, metalness: 0.4 })
    );
    pyramid.rotation.y = Math.PI / 4;
    pyramid.position.y = 0.34;
    pyramid.castShadow = true;
    scene.add(pyramid);

    // 3D Die at side
    diceMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 0.65, 0.65),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25 })
    );
    diceMesh.position.set(0, 0.95, 0);
    diceMesh.castShadow = true;
    scene.add(diceMesh);

    const toolbar = document.createElement('div');
    toolbar.className = 'three-toolbar';
    const camBtn = document.createElement('button');
    camBtn.type = 'button';
    camBtn.className = 'three-cam-btn';
    camBtn.textContent = 'Top View';
    camBtn.addEventListener('click', () => {
      isTop = !isTop;
      camBtn.textContent = isTop ? 'Isometric' : 'Top View';
      stage?.setCameraTarget(
        isTop ? [0, 14.5, 0.6] : [8.4, 11.2, 8.8],
        [0, 0, 0],
        480
      );
    });
    toolbar.appendChild(camBtn);
    container.appendChild(toolbar);

    initialized = true;
    initializing = false;
    stage.start();
  }

  function syncBoard(gs, getTokenGridPos) {
    if (!stage || !initialized || !gs) return;
    const { THREE, scene, tweens } = stage;

    for (const tm of tokenMeshes) {
      scene.remove(tm);
      tm.geometry.dispose();
      tm.material.dispose();
    }
    tokenMeshes = [];

    if (diceMesh && gs.diceValue) {
      tweens.animate({
        from: 0,
        to: Math.PI * 2,
        duration: 320,
        ease: Easing.easeOutCubic,
        onUpdate: (a) => {
          diceMesh.rotation.x = a;
          diceMesh.rotation.y = a * 0.7;
        },
      });
    }

    const occCounts = new Map();
    gs.players.forEach((p, pIdx) => {
      const color = TOKEN_COLORS[p.seatIndex ?? pIdx] || TOKEN_COLORS[0];
      p.tokens.forEach((step, tIdx) => {
        const pos = getTokenGridPos(p, step, tIdx);
        if (!pos) return;
        const key = `${pos.r},${pos.c}`;
        const stackIdx = occCounts.get(key) || 0;
        occCounts.set(key, stackIdx + 1);

        const token = new THREE.Mesh(
          new THREE.CylinderGeometry(0.16, 0.21, 0.38, 18),
          new THREE.MeshStandardMaterial({ color, roughness: 0.28, metalness: 0.25 })
        );
        token.position.set(
          (pos.c - 7) * CELL + (stackIdx % 2) * 0.1,
          0.22 + Math.floor(stackIdx / 2) * 0.25,
          (pos.r - 7) * CELL + (stackIdx % 2) * 0.08
        );
        token.castShadow = true;
        scene.add(token);
        tokenMeshes.push(token);
      });
    });
  }

  return {
    init,
    syncBoard,
    start: () => stage?.start(),
    stop: () => stage?.stop(),
    dispose: () => {
      stage?.dispose();
      stage = null;
      tokenMeshes = [];
      diceMesh = null;
      initialized = false;
      initializing = false;
    },
    isReady: () => initialized,
  };
}
