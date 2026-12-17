import { $ } from './dom.js';

const canvas = $('confetti-canvas');
const ctx = canvas.getContext('2d');
let pieces = [];
let rafId = null;

export function launchConfetti(primaryColor = '#38bdf8') {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;

  const colors = [primaryColor, '#a855f7', '#facc15', '#fb923c', '#34d399', '#fff'];
  pieces = Array.from({ length: 130 }, () => ({
    x: Math.random() * canvas.width,
    y: Math.random() * -canvas.height * 0.3,
    r: Math.random() * 7 + 3,
    color: colors[Math.floor(Math.random() * colors.length)],
    tilt: Math.random() * 20 - 10,
    tiltAngle: 0,
    tiltSpeed: Math.random() * 0.07 + 0.03,
    speed: Math.random() * 3 + 1.5,
  }));
  rafId = requestAnimationFrame(drawConfetti);
}

function drawConfetti() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  let alive = false;
  pieces.forEach((p) => {
    p.tiltAngle += p.tiltSpeed;
    p.y += p.speed;
    p.tilt = Math.sin(p.tiltAngle) * 15;
    if (p.y < canvas.height + 20) alive = true;
    ctx.beginPath();
    ctx.lineWidth = p.r;
    ctx.strokeStyle = p.color;
    ctx.moveTo(p.x + p.tilt + p.r / 2, p.y);
    ctx.lineTo(p.x + p.tilt, p.y + p.tilt + p.r / 2);
    ctx.stroke();
  });
  if (alive) rafId = requestAnimationFrame(drawConfetti);
  else stopConfetti();
}

export function stopConfetti() {
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  pieces = [];
}

window.addEventListener('resize', () => {
  if (rafId) {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }
});
