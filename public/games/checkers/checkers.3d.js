import { createThreeStage } from '../../scripts/3d/stage.js';
import { createWoodTexture } from '../../scripts/3d/materials.js';
import { Easing } from '../../scripts/3d/tweens.js';

const SQ_SIZE = 0.95;

export function createCk3DController({ container, onSquareSelect, onFallback }) {
  let stage = null;
  let sqMeshes = [];
  let pieceGroupMap = new Map(); // `${r},${c}` -> { group, color, isKing }
  let targetRings = [];
  let initialized = false;
  let initializing = false;
  let flippedView = false;

  async function init() {
    if (initialized || initializing) return;
    initializing = true;

    stage = await createThreeStage({
      container,
      fov: 40,
      cameraPos: [0, 8.2, 7.6],
      lookAt: [0, 0, 0],
      background: 0x0b0a09,
      onPointerDown: (e) => {
        if (!stage) return;
        const hits = stage.pickObjects(sqMeshes.map((s) => s.mesh), e.clientX, e.clientY);
        if (!hits.length) return;
        const sq = sqMeshes.find((s) => s.mesh === hits[0].object);
        if (sq) onSquareSelect?.(sq.r, sq.c);
      },
      onFallback: () => {
        initializing = false;
        onFallback?.();
      },
    });

    if (!stage) return;
    const { THREE, scene } = stage;

    // Walnut outer frame
    const woodTex = createWoodTexture(THREE, { base: '#3d2516', grain: '#22130a' });
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(8.6, 0.42, 8.6),
      new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.55, metalness: 0.12 })
    );
    frame.position.y = -0.22;
    frame.receiveShadow = true;
    frame.castShadow = true;
    scene.add(frame);

    // 64 Board Squares
    sqMeshes = [];
    const sqGeo = new THREE.BoxGeometry(SQ_SIZE, 0.12, SQ_SIZE);
    const lightMat = new THREE.MeshStandardMaterial({ color: 0xe6d5b8, roughness: 0.65 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x4a3525, roughness: 0.58 });

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const dark = (r + c) % 2 === 1;
        const mesh = new THREE.Mesh(sqGeo, (dark ? darkMat : lightMat).clone());
        mesh.position.set((c - 3.5) * SQ_SIZE, 0, (r - 3.5) * SQ_SIZE);
        mesh.receiveShadow = true;
        scene.add(mesh);
        sqMeshes.push({ r, c, mesh });
      }
    }

    const toolbar = document.createElement('div');
    toolbar.className = 'three-toolbar';
    const camBtn = document.createElement('button');
    camBtn.type = 'button';
    camBtn.className = 'three-cam-btn';
    camBtn.textContent = 'Top View';
    camBtn.addEventListener('click', () => {
      flippedView = !flippedView;
      camBtn.textContent = flippedView ? '3D Angle' : 'Top View';
      stage?.setCameraTarget(
        flippedView ? [0, 10.6, 0.9] : [0, 8.2, 7.6],
        [0, 0, 0],
        450
      );
    });
    toolbar.appendChild(camBtn);
    container.appendChild(toolbar);

    initialized = true;
    initializing = false;
    stage.start();
  }

  function createCheckerPiece(THREE, color, isKing) {
    const group = new THREE.Group();
    const isRed = color === 'red';
    const mat = new THREE.MeshStandardMaterial({
      color: isRed ? 0xc0392b : 0x22252a,
      roughness: 0.28,
      metalness: 0.22,
    });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.37, 0.16, 26), mat);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    const ridge = new THREE.Mesh(
      new THREE.TorusGeometry(0.24, 0.035, 10, 24),
      new THREE.MeshStandardMaterial({ color: isRed ? 0xe74c3c : 0x3b4048, roughness: 0.35 })
    );
    ridge.rotation.x = Math.PI / 2;
    ridge.position.y = 0.08;
    group.add(ridge);

    if (isKing) {
      const crown = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.2, 0.09, 6),
        new THREE.MeshStandardMaterial({ color: 0xf1c40f, emissive: 0xb7950b, emissiveIntensity: 0.35, metalness: 0.75, roughness: 0.2 })
      );
      crown.position.y = 0.12;
      crown.castShadow = true;
      group.add(crown);
    }

    return group;
  }

  function syncBoard(board, { selectedPos = null, activeTargets = [] } = {}) {
    if (!stage || !initialized || !Array.isArray(board)) return;
    const { THREE, scene, tweens } = stage;

    // Clear old target rings
    for (const ring of targetRings) {
      scene.remove(ring);
      ring.geometry.dispose();
      ring.material.dispose();
    }
    targetRings = [];

    for (const move of activeTargets) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.2, 0.34, 24),
        new THREE.MeshBasicMaterial({
          color: move.isJump ? 0xf59e0b : 0x2ecc71,
          side: THREE.DoubleSide,
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set((move.toC - 3.5) * SQ_SIZE, 0.075, (move.toR - 3.5) * SQ_SIZE);
      scene.add(ring);
      targetRings.push(ring);
    }

    // Clear & rebuild pieces cleanly to stay 100% synced with authoritative state
    for (const entry of pieceGroupMap.values()) {
      scene.remove(entry.group);
    }
    pieceGroupMap.clear();

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const piece = board[r]?.[c];
        if (!piece) continue;
        const group = createCheckerPiece(THREE, piece.color, piece.isKing);
        const isSelected = selectedPos && selectedPos.r === r && selectedPos.c === c;
        const baseY = isSelected ? 0.28 : 0.14;
        group.position.set((c - 3.5) * SQ_SIZE, baseY, (r - 3.5) * SQ_SIZE);
        scene.add(group);
        pieceGroupMap.set(`${r},${c}`, { group, color: piece.color, isKing: piece.isKing });

        if (isSelected) {
          tweens.animate({
            from: 0.14,
            to: 0.28,
            duration: 180,
            ease: Easing.easeOutCubic,
            onUpdate: (y) => { group.position.y = y; },
          });
        }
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
      sqMeshes = [];
      pieceGroupMap.clear();
      targetRings = [];
      initialized = false;
      initializing = false;
    },
    isReady: () => initialized,
  };
}
