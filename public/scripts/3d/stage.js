import { loadThree, isWebGLAvailable, getDeviceTier, isReducedMotion } from './three-loader.js';
import { createTweenManager, Easing } from './tweens.js';
import { disposeObject3D } from './materials.js';

export async function createThreeStage({
  container,
  fov = 42,
  cameraPos = [0, 8, 9],
  lookAt = [0, 0, 0],
  background = 0x090d1a,
  onFrame = null,
  onPointerMove = null,
  onPointerDown = null,
  onFallback = null,
} = {}) {
  if (!container || !isWebGLAvailable()) {
    onFallback?.();
    return null;
  }

  let THREE;
  try {
    THREE = await loadThree();
  } catch {
    onFallback?.();
    return null;
  }

  const tier = getDeviceTier();
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: tier !== 'low',
      alpha: true,
      powerPreference: 'high-performance',
    });
  } catch {
    onFallback?.();
    return null;
  }

  const dpr = Math.min(window.devicePixelRatio || 1, tier === 'low' ? 1.25 : 2);
  renderer.setPixelRatio(dpr);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = tier !== 'low';
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const canvas = renderer.domElement;
  canvas.className = 'three-canvas';
  container.innerHTML = '';
  container.appendChild(canvas);

  const scene = new THREE.Scene();
  if (background !== null) {
    scene.background = new THREE.Color(background);
  }

  const width = Math.max(280, container.clientWidth || 640);
  const height = Math.max(220, container.clientHeight || 420);
  const camera = new THREE.PerspectiveCamera(fov, width / height, 0.1, 120);
  const currentLookAt = new THREE.Vector3(...lookAt);
  camera.position.set(...cameraPos);
  camera.lookAt(currentLookAt);
  renderer.setSize(width, height, false);

  const raycaster = new THREE.Raycaster();
  const pointerNDC = new THREE.Vector2();
  const tweens = createTweenManager();

  // Default 3-point studio lighting
  const hemi = new THREE.HemisphereLight(0xdbeafe, 0x0f172a, 0.85);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xfff7ed, 1.45);
  keyLight.position.set(6, 12, 7);
  if (tier !== 'low') {
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = tier === 'high' ? 1024 : 512;
    keyLight.shadow.mapSize.height = tier === 'high' ? 1024 : 512;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 35;
    const d = 8;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
  }
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.45);
  rimLight.position.set(-7, 5, -6);
  scene.add(rimLight);

  function resize() {
    if (!container || disposed) return;
    const w = Math.max(260, container.clientWidth || 640);
    const h = Math.max(220, container.clientHeight || 420);
    camera.aspect = w / h;
    // Slight responsive pull-back on narrow portrait viewports
    camera.fov = w < 520 ? Math.min(58, fov + 10) : fov;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }

  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
  ro?.observe(container);

  function pickObjects(objects, clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return [];
    pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNDC, camera);
    return raycaster.intersectObjects(objects, true);
  }

  function setCameraTarget(nextPos, nextLookAt = lookAt, duration = 550) {
    const startPos = camera.position.clone();
    const endPos = new THREE.Vector3(...nextPos);
    const startLook = currentLookAt.clone();
    const endLook = new THREE.Vector3(...nextLookAt);

    if (isReducedMotion() || duration <= 0) {
      camera.position.copy(endPos);
      currentLookAt.copy(endLook);
      camera.lookAt(currentLookAt);
      return;
    }

    tweens.animate({
      from: 0,
      to: 1,
      duration,
      ease: Easing.easeOutCubic,
      onUpdate: (t) => {
        camera.position.lerpVectors(startPos, endPos, t);
        currentLookAt.lerpVectors(startLook, endLook, t);
        camera.lookAt(currentLookAt);
      },
    });
  }

  const handleMove = (e) => onPointerMove?.(e);
  const handleDown = (e) => onPointerDown?.(e);
  canvas.addEventListener('pointermove', handleMove);
  canvas.addEventListener('pointerdown', handleDown);

  let rafId = null;
  let running = false;
  let disposed = false;

  function loop(now) {
    if (!running || disposed) return;
    tweens.step(now);
    onFrame?.(now);
    renderer.render(scene, camera);
    rafId = requestAnimationFrame(loop);
  }

  function start() {
    if (running || disposed) return;
    running = true;
    resize();
    rafId = requestAnimationFrame(loop);
  }

  function stop() {
    running = false;
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    stop();
    tweens.clear();
    ro?.disconnect();
    canvas.removeEventListener('pointermove', handleMove);
    canvas.removeEventListener('pointerdown', handleDown);
    disposeObject3D(scene);
    renderer.dispose();
    if (canvas.parentNode === container) {
      container.removeChild(canvas);
    }
  }

  return {
    THREE,
    scene,
    camera,
    renderer,
    canvas,
    tier,
    tweens,
    keyLight,
    start,
    stop,
    resize,
    pickObjects,
    setCameraTarget,
    dispose,
  };
}
