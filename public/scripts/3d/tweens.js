import { isReducedMotion } from './three-loader.js';

export const Easing = {
  easeOutCubic: (t) => 1 - Math.pow(1 - t, 3),
  easeOutBounce: (t) => {
    const n1 = 7.5625;
    const d1 = 2.75;
    if (t < 1 / d1) return n1 * t * t;
    if (t < 2 / d1) return n1 * (t -= 1.5 / d1) * t + 0.75;
    if (t < 2.5 / d1) return n1 * (t -= 2.25 / d1) * t + 0.9375;
    return n1 * (t -= 2.625 / d1) * t + 0.984375;
  },
  easeInOutQuad: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
};

export function createTweenManager() {
  const active = new Set();

  function animate({ from = 0, to = 1, duration = 350, ease = Easing.easeOutCubic, onUpdate, onComplete }) {
    if (isReducedMotion() || duration <= 0) {
      onUpdate?.(to);
      onComplete?.();
      return () => {};
    }

    const tween = {
      from,
      to,
      duration,
      ease,
      startTime: performance.now(),
      onUpdate,
      onComplete,
      cancelled: false,
    };
    active.add(tween);
    return () => {
      tween.cancelled = true;
      active.delete(tween);
    };
  }

  function step(now = performance.now()) {
    for (const tw of Array.from(active)) {
      if (tw.cancelled) {
        active.delete(tw);
        continue;
      }
      const elapsed = now - tw.startTime;
      const t = Math.min(1, Math.max(0, elapsed / tw.duration));
      const v = tw.from + (tw.to - tw.from) * tw.ease(t);
      tw.onUpdate?.(v);
      if (t >= 1) {
        active.delete(tw);
        tw.onComplete?.();
      }
    }
  }

  function clear() {
    for (const tw of active) tw.cancelled = true;
    active.clear();
  }

  return { animate, step, clear };
}
