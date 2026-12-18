import { createThreeStage } from '../../scripts/3d/stage.js';
import { createWoodTexture } from '../../scripts/3d/materials.js';
import { Easing } from '../../scripts/3d/tweens.js';

const CELL_SPACING = 1.65;

export function createTtt3DController({ container, onCellSelect, onFallback }) {
  let stage = null;
  let pads = []; // { row, col, mesh, baseMat }
  let pieceMeshes = Array.from({ length: 3 }, () => Array(3).fill(null));
  let winBarMesh = null;
  let hoveredPad = null;
  let isTopView = false;
  let initialized = false;
  let initializing = false;

  async function init() {
    if (initialized || initializing) return;
    initializing = true;

    stage = await createThreeStage({
      container,
      fov: 40,
      cameraPos: [0, 6.4, 6.8],
      lookAt: [0, 0, 0],
      background: 0x080c1a,
      onPointerMove: (e) => {
        if (!stage) return;
        const hits = stage.pickObjects(pads.map((p) => p.mesh), e.clientX, e.clientY);
        const hitPad = hits.length ? pads.find((p) => p.mesh === hits[0].object) : null;
        if (hoveredPad && hoveredPad !== hitPad) {
          hoveredPad.mesh.material.emissive.setHex(0x000000);
        }
        hoveredPad = hitPad || null;
        if (hoveredPad && hoveredPad.enabled) {
          hoveredPad.mesh.material.emissive.setHex(0x1e3a5f);
        }
      },
      onPointerDown: (e) => {
        if (!stage) return;
        const hits = stage.pickObjects(pads.map((p) => p.mesh), e.clientX, e.clientY);
        if (!hits.length) return;
        const pad = pads.find((p) => p.mesh === hits[0].object);
        if (pad && pad.enabled) {
          onCellSelect?.(pad.row, pad.col);
        }
      },
      onFallback: () => {
        initializing = false;
        onFallback?.();
      },
    });

    if (!stage) return;
    const { THREE, scene } = stage;

    // Tabletop surface
    const woodTex = createWoodTexture(THREE, { base: '#2c1b12', grain: '#1a0e08' });
    woodTex.repeat.set(3, 3);
    const tableGeo = new THREE.BoxGeometry(11, 0.4, 11);
    const tableMat = new THREE.MeshStandardMaterial({
      map: woodTex,
      roughness: 0.72,
      metalness: 0.08,
    });
    const tableMesh = new THREE.Mesh(tableGeo, tableMat);
    tableMesh.position.y = -0.35;
    tableMesh.receiveShadow = true;
    scene.add(tableMesh);

    // Raised Game Board Plinth
    const boardGeo = new THREE.BoxGeometry(5.6, 0.32, 5.6);
    const boardMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.35,
      metalness: 0.25,
    });
    const boardMesh = new THREE.Mesh(boardGeo, boardMat);
    boardMesh.position.y = 0;
    boardMesh.castShadow = true;
    boardMesh.receiveShadow = true;
    scene.add(boardMesh);

    // Metallic Grid Dividers
    const barMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.28,
      metalness: 0.75,
    });
    for (const offset of [-CELL_SPACING * 0.5, CELL_SPACING * 0.5]) {
      const hBar = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.08, 0.09), barMat);
      hBar.position.set(0, 0.19, offset);
      hBar.castShadow = true;
      scene.add(hBar);

      const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.08, 5.0), barMat);
      vBar.position.set(offset, 0.19, 0);
      vBar.castShadow = true;
      scene.add(vBar);
    }

    // 9 Interactive Pads
    pads = [];
    const padGeo = new THREE.BoxGeometry(1.38, 0.06, 1.38);
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const padMat = new THREE.MeshStandardMaterial({
          color: 0x1e293b,
          roughness: 0.45,
          metalness: 0.2,
        });
        const padMesh = new THREE.Mesh(padGeo, padMat);
        padMesh.position.set((c - 1) * CELL_SPACING, 0.17, (r - 1) * CELL_SPACING);
        padMesh.receiveShadow = true;
        scene.add(padMesh);
        pads.push({ row: r, col: c, mesh: padMesh, enabled: true });
      }
    }

    // Camera toggle button
    const toolbar = document.createElement('div');
    toolbar.className = 'three-toolbar';
    const camBtn = document.createElement('button');
    camBtn.type = 'button';
    camBtn.className = 'three-cam-btn';
    camBtn.textContent = 'Top View';
    camBtn.addEventListener('click', () => {
      isTopView = !isTopView;
      camBtn.textContent = isTopView ? '3D Angle' : 'Top View';
      stage?.setCameraTarget(
        isTopView ? [0, 8.6, 0.9] : [0, 6.4, 6.8],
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

  function createXMesh(THREE) {
    const group = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.25,
      roughness: 0.24,
      metalness: 0.55,
    });
    const barGeo = new THREE.BoxGeometry(1.05, 0.2, 0.22);
    const b1 = new THREE.Mesh(barGeo, mat);
    b1.rotation.y = Math.PI / 4;
    b1.castShadow = true;
    const b2 = new THREE.Mesh(barGeo, mat);
    b2.rotation.y = -Math.PI / 4;
    b2.castShadow = true;
    group.add(b1, b2);
    return group;
  }

  function createOMesh(THREE) {
    const geo = new THREE.TorusGeometry(0.42, 0.13, 18, 36);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xf472b6,
      emissive: 0xdb2777,
      emissiveIntensity: 0.22,
      roughness: 0.24,
      metalness: 0.5,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = Math.PI / 2;
    mesh.castShadow = true;
    return mesh;
  }

  function syncBoard(board, { canPlay = false, winCells = [] } = {}) {
    if (!stage || !initialized || !Array.isArray(board)) return;
    const { THREE, scene, tweens } = stage;

    for (const pad of pads) {
      const occupied = Boolean(board[pad.row]?.[pad.col]);
      pad.enabled = canPlay && !occupied;
      if (!pad.enabled && hoveredPad === pad) {
        pad.mesh.material.emissive.setHex(0x000000);
      }
    }

    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const mark = board[r][c];
        const existing = pieceMeshes[r][c];

        if (!mark && existing) {
          scene.remove(existing);
          pieceMeshes[r][c] = null;
        } else if (mark && (!existing || existing.userData.mark !== mark)) {
          if (existing) scene.remove(existing);
          const mesh = mark === 'X' ? createXMesh(THREE) : createOMesh(THREE);
          mesh.userData.mark = mark;
          mesh.position.set((c - 1) * CELL_SPACING, 0.32, (r - 1) * CELL_SPACING);
          scene.add(mesh);
          pieceMeshes[r][c] = mesh;

          // Smooth drop-in bounce animation
          mesh.scale.setScalar(0.35);
          tweens.animate({
            from: 0,
            to: 1,
            duration: 380,
            ease: Easing.easeOutBounce,
            onUpdate: (t) => {
              mesh.position.y = 1.65 - t * 1.33;
              mesh.scale.setScalar(0.35 + t * 0.65);
            },
          });
        }
      }
    }

    // Winning line highlight
    if (winBarMesh) {
      scene.remove(winBarMesh);
      winBarMesh.geometry.dispose();
      winBarMesh.material.dispose();
      winBarMesh = null;
    }

    if (Array.isArray(winCells) && winCells.length >= 3) {
      const norm = winCells.map((c) => (Array.isArray(c) ? { row: c[0], col: c[1] } : c));
      const first = norm[0];
      const last = norm[norm.length - 1];
      const x1 = (first.col - 1) * CELL_SPACING;
      const z1 = (first.row - 1) * CELL_SPACING;
      const x2 = (last.col - 1) * CELL_SPACING;
      const z2 = (last.row - 1) * CELL_SPACING;
      const len = Math.hypot(x2 - x1, z2 - z1) + 0.8;
      const angle = Math.atan2(z2 - z1, x2 - x1);

      const barGeo = new THREE.BoxGeometry(len, 0.08, 0.14);
      const barMat = new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.9,
      });
      winBarMesh = new THREE.Mesh(barGeo, barMat);
      winBarMesh.position.set((x1 + x2) / 2, 0.52, (z1 + z2) / 2);
      winBarMesh.rotation.y = -angle;
      scene.add(winBarMesh);

      for (const cell of norm) {
        const pm = pieceMeshes[cell.row]?.[cell.col];
        if (pm) {
          tweens.animate({
            from: 0.32,
            to: 0.5,
            duration: 300,
            onUpdate: (y) => { pm.position.y = y; },
          });
        }
      }
    }
  }

  function start() {
    stage?.start();
  }

  function stop() {
    stage?.stop();
  }

  function dispose() {
    if (stage) {
      stage.dispose();
      stage = null;
    }
    pads = [];
    pieceMeshes = Array.from({ length: 3 }, () => Array(3).fill(null));
    winBarMesh = null;
    initialized = false;
    initializing = false;
  }

  return {
    init,
    syncBoard,
    start,
    stop,
    dispose,
    isReady: () => initialized,
  };
}
