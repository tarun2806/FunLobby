import { createThreeStage } from '../../scripts/3d/stage.js';
import { createWoodTexture } from '../../scripts/3d/materials.js';
import { Easing } from '../../scripts/3d/tweens.js';

const SQ_SIZE = 0.96;

export function createSc3DController({ container, onSquareSelect, onFallback }) {
  let stage = null;
  let sqMeshes = [];
  let pieceGroupMap = new Map();
  let highlightMeshes = [];
  let initialized = false;
  let initializing = false;
  let currentPerspective = 'w';
  let lastMoveKey = '';
  let lastPieceCount = 32;

  async function init() {
    if (initialized || initializing) return;
    initializing = true;

    stage = await createThreeStage({
      container,
      fov: 40,
      cameraPos: [0, 8.4, 8.0],
      lookAt: [0, 0, 0],
      background: 0x090d16,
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

    const woodTex = createWoodTexture(THREE, { base: '#332014', grain: '#1a0f08' });
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(8.6, 0.44, 8.6),
      new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.52, metalness: 0.14 })
    );
    frame.position.y = -0.24;
    frame.receiveShadow = true;
    frame.castShadow = true;
    scene.add(frame);

    sqMeshes = [];
    const sqGeo = new THREE.BoxGeometry(SQ_SIZE, 0.1, SQ_SIZE);
    const lightMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.55 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.55 });

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const isLight = (r + c) % 2 === 0;
        const mesh = new THREE.Mesh(sqGeo, (isLight ? lightMat : darkMat).clone());
        mesh.position.set((c - 3.5) * SQ_SIZE, 0, (r - 3.5) * SQ_SIZE);
        mesh.receiveShadow = true;
        scene.add(mesh);
        sqMeshes.push({ r, c, mesh });
      }
    }

    stage.attachCameraPresets([
      { label: '3D Arena', pos: [0, 7.6, 8.2] },
      { label: 'Player POV', pos: [0, 5.2, 9.6] },
      { label: 'Overhead', pos: [0, 10.8, 0.8] },
    ], 0);
    stage.introFlyIn([0, 12.2, 11.2], 720);

    initialized = true;
    initializing = false;
    stage.start();
  }

  function createChessPiece(THREE, type, color) {
    const group = new THREE.Group();
    const isWhite = color === 'w';
    const mat = new THREE.MeshStandardMaterial({
      color: isWhite ? 0xf1f5f9 : 0x1e293b,
      roughness: isWhite ? 0.28 : 0.34,
      metalness: isWhite ? 0.15 : 0.28,
    });

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.33, 0.12, 20), mat);
    base.position.y = 0.06;
    base.castShadow = true;
    group.add(base);

    if (type === 'p') {
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.23, 0.36, 18), mat);
      body.position.y = 0.3;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 14), mat);
      head.position.y = 0.54;
      body.castShadow = head.castShadow = true;
      group.add(body, head);
    } else if (type === 'r') {
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.24, 0.52, 18), mat);
      tower.position.y = 0.38;
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.22, 0.14, 8), mat);
      crown.position.y = 0.68;
      tower.castShadow = crown.castShadow = true;
      group.add(tower, crown);
    } else if (type === 'n') {
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 0.45, 16), mat);
      body.position.y = 0.34;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 0.34), mat);
      head.position.set(0, 0.62, isWhite ? -0.05 : 0.05);
      head.rotation.x = isWhite ? -0.25 : 0.25;
      body.castShadow = head.castShadow = true;
      group.add(body, head);
    } else if (type === 'b') {
      const body = new THREE.Mesh(new THREE.ConeGeometry(0.23, 0.62, 18), mat);
      body.position.y = 0.43;
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 12), mat);
      finial.position.y = 0.77;
      body.castShadow = finial.castShadow = true;
      group.add(body, finial);
    } else if (type === 'q') {
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.26, 0.68, 20), mat);
      body.position.y = 0.46;
      const crown = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.045, 10, 20), mat);
      crown.rotation.x = Math.PI / 2;
      crown.position.y = 0.82;
      const jewel = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 12), mat);
      jewel.position.y = 0.88;
      body.castShadow = crown.castShadow = jewel.castShadow = true;
      group.add(body, crown, jewel);
    } else if (type === 'k') {
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.27, 0.76, 20), mat);
      body.position.y = 0.5;
      const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.08), mat);
      crossV.position.y = 0.98;
      const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.07, 0.08), mat);
      crossH.position.y = 1.0;
      body.castShadow = crossV.castShadow = crossH.castShadow = true;
      group.add(body, crossV, crossH);
    }

    return group;
  }

  function syncBoard(board, {
    perspective = 'w',
    selectedSquare = null,
    legalTargets = [],
    lastMove = null,
    inCheckKing = null,
  } = {}) {
    if (!stage || !initialized || !Array.isArray(board)) return;
    const { THREE, scene, tweens } = stage;

    if (perspective !== currentPerspective) {
      currentPerspective = perspective;
      const zSign = currentPerspective === 'b' ? -1 : 1;
      stage.attachCameraPresets([
        { label: '3D Arena', pos: [0, 7.6, 8.2 * zSign] },
        { label: 'Player POV', pos: [0, 5.2, 9.6 * zSign] },
        { label: 'Overhead', pos: [0, 10.8, 0.8 * zSign] },
      ], 0);
      stage.setCameraTarget([0, 7.6, 8.2 * zSign], [0, 0, 0], 520);
    }

    for (const hm of highlightMeshes) {
      scene.remove(hm);
      hm.geometry.dispose();
      hm.material.dispose();
    }
    highlightMeshes = [];

    for (const t of legalTargets) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.16, 0.3, 22),
        new THREE.MeshBasicMaterial({ color: 0x10b981, side: THREE.DoubleSide })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set((t.c - 3.5) * SQ_SIZE, 0.06, (t.r - 3.5) * SQ_SIZE);
      scene.add(ring);
      highlightMeshes.push(ring);
    }

    if (lastMove) {
      for (const sq of [lastMove.from, lastMove.to]) {
        if (!sq) continue;
        const glow = new THREE.Mesh(
          new THREE.PlaneGeometry(SQ_SIZE * 0.92, SQ_SIZE * 0.92),
          new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.28, side: THREE.DoubleSide })
        );
        glow.rotation.x = -Math.PI / 2;
        glow.position.set((sq.c - 3.5) * SQ_SIZE, 0.055, (sq.r - 3.5) * SQ_SIZE);
        scene.add(glow);
        highlightMeshes.push(glow);
      }
    }

    if (inCheckKing) {
      const alert = new THREE.Mesh(
        new THREE.RingGeometry(0.32, 0.44, 24),
        new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide })
      );
      alert.rotation.x = -Math.PI / 2;
      alert.position.set((inCheckKing.c - 3.5) * SQ_SIZE, 0.065, (inCheckKing.r - 3.5) * SQ_SIZE);
      scene.add(alert);
      highlightMeshes.push(alert);
    }

    for (const grp of pieceGroupMap.values()) {
      scene.remove(grp);
    }
    pieceGroupMap.clear();

    let pieceCount = 0;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        if (board[r]?.[c]) pieceCount += 1;
      }
    }
    const moveKey = lastMove ? `${lastMove.from?.r},${lastMove.from?.c}->${lastMove.to?.r},${lastMove.to?.c}` : '';
    const isNewMove = Boolean(moveKey && moveKey !== lastMoveKey);
    const wasCapture = isNewMove && pieceCount < lastPieceCount;
    lastMoveKey = moveKey;
    lastPieceCount = pieceCount;

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const piece = board[r]?.[c];
        if (!piece) continue;
        const grp = createChessPiece(THREE, piece.type, piece.color);
        const isSel = selectedSquare && selectedSquare.r === r && selectedSquare.c === c;
        const isMovedTarget = isNewMove && lastMove.to?.r === r && lastMove.to?.c === c;
        const destX = (c - 3.5) * SQ_SIZE;
        const destZ = (r - 3.5) * SQ_SIZE;
        grp.position.set(destX, isSel ? 0.22 : 0.05, destZ);
        scene.add(grp);
        pieceGroupMap.set(`${r},${c}`, grp);

        if (isMovedTarget) {
          const fromX = (lastMove.from.c - 3.5) * SQ_SIZE;
          const fromZ = (lastMove.from.r - 3.5) * SQ_SIZE;
          grp.position.set(fromX, 0.05, fromZ);
          tweens.animate({
            from: 0,
            to: 1,
            duration: 280,
            ease: Easing.easeOutCubic,
            onUpdate: (t) => {
              grp.position.x = fromX + (destX - fromX) * t;
              grp.position.z = fromZ + (destZ - fromZ) * t;
              grp.position.y = 0.05 + Math.sin(t * Math.PI) * 0.52;
            },
          });
          if (wasCapture) {
            stage.spawnBurst({ position: [destX, 0.25, destZ], color: 0xc85a32, count: 14 });
            stage.shake(0.07, 200);
          }
        } else if (isSel) {
          tweens.animate({
            from: 0.05,
            to: 0.22,
            duration: 160,
            ease: Easing.easeOutCubic,
            onUpdate: (y) => { grp.position.y = y; },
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
      highlightMeshes = [];
      initialized = false;
      initializing = false;
    },
    isReady: () => initialized,
  };
}
