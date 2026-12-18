import { createThreeStage } from '../../scripts/3d/stage.js';
import { createFeltTexture } from '../../scripts/3d/materials.js';
import { Easing } from '../../scripts/3d/tweens.js';

const COLOR_HEX = {
  red: '#ef4444',
  blue: '#3b82f6',
  green: '#22c55e',
  yellow: '#eab308',
  wild: '#1e293b',
};

export function createUno3DController({ container, onDrawClick, onFallback }) {
  let stage = null;
  let drawPileMesh = null;
  let discardCardMesh = null;
  let colorRingMesh = null;
  let lastCardKey = null;
  let initialized = false;
  let initializing = false;

  async function init() {
    if (initialized || initializing) return;
    initializing = true;

    stage = await createThreeStage({
      container,
      fov: 38,
      cameraPos: [0, 5.8, 5.4],
      lookAt: [0, 0, 0],
      background: 0x07120e,
      onPointerDown: (e) => {
        if (!stage || !drawPileMesh) return;
        const hits = stage.pickObjects([drawPileMesh], e.clientX, e.clientY);
        if (hits.length) onDrawClick?.();
      },
      onFallback: () => {
        initializing = false;
        onFallback?.();
      },
    });

    if (!stage) return;
    const { THREE, scene } = stage;

    // Felt table
    const feltTex = createFeltTexture(THREE, { base: '#0d4a30', speck: '#072e1d' });
    feltTex.repeat.set(3, 3);
    const table = new THREE.Mesh(
      new THREE.CylinderGeometry(4.4, 4.5, 0.28, 48),
      new THREE.MeshStandardMaterial({ map: feltTex, roughness: 0.85 })
    );
    table.position.y = -0.15;
    table.receiveShadow = true;
    scene.add(table);

    // Draw Pile Stack (3D card deck thickness)
    drawPileMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.42, 1.65),
      new THREE.MeshStandardMaterial({ color: 0x1e1b4b, roughness: 0.4, metalness: 0.15 })
    );
    drawPileMesh.position.set(-1.1, 0.22, 0);
    drawPileMesh.castShadow = true;
    scene.add(drawPileMesh);

    // Discard Pile Top Card
    discardCardMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.06, 1.65),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 })
    );
    discardCardMesh.position.set(1.1, 0.12, 0);
    discardCardMesh.castShadow = true;
    scene.add(discardCardMesh);

    // Active color indicator ring
    colorRingMesh = new THREE.Mesh(
      new THREE.RingGeometry(1.9, 2.05, 48),
      new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide })
    );
    colorRingMesh.rotation.x = -Math.PI / 2;
    colorRingMesh.position.y = 0.01;
    scene.add(colorRingMesh);

    initialized = true;
    initializing = false;
    stage.start();
  }

  function makeCardTexture(THREE, card, activeColor) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 360;
    const ctx = canvas.getContext('2d');
    const bg = COLOR_HEX[card?.color] || COLOR_HEX[activeColor] || '#1e293b';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 256, 360);
    ctx.fillStyle = bg;
    ctx.fillRect(14, 14, 228, 332);

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(128, 180, 74, 110, Math.PI / 7, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = bg;
    ctx.font = 'bold 68px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = String(card?.value || 'UNO').replace('wild_draw4', '+4').replace('draw2', '+2').replace('reverse', '⇄').replace('skip', '⊘').replace('wild', 'W');
    ctx.fillText(label, 128, 184);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function syncTable(gs) {
    if (!stage || !initialized || !gs) return;
    const { THREE, tweens } = stage;

    if (colorRingMesh && gs.currentColor) {
      colorRingMesh.material.color.set(COLOR_HEX[gs.currentColor] || '#38bdf8');
    }

    const top = gs.topCard;
    const key = top ? `${top.id}:${gs.currentColor}` : 'none';
    if (discardCardMesh && key !== lastCardKey) {
      lastCardKey = key;
      const tex = makeCardTexture(THREE, top, gs.currentColor);
      if (discardCardMesh.material.map) discardCardMesh.material.map.dispose();
      discardCardMesh.material.map = tex;
      discardCardMesh.material.needsUpdate = true;

      tweens.animate({
        from: 1.4,
        to: 0.14,
        duration: 280,
        ease: Easing.easeOutCubic,
        onUpdate: (y) => {
          discardCardMesh.position.y = y;
          discardCardMesh.rotation.y = (y - 0.14) * 0.4;
        },
      });
    }
  }

  return {
    init,
    syncTable,
    start: () => stage?.start(),
    stop: () => stage?.stop(),
    dispose: () => {
      stage?.dispose();
      stage = null;
      drawPileMesh = null;
      discardCardMesh = null;
      colorRingMesh = null;
      initialized = false;
      initializing = false;
    },
    isReady: () => initialized,
  };
}
