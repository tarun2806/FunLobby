import { createThreeStage } from '../../scripts/3d/stage.js';
import { createWoodTexture, createFeltTexture } from '../../scripts/3d/materials.js';

const TABLE_WIDTH = 1040;
const TABLE_HEIGHT = 560;
const RAIL = 48;
const BALL_RADIUS = 13.5;
const SCALE = 100; // 100px = 1.0 world unit

const BALL_COLORS = {
  0: '#f8fafc',
  1: '#eab308',
  2: '#2563eb',
  3: '#dc2626',
  4: '#7e22ce',
  5: '#ea580c',
  6: '#16a34a',
  7: '#991b1b',
  8: '#0f172a',
  9: '#eab308',
  10: '#2563eb',
  11: '#dc2626',
  12: '#7e22ce',
  13: '#ea580c',
  14: '#16a34a',
  15: '#991b1b',
};

const POCKETS = [
  { x: RAIL + 4, y: RAIL + 4 },
  { x: TABLE_WIDTH / 2, y: RAIL - 2 },
  { x: TABLE_WIDTH - RAIL - 4, y: RAIL + 4 },
  { x: RAIL + 4, y: TABLE_HEIGHT - RAIL - 4 },
  { x: TABLE_WIDTH / 2, y: TABLE_HEIGHT - RAIL + 2 },
  { x: TABLE_WIDTH - RAIL - 4, y: TABLE_HEIGHT - RAIL - 4 },
];

function toWorldX(px) {
  return (px - TABLE_WIDTH / 2) / SCALE;
}

function toWorldZ(py) {
  return (py - TABLE_HEIGHT / 2) / SCALE;
}

export function createPool3DController({ container, onAimMove, onTableDown, onTableUp, onFallback }) {
  let stage = null;
  let feltPlane = null;
  let ballMeshes = new Map();
  let cueStickGroup = null;
  let aimLine = null;
  let deflectLine = null;
  let ghostRing = null;
  let initialized = false;
  let initializing = false;
  const pocketedSet = new Set();
  const disposables = { textures: [], geometries: [], materials: [] };
  let windowUpHandler = null;

  function trackGeo(g) { disposables.geometries.push(g); return g; }
  function trackMat(m) { disposables.materials.push(m); return m; }
  function trackTex(t) { disposables.textures.push(t); return t; }

  function makeBallTexture(THREE, id) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');

    if (id === 0) {
      ctx.fillStyle = '#fafaf9';
      ctx.fillRect(0, 0, 256, 128);
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(128, 64, 8, 0, Math.PI * 2);
      ctx.fill();
    } else if (id >= 9) {
      ctx.fillStyle = '#fafaf9';
      ctx.fillRect(0, 0, 256, 128);
      ctx.fillStyle = BALL_COLORS[id];
      ctx.fillRect(0, 32, 256, 64);
    } else {
      ctx.fillStyle = BALL_COLORS[id];
      ctx.fillRect(0, 0, 256, 128);
    }

    if (id > 0) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(128, 64, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.22)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 28px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(id), 128, 66);
    }

    const tex = trackTex(new THREE.CanvasTexture(canvas));
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function pointerToTableCoords(clientX, clientY) {
    if (!stage || !feltPlane) return null;
    const hits = stage.pickObjects([feltPlane], clientX, clientY);
    if (!hits.length) return null;
    const pt = hits[0].point;
    return {
      x: pt.x * SCALE + TABLE_WIDTH / 2,
      y: pt.z * SCALE + TABLE_HEIGHT / 2,
    };
  }

  async function init() {
    if (initialized || initializing) return;
    initializing = true;

    stage = await createThreeStage({
      container,
      fov: 40,
      cameraPos: [0, 6.9, 0.15],
      lookAt: [0, 0, 0],
      background: 0x0c1c14,
      onPointerMove: (e) => {
        const pt = pointerToTableCoords(e.clientX, e.clientY);
        if (pt) onAimMove?.(pt, e);
      },
      onPointerDown: (e) => {
        const pt = pointerToTableCoords(e.clientX, e.clientY);
        if (pt) onTableDown?.(pt, e);
      },
      onFallback: () => {
        initializing = false;
        onFallback?.();
      },
    });

    if (!stage) return;
    const { THREE, scene } = stage;

    windowUpHandler = (e) => {
      const pt = pointerToTableCoords(e.clientX, e.clientY);
      onTableUp?.(pt, e);
    };
    window.addEventListener('pointerup', windowUpHandler);
    window.addEventListener('pointercancel', windowUpHandler);

    const tableW = TABLE_WIDTH / SCALE;
    const tableD = TABLE_HEIGHT / SCALE;
    const railW = RAIL / SCALE;
    const innerW = tableW - 2 * railW;
    const innerD = tableD - 2 * railW;
    const r = BALL_RADIUS / SCALE;

    // Felt surface
    const feltTex = trackTex(createFeltTexture(THREE, { base: '#0d5c36', speck: '#073b22' }));
    feltTex.repeat.set(4, 2);
    feltPlane = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(innerW, innerD)),
      trackMat(new THREE.MeshStandardMaterial({ map: feltTex, roughness: 0.85 }))
    );
    feltPlane.rotation.x = -Math.PI / 2;
    feltPlane.receiveShadow = true;
    scene.add(feltPlane);

    // Mahogany rails (4 sides)
    const woodTex = trackTex(createWoodTexture(THREE, { base: '#4a230e', grain: '#281105' }));
    const railMat = trackMat(new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.42, metalness: 0.12 }));
    const railH = 0.28;

    const topRail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(tableW, railH, railW)), railMat);
    topRail.position.set(0, railH / 2 - 0.05, -(innerD + railW) / 2);
    const botRail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(tableW, railH, railW)), railMat);
    botRail.position.set(0, railH / 2 - 0.05, (innerD + railW) / 2);
    const leftRail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(railW, railH, innerD)), railMat);
    leftRail.position.set(-(innerW + railW) / 2, railH / 2 - 0.05, 0);
    const rightRail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(railW, railH, innerD)), railMat);
    rightRail.position.set((innerW + railW) / 2, railH / 2 - 0.05, 0);
    topRail.castShadow = botRail.castShadow = leftRail.castShadow = rightRail.castShadow = true;
    scene.add(topRail, botRail, leftRail, rightRail);

    // Brass diamond sights
    const sightMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.85, roughness: 0.2 }));
    const sightGeo = trackGeo(new THREE.CylinderGeometry(0.032, 0.032, 0.02, 12));
    for (const frac of [0.125, 0.25, 0.375, 0.625, 0.75, 0.875]) {
      const sx = -innerW / 2 + innerW * frac;
      for (const sz of [-(innerD + railW) / 2, (innerD + railW) / 2]) {
        const s = new THREE.Mesh(sightGeo, sightMat);
        s.position.set(sx, railH - 0.04, sz);
        scene.add(s);
      }
    }

    // 6 Pockets
    const pocketMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x05080c }));
    const pocketGeo = trackGeo(new THREE.CircleGeometry(0.23, 24));
    for (const pk of POCKETS) {
      const m = new THREE.Mesh(pocketGeo, pocketMat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(toWorldX(pk.x), 0.015, toWorldZ(pk.y));
      scene.add(m);
    }

    // 16 Ball Meshes
    const ballGeo = trackGeo(new THREE.SphereGeometry(r, 24, 18));
    for (let id = 0; id <= 15; id++) {
      const mat = trackMat(new THREE.MeshStandardMaterial({
        map: makeBallTexture(THREE, id),
        roughness: 0.16,
        metalness: 0.08,
      }));
      const mesh = new THREE.Mesh(ballGeo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.position.y = r;
      scene.add(mesh);
      ballMeshes.set(id, mesh);
    }

    // 3D Cue Stick
    cueStickGroup = new THREE.Group();
    const shaft = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.018, 0.032, 2.8, 12)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0xeab676, roughness: 0.35 }))
    );
    shaft.rotation.z = Math.PI / 2;
    shaft.position.x = -1.6;
    const butt = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.032, 0.042, 1.1, 12)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0x1e1b18, roughness: 0.45 }))
    );
    butt.rotation.z = Math.PI / 2;
    butt.position.x = -3.55;
    cueStickGroup.add(shaft, butt);
    cueStickGroup.position.y = r + 0.04;
    scene.add(cueStickGroup);

    // Aim guide line + Ghost ball ring
    const lineGeo = trackGeo(new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0.04, 0),
      new THREE.Vector3(2, 0.04, 0),
    ]));
    aimLine = new THREE.Line(
      lineGeo,
      trackMat(new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 0.14, gapSize: 0.1, transparent: true, opacity: 0.7 }))
    );
    scene.add(aimLine);

    ghostRing = new THREE.Mesh(
      trackGeo(new THREE.RingGeometry(r * 0.85, r * 1.05, 24)),
      trackMat(new THREE.MeshBasicMaterial({ color: 0x10b981, side: THREE.DoubleSide }))
    );
    ghostRing.rotation.x = -Math.PI / 2;
    ghostRing.position.y = 0.03;
    scene.add(ghostRing);

    const deflectGeo = trackGeo(new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0.04, 0),
      new THREE.Vector3(1, 0.04, 0),
    ]));
    deflectLine = new THREE.Line(
      deflectGeo,
      trackMat(new THREE.LineBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.9 }))
    );
    deflectLine.visible = false;
    scene.add(deflectLine);

    stage.attachCameraPresets([
      { label: 'Top View', pos: [0, 6.9, 0.15] },
      { label: 'Cinematic', pos: [0, 4.4, 4.8] },
      { label: 'Player POV', pos: [-4.4, 2.8, 3.6] },
    ], 0);
    stage.introFlyIn([0, 8.2, 2.0], 520);

    initialized = true;
    initializing = false;
    stage.start();
  }

  function syncBalls(balls, { canAim = false, aimAngle = 0, pullback = 0.25 } = {}) {
    if (!stage || !initialized || !Array.isArray(balls)) return;
    const r = BALL_RADIUS / SCALE;

    let cue = null;
    for (const b of balls) {
      if (b.id === 0) cue = b;
      const mesh = ballMeshes.get(b.id);
      if (!mesh) continue;
      if (b.pocketed && !pocketedSet.has(b.id)) {
        pocketedSet.add(b.id);
        if (b.id !== 0) {
          stage.spawnBurst({ position: [toWorldX(b.x), r + 0.1, toWorldZ(b.y)], color: 0xf59e0b, count: 14 });
          stage.shake(0.055, 180);
        }
      } else if (!b.pocketed && pocketedSet.has(b.id)) {
        pocketedSet.delete(b.id);
      }
      mesh.visible = !b.pocketed;
      if (!b.pocketed) {
        mesh.position.set(toWorldX(b.x), r, toWorldZ(b.y));
      }
    }

    const showAim = canAim && cue && !cue.pocketed;
    if (cueStickGroup) {
      cueStickGroup.visible = Boolean(showAim);
      if (showAim) {
        cueStickGroup.position.set(toWorldX(cue.x), r + 0.05, toWorldZ(cue.y));
        cueStickGroup.rotation.y = -aimAngle;
        cueStickGroup.children[0].position.x = -(1.6 + pullback);
        cueStickGroup.children[1].position.x = -(3.55 + pullback);
      }
    }

    if (aimLine && ghostRing) {
      aimLine.visible = Boolean(showAim);
      ghostRing.visible = Boolean(showAim);
      if (deflectLine) deflectLine.visible = false;
      if (showAim) {
        const dx = Math.cos(aimAngle);
        const dz = Math.sin(aimAngle);
        let closestT = 1200;
        let hitBall = null;
        if (dx > 0.0001) closestT = Math.min(closestT, (TABLE_WIDTH - RAIL - BALL_RADIUS - cue.x) / dx);
        if (dx < -0.0001) closestT = Math.min(closestT, (RAIL + BALL_RADIUS - cue.x) / dx);
        if (dz > 0.0001) closestT = Math.min(closestT, (TABLE_HEIGHT - RAIL - BALL_RADIUS - cue.y) / dz);
        if (dz < -0.0001) closestT = Math.min(closestT, (RAIL + BALL_RADIUS - cue.y) / dz);

        const minDist = BALL_RADIUS * 2;
        for (const b of balls) {
          if (b.id === 0 || b.pocketed) continue;
          const ocX = cue.x - b.x;
          const ocY = cue.y - b.y;
          const bCoef = ocX * dx + ocY * dz;
          const cCoef = ocX * ocX + ocY * ocY - minDist * minDist;
          const disc = bCoef * bCoef - cCoef;
          if (disc >= 0) {
            const t = -bCoef - Math.sqrt(disc);
            if (t > 0 && t < closestT) {
              closestT = t;
              hitBall = b;
            }
          }
        }

        const endPxX = cue.x + dx * closestT;
        const endPxY = cue.y + dz * closestT;
        const cx = toWorldX(cue.x);
        const cz = toWorldZ(cue.y);
        const ex = toWorldX(endPxX);
        const ez = toWorldZ(endPxY);

        const posAttr = aimLine.geometry.getAttribute('position');
        posAttr.setXYZ(0, cx, 0.04, cz);
        posAttr.setXYZ(1, ex, 0.04, ez);
        posAttr.needsUpdate = true;
        aimLine.computeLineDistances();
        ghostRing.position.set(ex, 0.03, ez);
        ghostRing.material.color.setHex(hitBall ? 0x10b981 : 0xe2e8f0);

        if (hitBall && deflectLine) {
          const nx = (hitBall.x - endPxX) / minDist;
          const nz = (hitBall.y - endPxY) / minDist;
          const bx = toWorldX(hitBall.x);
          const bz = toWorldZ(hitBall.y);
          const dAttr = deflectLine.geometry.getAttribute('position');
          dAttr.setXYZ(0, bx, 0.04, bz);
          dAttr.setXYZ(1, toWorldX(hitBall.x + nx * 72), 0.04, toWorldZ(hitBall.y + nz * 72));
          dAttr.needsUpdate = true;
          deflectLine.visible = true;
        }
      }
    }
  }

  return {
    init,
    syncBalls,
    start: () => stage?.start(),
    stop: () => stage?.stop(),
    dispose: () => {
      if (windowUpHandler) {
        window.removeEventListener('pointerup', windowUpHandler);
        window.removeEventListener('pointercancel', windowUpHandler);
        windowUpHandler = null;
      }
      for (const tex of disposables.textures) tex?.dispose?.();
      for (const geo of disposables.geometries) geo?.dispose?.();
      for (const mat of disposables.materials) mat?.dispose?.();
      disposables.textures.length = 0;
      disposables.geometries.length = 0;
      disposables.materials.length = 0;

      stage?.dispose();
      stage = null;
      feltPlane = null;
      ballMeshes.clear();
      pocketedSet.clear();
      cueStickGroup = null;
      aimLine = null;
      deflectLine = null;
      ghostRing = null;
      initialized = false;
      initializing = false;
    },
    isReady: () => initialized,
  };
}
