// Presents and coal lumps: ballistic projectiles.
import { roundRect } from '../util.js';

export const PRESENT_R = 7;     // collision half-size
export const GRAVITY = 620;     // units/s^2

export function createPresent(x, y, vx, vy, kind, color) {
  return { x, y, prevX: x, prevY: y, vx, vy, kind, color, rot: 0, vr: (Math.random() - 0.5) * 6, alive: true };
}

// One physics step; shared by the real projectiles and the Elf aim-guide prediction.
export function stepPresent(p, dt, wind) {
  p.vy += GRAVITY * dt;
  p.vx += wind * dt;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
}

export function drawPresent(ctx, x, y, rot, p, theme) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  if (p.kind === 'coal') {
    ctx.fillStyle = theme.coal;
    ctx.beginPath(); ctx.moveTo(-7, 2); ctx.lineTo(-4, -6); ctx.lineTo(4, -7); ctx.lineTo(8, 0); ctx.lineTo(3, 7); ctx.lineTo(-5, 6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = theme.coalShine; ctx.fillRect(-2, -4, 3, 2);
  } else {
    ctx.fillStyle = p.color; roundRect(ctx, -7, -7, 14, 14, 2.5); ctx.fill();
    ctx.fillStyle = theme.ribbon; ctx.fillRect(-1.5, -7, 3, 14); ctx.fillRect(-7, -1.5, 14, 3);
    ctx.beginPath(); ctx.ellipse(-3, -8, 3, 2, -0.5, 0, Math.PI * 2); ctx.ellipse(3, -8, 3, 2, 0.5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}
