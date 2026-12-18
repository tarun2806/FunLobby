import { loadThree, isWebGLAvailable, getDeviceTier, isReducedMotion } from './three-loader.js';
import { createTweenManager, Easing } from './tweens.js';
import { disposeObject3D } from './materials.js';

export async function createThreeStage({
  container,
  fov = 42,
  cameraPos = [0, 8, 9],
  lookAt = [0, 0, 0],
  background = 0x16161a,
  enableOrbit = true,
  minDistance = 4.2,
  maxDistance = 18,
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
  renderer.toneMappingExposure = 1.1;
  renderer.shadowMap.enabled = tier !== 'low';
  renderer.shadowMap.type = THREE.PCFShadowMap;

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
  const camera = new THREE.PerspectiveCamera(fov, width / height, 0.1, 140);
  const currentLookAt = new THREE.Vector3(...lookAt);
  camera.position.set(...cameraPos);
  camera.lookAt(currentLookAt);
  renderer.setSize(width, height, false);

  const raycaster = new THREE.Raycaster();
  const pointerNDC = new THREE.Vector2();
  const tweens = createTweenManager();

  // Warm Studio 3-Point Lighting
  const hemi = new THREE.HemisphereLight(0xfaf7f2, 0x1c1917, 0.92);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xfff4e6, 1.5);
  keyLight.position.set(6, 12, 7);
  if (tier !== 'low') {
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = tier === 'high' ? 1024 : 512;
    keyLight.shadow.mapSize.height = tier === 'high' ? 1024 : 512;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 38;
    const d = 9;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
  }
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xf59e0b, 0.36);
  rimLight.position.set(-7, 5, -6);
  scene.add(rimLight);

  // Spherical Orbit + Shake State
  const spherical = new THREE.Spherical();
  const targetSpherical = new THREE.Spherical();
  const offsetVec = new THREE.Vector3();
  let isCameraTweening = false;
  let orbitDragging = false;
  let orbitLastX = 0;
  let orbitLastY = 0;
  let shakeAmp = 0;
  let shakeDecay = 0;

  function syncSphericalFromCamera() {
    offsetVec.copy(camera.position).sub(currentLookAt);
    spherical.setFromVector3(offsetVec);
    targetSpherical.copy(spherical);
  }
  syncSphericalFromCamera();

  function resize() {
    if (!container || disposed) return;
    const w = Math.max(260, container.clientWidth || 640);
    const h = Math.max(220, container.clientHeight || 420);
    camera.aspect = w / h;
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

  function setCameraTarget(nextPos, nextLookAt = lookAt, duration = 560) {
    const startPos = camera.position.clone();
    const endPos = new THREE.Vector3(...nextPos);
    const startLook = currentLookAt.clone();
    const endLook = new THREE.Vector3(...nextLookAt);

    if (isReducedMotion() || duration <= 0) {
      camera.position.copy(endPos);
      currentLookAt.copy(endLook);
      camera.lookAt(currentLookAt);
      syncSphericalFromCamera();
      return;
    }

    isCameraTweening = true;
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
      onComplete: () => {
        isCameraTweening = false;
        syncSphericalFromCamera();
      },
    });
  }

  function introFlyIn(fromPos, duration = 760) {
    if (isReducedMotion()) return;
    const endPos = camera.position.clone();
    camera.position.set(...fromPos);
    camera.lookAt(currentLookAt);
    setCameraTarget([endPos.x, endPos.y, endPos.z], [currentLookAt.x, currentLookAt.y, currentLookAt.z], duration);
  }

  function shake(intensity = 0.08, duration = 260) {
    if (isReducedMotion()) return;
    shakeAmp = Math.max(shakeAmp, intensity);
    shakeDecay = intensity / Math.max(1, duration / 16.6);
  }

  // Lightweight 3D Particle Bursts
  const activeBursts = [];
  const burstGeo = new THREE.SphereGeometry(0.055, 6, 6);

  function spawnBurst({ position = [0, 0.2, 0], color = 0xc85a32, count = 12, spread = 0.9, height = 0.9 } = {}) {
    if (isReducedMotion() || tier === 'low') return;
    const px = Array.isArray(position) ? position[0] : position.x;
    const py = Array.isArray(position) ? position[1] : position.y;
    const pz = Array.isArray(position) ? position[2] : position.z;

    for (let i = 0; i < count; i += 1) {
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95 });
      const mesh = new THREE.Mesh(burstGeo, mat);
      mesh.position.set(px, py, pz);
      scene.add(mesh);

      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const speed = (0.35 + Math.random() * 0.75) * spread;
      activeBursts.push({
        mesh,
        mat,
        vx: Math.cos(angle) * speed * 0.04,
        vy: (0.45 + Math.random() * 0.7) * height * 0.05,
        vz: Math.sin(angle) * speed * 0.04,
        life: 1,
      });
    }
  }

  function attachCameraPresets(presets = [], defaultIndex = 0) {
    if (!presets.length) return null;
    const existing = container.querySelector('.three-toolbar');
    if (existing) existing.remove();

    const toolbar = document.createElement('div');
    toolbar.className = 'three-toolbar';

    const buttons = presets.map((preset, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `three-cam-btn${idx === defaultIndex ? ' active' : ''}`;
      btn.textContent = preset.label;
      btn.addEventListener('click', () => {
        buttons.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        setCameraTarget(preset.pos, preset.lookAt || lookAt, 520);
      });
      toolbar.appendChild(btn);
      return btn;
    });

    container.appendChild(toolbar);
    return toolbar;
  }

  // Pointer & Orbit Handlers (Right-drag or Shift+drag orbits; wheel zooms)
  const handleMove = (e) => {
    if (orbitDragging && enableOrbit && !isCameraTweening) {
      const dx = e.clientX - orbitLastX;
      const dy = e.clientY - orbitLastY;
      orbitLastX = e.clientX;
      orbitLastY = e.clientY;
      targetSpherical.theta -= dx * 0.007;
      targetSpherical.phi = Math.max(0.14, Math.min(Math.PI / 2.25, targetSpherical.phi - dy * 0.006));
      return;
    }
    onPointerMove?.(e);
  };

  const handleDown = (e) => {
    if (enableOrbit && (e.button === 2 || e.shiftKey)) {
      orbitDragging = true;
      orbitLastX = e.clientX;
      orbitLastY = e.clientY;
      canvas.setPointerCapture?.(e.pointerId);
      return;
    }
    onPointerDown?.(e);
  };

  const handleUp = () => {
    orbitDragging = false;
  };

  const handleContextMenu = (e) => {
    if (enableOrbit) e.preventDefault();
  };

  const handleWheel = (e) => {
    if (!enableOrbit || isCameraTweening) return;
    if (Math.abs(e.deltaY) < 1) return;
    e.preventDefault();
    targetSpherical.radius = Math.max(
      minDistance,
      Math.min(maxDistance, targetSpherical.radius + e.deltaY * 0.008),
    );
  };

  canvas.addEventListener('pointermove', handleMove);
  canvas.addEventListener('pointerdown', handleDown);
  window.addEventListener('pointerup', handleUp);
  canvas.addEventListener('contextmenu', handleContextMenu);
  canvas.addEventListener('wheel', handleWheel, { passive: false });

  let rafId = null;
  let running = false;
  let disposed = false;

  function stepBursts() {
    for (let i = activeBursts.length - 1; i >= 0; i -= 1) {
      const p = activeBursts[i];
      p.mesh.position.x += p.vx;
      p.mesh.position.y += p.vy;
      p.mesh.position.z += p.vz;
      p.vy -= 0.0028;
      p.life -= 0.032;
      p.mat.opacity = Math.max(0, p.life);
      p.mesh.scale.setScalar(Math.max(0.1, p.life));
      if (p.life <= 0) {
        scene.remove(p.mesh);
        p.mat.dispose();
        activeBursts.splice(i, 1);
      }
    }
  }

  function loop(now) {
    if (!running || disposed) return;
    tweens.step(now);

    if (enableOrbit && !isCameraTweening) {
      spherical.theta += (targetSpherical.theta - spherical.theta) * 0.14;
      spherical.phi += (targetSpherical.phi - spherical.phi) * 0.14;
      spherical.radius += (targetSpherical.radius - spherical.radius) * 0.14;
      offsetVec.setFromSpherical(spherical);
      camera.position.copy(currentLookAt).add(offsetVec);
      camera.lookAt(currentLookAt);
    }

    if (shakeAmp > 0.001) {
      camera.position.x += (Math.random() - 0.5) * shakeAmp;
      camera.position.y += (Math.random() - 0.5) * shakeAmp;
      shakeAmp = Math.max(0, shakeAmp - shakeDecay);
    }

    stepBursts();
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
    window.removeEventListener('pointerup', handleUp);
    canvas.removeEventListener('contextmenu', handleContextMenu);
    canvas.removeEventListener('wheel', handleWheel);
    for (const b of activeBursts) {
      scene.remove(b.mesh);
      b.mat.dispose();
    }
    activeBursts.length = 0;
    burstGeo.dispose();
    disposeObject3D(scene);
    renderer.dispose();
    if (canvas.parentNode === container) {
      container.removeChild(canvas);
    }
    container.querySelector('.three-toolbar')?.remove();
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
    introFlyIn,
    shake,
    spawnBurst,
    attachCameraPresets,
    dispose,
  };
}
