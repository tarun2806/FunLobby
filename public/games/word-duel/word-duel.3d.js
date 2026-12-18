import { createThreeStage } from '../../scripts/3d/stage.js';
import { createWoodTexture } from '../../scripts/3d/materials.js';

const TILE_SPACING = 1.25;

export function createWd3DController({ container, onFallback }) {
  let stage = null;
  let tileMeshes = [];
  let initialized = false;
  let initializing = false;

  async function init() {
    if (initialized || initializing) return;
    initializing = true;

    stage = await createThreeStage({
      container,
      fov: 38,
      cameraPos: [0, 6.2, 5.4],
      lookAt: [0, 0, 0],
      background: 0x0a0d18,
      onFallback: () => {
        initializing = false;
        onFallback?.();
      },
    });

    if (!stage) return;
    const { THREE, scene } = stage;

    const woodTex = createWoodTexture(THREE, { base: '#2c1c12', grain: '#180d07' });
    const tray = new THREE.Mesh(
      new THREE.BoxGeometry(5.8, 0.34, 5.8),
      new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.62, metalness: 0.1 })
    );
    tray.position.y = -0.2;
    tray.receiveShadow = true;
    scene.add(tray);

    initialized = true;
    initializing = false;
    stage.start();
  }

  function makeTileTexture(THREE, tile) {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = tile.bonus === '2W' ? '#4c1d95' : tile.bonus === '2L' ? '#0e7490' : '#f8fafc';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = tile.bonus ? '#f8fafc' : '#0f172a';
    ctx.font = 'bold 58px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tile.char || '', 64, 62);
    ctx.font = 'bold 20px monospace';
    ctx.fillText(String(tile.points || 1), 104, 106);
    if (tile.bonus) {
      ctx.font = 'bold 18px sans-serif';
      ctx.fillText(tile.bonus, 24, 22);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function syncBoard(board, selectedPath = []) {
    if (!stage || !initialized || !Array.isArray(board)) return;
    const { THREE, scene } = stage;

    if (tileMeshes.length === 0) {
      const geo = new THREE.BoxGeometry(1.06, 0.22, 1.06);
      for (let i = 0; i < 16; i++) {
        const tile = board[i];
        if (!tile) continue;
        const r = Math.floor(i / 4);
        const c = i % 4;
        const mat = new THREE.MeshStandardMaterial({
          map: makeTileTexture(THREE, tile),
          roughness: 0.35,
          metalness: 0.1,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set((c - 1.5) * TILE_SPACING, 0.12, (r - 1.5) * TILE_SPACING);
        mesh.castShadow = true;
        scene.add(mesh);
        tileMeshes.push(mesh);
      }
    }

    const selSet = new Set(selectedPath);
    tileMeshes.forEach((m, idx) => {
      m.position.y = selSet.has(idx) ? 0.32 : 0.12;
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
      tileMeshes = [];
      initialized = false;
      initializing = false;
    },
    isReady: () => initialized,
  };
}
