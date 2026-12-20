// Sky hazards: small bird flocks flying left, and planes with blinking lights crossing high
// (announced by a chevron at the right screen edge).
import { rand, roundRect, type Rng } from '../util';
import type { Flock, Plane, Theme } from '../types';

export const BIRD_R = 7;          // bird hit radius
export const PLANE_W = 84, PLANE_H = 20;

/** A loose V of 3-5 birds entering at world x (they fly left at `speed` units/s). */
export function createFlock(rng: Rng, x: number, y: number, speed: number): Flock {
  const n = 3 + Math.floor(rng() * 3);
  const birds = [];
  for (let i = 0; i < n; i++) {
    const row = Math.ceil(i / 2), side = i % 2 ? -1 : 1;
    birds.push({ x: x + row * 20 + rand(rng, -3, 3), y: y + (i ? side * row * 13 : 0) + rand(rng, -3, 3), vx: -speed, vy: 0, ph: rng() * 6 });
  }
  return { birds, hit: false };
}

export function updateFlock(f: Flock, dt: number, time: number): void {
  for (const b of f.birds) { b.x += b.vx * dt; b.y += (b.vy + Math.sin(time * 3 + b.ph) * 10) * dt; }
}

/** Scatter a flock after it bumps the sleigh. */
export function scatterFlock(f: Flock, rng: Rng): void {
  f.hit = true;
  for (const b of f.birds) { b.vy = rand(rng, -140, -50); b.vx *= 1.4; }
}

export function createPlane(x: number, y: number, speed: number, warn: number): Plane {
  return { x, y, vx: -speed, warn, hit: false, live: false };
}

export function drawFlock(ctx: CanvasRenderingContext2D, f: Flock, time: number, theme: Theme): void {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const b of f.birds) {
    const flap = Math.sin(time * 14 + b.ph * 3);
    ctx.save(); ctx.translate(b.x, b.y);
    // far wing, body, near wing (facing left)
    ctx.fillStyle = theme.birdWing;
    ctx.beginPath(); ctx.moveTo(-1, -1); ctx.lineTo(5, -1 - 9 * flap); ctx.lineTo(8, -1); ctx.closePath(); ctx.fill();
    ctx.fillStyle = theme.bird;
    ctx.beginPath(); ctx.ellipse(0, 0, 8, 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(-7, -2, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(12, -3); ctx.lineTo(11, 3); ctx.closePath(); ctx.fill(); // tail
    ctx.fillStyle = theme.beak;
    ctx.beginPath(); ctx.moveTo(-10, -3); ctx.lineTo(-14, -1.5); ctx.lineTo(-10, -0.5); ctx.closePath(); ctx.fill();
    ctx.fillStyle = theme.sky; ctx.beginPath(); ctx.arc(-7.6, -2.8, 0.9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = theme.bird;
    ctx.beginPath(); ctx.moveTo(-3, 0); ctx.lineTo(2, -2 - 11 * flap); ctx.lineTo(5, 0); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
}

// Flat side-view airliner flying left, with window row and blinking nav/strobe lights.
export function drawPlane(ctx: CanvasRenderingContext2D, p: Plane, time: number, theme: Theme): void {
  const w = PLANE_W, h = PLANE_H;
  ctx.save(); ctx.translate(p.x, p.y);
  ctx.fillStyle = theme.birdWing;
  ctx.beginPath(); ctx.moveTo(w * 0.62, -h * 0.3); ctx.lineTo(w * 0.92, -h * 1.25); ctx.lineTo(w, -h * 1.25); ctx.lineTo(w * 0.94, -h * 0.2); ctx.closePath(); ctx.fill(); // tail fin
  ctx.fillStyle = theme.plane;
  ctx.beginPath();
  ctx.moveTo(-w * 0.5, 0); ctx.quadraticCurveTo(-w * 0.5, -h * 0.5, -w * 0.32, -h * 0.5);
  ctx.lineTo(w * 0.9, -h * 0.5); ctx.lineTo(w, -h * 0.1); ctx.lineTo(w * 0.86, h * 0.5); ctx.lineTo(-w * 0.32, h * 0.5);
  ctx.quadraticCurveTo(-w * 0.5, h * 0.5, -w * 0.5, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = theme.birdWing;   // wing
  ctx.beginPath(); ctx.moveTo(w * 0.05, h * 0.15); ctx.lineTo(w * 0.45, h * 0.15); ctx.lineTo(w * 0.6, h * 0.95); ctx.lineTo(w * 0.48, h * 0.95); ctx.closePath(); ctx.fill();
  ctx.fillStyle = theme.planeWindow;
  roundRect(ctx, -w * 0.44, -h * 0.28, 8, 6, 2); ctx.fill(); // cockpit
  for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.arc(-w * 0.22 + i * 8, -h * 0.12, 1.8, 0, Math.PI * 2); ctx.fill(); }
  // blinking lights: red (wing), green (tail), white strobe
  const blink = Math.sin(time * 9) > 0.2;
  const strobe = (time * 1.6) % 1 < 0.12;
  const light = (x: number, y: number, c: string, on: boolean): void => {
    if (!on) return;
    ctx.fillStyle = c; ctx.globalAlpha = 0.35; ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(x, y, 2.6, 0, Math.PI * 2); ctx.fill();
  };
  light(w * 0.6, h * 0.95, theme.planeLightL, blink);
  light(w * 0.96, -h * 1.25, theme.planeLightR, !blink);
  light(w * 0.2, h * 0.5, theme.text, strobe);
  ctx.restore();
}

/** Blinking warning chevron at the right screen edge (screen space), pointing at the incoming plane's height. */
export function drawPlaneWarning(ctx: CanvasRenderingContext2D, W: number, y: number, warn: number, time: number, theme: Theme): void {
  // soft halo so the badge pops against busy skies
  ctx.fillStyle = theme.goldGlow; ctx.beginPath(); ctx.arc(W - 34, y, 26 + Math.sin(time * 14) * 3, 0, Math.PI * 2); ctx.fill();
  const x = W - 34, blink = Math.sin(time * 14) < -0.2 ? 0.45 : 1;
  ctx.save(); ctx.translate(x, y);
  ctx.globalAlpha = Math.min(1, (1.5 - warn) * 3 + 0.4) * blink;
  ctx.fillStyle = theme.warn;
  roundRect(ctx, -20, -16, 40, 32, 16); ctx.fill();
  ctx.strokeStyle = theme.text; ctx.lineWidth = 3.5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(-1, -8); ctx.lineTo(-9, 0); ctx.lineTo(-1, 8); ctx.moveTo(9, -8); ctx.lineTo(1, 0); ctx.lineTo(9, 8); ctx.stroke();
  ctx.restore();
}
