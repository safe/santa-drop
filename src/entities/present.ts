// Presents and coal lumps: ballistic projectiles.
import { roundRect } from '../util';
import type { Ballistic, Present, PresentKind, Theme } from '../types';

export const PRESENT_R = 8;     // collision half-size
export const GRAVITY = 620;     // units/s^2
/** Horizontal air drag (1/s): presents slow down after leaving the sleigh, so they trail behind it on screen. */
export const AIR_DRAG = 0.8;

export function createPresent(x: number, y: number, vx: number, vy: number, kind: PresentKind, color: string): Present {
  return { x, y, prevX: x, prevY: y, vx, vy, kind, color, rot: 0, vr: (Math.random() - 0.5) * 6, alive: true, boost: false, extra: false };
}

// One physics step; shared by the real projectiles and the Elf aim-guide prediction.
export function stepPresent(p: Ballistic, dt: number, wind: number): void {
  p.vy += GRAVITY * dt;
  p.vx += (wind - p.vx * AIR_DRAG) * dt;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
}

const COAL = new Path2D('M-8 2 L-5 -5 L2 -7 L8 -2 L7 6 L-2 8 Z');
const BOW = new Path2D('M0 -8 q-7 -7 -8 -1 Z M0 -8 q7 -7 8 -1 Z');

export function drawPresent(ctx: CanvasRenderingContext2D, x: number, y: number, rot: number, p: Present, theme: Theme): void {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  if (p.kind === 'coal') {
    ctx.fillStyle = theme.coal; ctx.fill(COAL);
    ctx.strokeStyle = theme.coalEdge; ctx.lineWidth = 1.5; ctx.lineJoin = 'round'; ctx.stroke(COAL);
    ctx.strokeStyle = theme.coalShine; ctx.beginPath(); ctx.moveTo(-3, -2); ctx.lineTo(1, -3); ctx.stroke();
  } else {
    ctx.fillStyle = p.color; roundRect(ctx, -8, -8, 16, 16, 2); ctx.fill();
    ctx.fillStyle = theme.ribbon; ctx.fillRect(-2, -8, 4, 16); ctx.fillRect(-8, -2, 16, 4);
    ctx.fill(BOW);
  }
  ctx.restore();
}
