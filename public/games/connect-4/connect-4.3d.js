import { createThreeStage } from '../../scripts/3d/stage.js';
import { createWoodTexture } from '../../scripts/3d/materials.js';
import { Easing } from '../../scripts/3d/tweens.js';

const ROWS = 6;
const COLS = 7;
const COL_SPACING = 1.05;
const ROW_SPACING = 1.0;

export function createC43DController({ container, onColumnSelect, onFallback }) {
  let stage = null;
  let colHitboxes = [];
  let discMeshes = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  let hoverDisc = null;
  let initialized = false;
  let initializing = false;
  let isTopAngle = false;

  async function init() {
    if (initialized || initializing) return;
    initializing = true;

    stage = await createThreeStage({
      container,
      fov: 40,
      cameraPos: [0, 4.2, 10.6],
      lookAt: [0, 2.7, 0],
      background: 0x070b18,
      onPointerMove: (e) => {
        if (!stage || !hoverDisc) return;
        const hits = stage.pickObjects(colHitboxes.map((h) => h.mesh), e.clientX, e.clientY);
        if (!hits.length) {
          hoverDisc.visible = false;
          return;
        }
        const colObj = colHitboxes.find((h) => h.mesh === hits[0].object);
        if (colObj && colObj.enabled) {
          hoverDisc.visible = true;
          hoverDisc.position.x = (colObj.col - 3) * COL_SPACING;
        } else {
          hoverDisc.visible = false;
        }
      },
      onPointerDown: (e) => {
        if (!stage) return;
        const hits = stage.pickObjects(colHitboxes.map((h) => h.mesh), e.clientX, e.clientY);
        if (!hits.length) return;
        const colObj = colHitboxes.find((h) => h.mesh === hits[0].object);
        if (colObj && colObj.enabled) {
          onColumnSelect?.(colObj.col);
        }
      },
      onFallback: () => {
        initializing = false;
        onFallback?.();
      },
    });

    if (!stage) return;
    const { THREE, scene } = stage;

    // Tabletop base
    const woodTex = createWoodTexture(THREE, { base: '#241710', grain: '#140b06' });
    const table = new THREE.Mesh(
      new THREE.BoxGeometry(12, 0.36, 7),
      new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.72, metalness: 0.08 })
    );
    table.position.y = -0.3;
    table.receiveShadow = true;
    scene.add(table);

    // Blue Vertical Rack Stand + Legs
    const rackMat = new THREE.MeshStandardMaterial({
      color: 0x1d4ed8,
      roughness: 0.3,
      metalness: 0.35,
    });
    const baseStand = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.32, 1.3), rackMat);
    baseStand.position.y = 0.04;
    baseStand.castShadow = true;
    baseStand.receiveShadow = true;
    scene.add(baseStand);

    const frameGroup = new THREE.Group();
    // Vertical columns between slots
    for (let c = 0; c <= COLS; c++) {
      const x = (c - 3.5) * COL_SPACING;
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.16, ROWS * ROW_SPACING + 0.35, 0.56), rackMat);
      pillar.position.set(x, ROWS * ROW_SPACING * 0.5 + 0.25, 0);
      pillar.castShadow = true;
      frameGroup.add(pillar);
    }
    // Horizontal bars
    for (let r = 0; r <= ROWS; r++) {
      const y = r * ROW_SPACING + 0.22;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(COLS * COL_SPACING + 0.2, 0.14, 0.56), rackMat);
      bar.position.set(0, y, 0);
      bar.castShadow = true;
      frameGroup.add(bar);
    }
    scene.add(frameGroup);

    // Invisible column hitboxes for clean raycasting
    colHitboxes = [];
    const hbGeo = new THREE.BoxGeometry(COL_SPACING * 0.92, ROWS * ROW_SPACING + 1.2, 0.8);
    const hbMat = new THREE.MeshBasicMaterial({ visible: false });
    for (let c = 0; c < COLS; c++) {
      const mesh = new THREE.Mesh(hbGeo, hbMat);
      mesh.position.set((c - 3) * COL_SPACING, ROWS * ROW_SPACING * 0.5 + 0.4, 0);
      scene.add(mesh);
      colHitboxes.push({ col: c, mesh, enabled: true });
    }

    // Hover preview disc at top
    hoverDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.38, 0.38, 0.28, 28),
      new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.28, metalness: 0.35, transparent: true, opacity: 0.82 })
    );
    hoverDisc.rotation.x = Math.PI / 2;
    hoverDisc.position.set(0, ROWS * ROW_SPACING + 0.78, 0);
    hoverDisc.visible = false;
    scene.add(hoverDisc);

    // Camera toggle
    const toolbar = document.createElement('div');
    toolbar.className = 'three-toolbar';
    const camBtn = document.createElement('button');
    camBtn.type = 'button';
    camBtn.className = 'three-cam-btn';
    camBtn.textContent = 'Side Angle';
    camBtn.addEventListener('click', () => {
      isTopAngle = !isTopAngle;
      camBtn.textContent = isTopAngle ? 'Front View' : 'Side Angle';
      stage?.setCameraTarget(
        isTopAngle ? [4.2, 5.2, 9.8] : [0, 4.2, 10.6],
        [0, 2.7, 0],
        480
      );
    });
    toolbar.appendChild(camBtn);
    container.appendChild(toolbar);

    initialized = true;
    initializing = false;
    stage.start();
  }

  function createDiscMesh(THREE, mark) {
    const isRed = mark === 'R';
    const mat = new THREE.MeshStandardMaterial({
      color: isRed ? 0xef4444 : 0xfacc15,
      emissive: isRed ? 0x991b1b : 0x854d0e,
      emissiveIntensity: 0.18,
      roughness: 0.26,
      metalness: 0.35,
    });
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.39, 0.32, 28), mat);
    mesh.rotation.x = Math.PI / 2;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  function syncBoard(board, { canPlay = false, myMark = 'R', winCells = [] } = {}) {
    if (!stage || !initialized || !Array.isArray(board)) return;
    const { THREE, scene, tweens } = stage;

    if (hoverDisc) {
      hoverDisc.material.color.setHex(myMark === 'R' ? 0xef4444 : 0xfacc15);
      if (!canPlay) hoverDisc.visible = false;
    }

    for (const hb of colHitboxes) {
      hb.enabled = canPlay && board[0]?.[hb.col] === '';
    }

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const mark = board[r]?.[c];
        const existing = discMeshes[r][c];
        if (!mark && existing) {
          scene.remove(existing);
          discMeshes[r][c] = null;
        } else if (mark && (!existing || existing.userData.mark !== mark)) {
          if (existing) scene.remove(existing);
          const mesh = createDiscMesh(THREE, mark);
          mesh.userData.mark = mark;
          const targetY = (ROWS - 1 - r) * ROW_SPACING + 0.72;
          mesh.position.set((c - 3) * COL_SPACING, targetY, 0);
          scene.add(mesh);
          discMeshes[r][c] = mesh;

          const startY = ROWS * ROW_SPACING + 0.9;
          tweens.animate({
            from: startY,
            to: targetY,
            duration: 380 + r * 35,
            ease: Easing.easeOutBounce,
            onUpdate: (y) => { mesh.position.y = y; },
          });
        }
      }
    }

    for (const [wr, wc] of winCells || []) {
      const m = discMeshes[wr]?.[wc];
      if (m) {
        m.material.emissive.setHex(0xffffff);
        m.material.emissiveIntensity = 0.55;
      }
    }
  }

  return {
    init,
    syncBoard,
    start: () => stage?.start(),
    stop: () => stage?.stop(),
    dispose: () => {
      stage?.dispose();
      stage = null;
      colHitboxes = [];
      discMeshes = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
      hoverDisc = null;
      initialized = false;
      initializing = false;
    },
    isReady: () => initialized,
  };
}
