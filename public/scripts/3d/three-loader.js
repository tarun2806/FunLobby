let threePromise = null;

export function isReducedMotion() {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

export function isWebGLAvailable() {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
      (canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
    );
  } catch {
    return false;
  }
}

export function getDeviceTier() {
  const w = window.innerWidth || 1280;
  const mem = navigator.deviceMemory || 8;
  const cores = navigator.hardwareConcurrency || 4;
  if (w < 640 || mem <= 2 || cores <= 2) return 'low';
  if (w < 1024 || mem <= 4) return 'medium';
  return 'high';
}

export async function loadThree() {
  if (!threePromise) {
    threePromise = import('../../vendor/three.module.js');
  }
  return threePromise;
}
