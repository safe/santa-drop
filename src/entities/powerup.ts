// Power-ups: glowing gift-bubbles floating in the sky. Placement is pre-rolled from the level seed;
// the sleigh collects one by flying through it.
import { rand, roundRect, type Rng } from '../util';
import { topInRange } from './house';
import type { House, LevelData, PowerUp, PowerUpKind, Theme } from '../types';

export const POWERUP_R = 17;   // bubble radius (also the pickup radius)

export const POWERUP_KINDS: readonly PowerUpKind[] = ['nose', 'turbo', 'magnet', 'sack', 'cocoa'];

/** Weighted pick using the level's power-up weights. */
export function pickPowerUp(rng: Rng, level: LevelData): PowerUpKind {
  const total = POWERUP_KINDS.reduce((a, k) => a + level.powerUps[k], 0);
  let r = rng() * total;
  for (const k of POWERUP_KINDS) { r -= level.powerUps[k]; if (r < 0) return k; }
  return 'turbo';
}

/** Highest point the bubble may float at x so it never overlaps a building (with clearance). */
export function skyCeiling(houses: readonly House[], x: number, groundY: number): number {
  let top = groundY;
  for (const h of houses) {
    if (h.x > x + 60) break;
    top = Math.min(top, topInRange(h, x - 40, x + 40), h.chimTop);
  }
  return top;
}

/**
 * Pre-roll every pickup for a level: one roughly every `gap` seconds of play (at the level's base speed),
 * kinds weighted by level, heights kept clear of buildings.
 */
export function generatePowerUps(level: LevelData, rng: Rng, houses: readonly House[], length: number, startX: number,
  first: readonly [number, number], gap: readonly [number, number], minY: number, maxY: number, groundY: number): PowerUp[] {
  const list: PowerUp[] = [];
  let x = startX + level.speed * rand(rng, first[0], first[1]);
  while (x < length - 600) {
    const kind = pickPowerUp(rng, level);
    const ceil = skyCeiling(houses, x, groundY) - POWERUP_R - 28;
    const y = Math.min(rand(rng, minY, maxY), ceil);
    list.push({ x, y, kind, ph: rng() * 6, taken: false });
    x += level.speed * rand(rng, gap[0], gap[1]);
  }
  return list;
}

/** Colour used for the bubble rim, HUD and particles of each kind. */
export function powerUpColor(kind: PowerUpKind, theme: Theme): string {
  switch (kind) {
    case 'nose': return theme.nose;
    case 'turbo': return theme.gold;
    case 'magnet': return theme.magnet;
    case 'sack': return theme.pine;
    case 'cocoa': return theme.mug;
  }
}

const BOLT = new Path2D('M2 -10 L-6 2 L-1 2 L-3 10 L6 -3 L1 -3 Z');
const BOW = new Path2D('M0 0 q-8 -9 -9 -1 Z M0 0 q8 -9 9 -1 Z');

// Icon drawn inside the bubble, centred on (0, 0), roughly 20 units across.
export function drawPowerUpIcon(ctx: CanvasRenderingContext2D, kind: PowerUpKind, theme: Theme, time: number): void {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  switch (kind) {
    case 'nose': {
      // reindeer head with a big red nose
      ctx.strokeStyle = theme.reindeer; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-4, -4); ctx.lineTo(-8, -11); ctx.moveTo(-6, -8); ctx.lineTo(-10, -7);
      ctx.moveTo(3, -4); ctx.lineTo(7, -11); ctx.moveTo(5, -8); ctx.lineTo(9, -7); ctx.stroke();
      ctx.fillStyle = theme.reindeer; ctx.beginPath(); ctx.ellipse(0, 0, 7, 6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(0, 6, 5, 4, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = theme.noseGlow; ctx.beginPath(); ctx.arc(0, 8, 6 + Math.sin(time * 6) * 1, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = theme.nose; ctx.beginPath(); ctx.arc(0, 8, 3.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = theme.sky; ctx.beginPath(); ctx.arc(-3, -1, 1.2, 0, Math.PI * 2); ctx.arc(3, -1, 1.2, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'turbo':
      ctx.fillStyle = theme.gold; ctx.fill(BOLT);
      ctx.strokeStyle = theme.gold; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-12, -4); ctx.lineTo(-8, -4); ctx.moveTo(-13, 2); ctx.lineTo(-9, 2); ctx.stroke();
      break;
    case 'magnet':
      ctx.strokeStyle = theme.magnet; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(-6, -8); ctx.lineTo(-6, 1); ctx.arc(0, 1, 6, Math.PI, 0, true); ctx.lineTo(6, -8); ctx.stroke();
      ctx.fillStyle = theme.magnetTip; ctx.fillRect(-8.5, -11, 5, 4); ctx.fillRect(3.5, -11, 5, 4);
      break;
    case 'sack':
      ctx.fillStyle = theme.sack; ctx.beginPath(); ctx.arc(0, 2, 9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = theme.gold; ctx.fillRect(-3, -8, 6, 3);
      ctx.fillStyle = theme.red; roundRect(ctx, -4, -13, 8, 6, 1); ctx.fill();
      ctx.fillStyle = theme.text; ctx.font = `800 9px ${theme.fontUi}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('x3', 0, 4);
      break;
    case 'cocoa':
      ctx.fillStyle = theme.mug; roundRect(ctx, -8, -4, 13, 13, 3); ctx.fill();
      ctx.strokeStyle = theme.mug; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.arc(6, 2.5, 3.5, -Math.PI / 2, Math.PI / 2); ctx.stroke();
      ctx.fillStyle = theme.cocoa; ctx.fillRect(-6.5, -3, 10, 3);
      ctx.strokeStyle = theme.muted; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(-4, -7); ctx.quadraticCurveTo(-6, -10, -3, -13); ctx.moveTo(1, -7); ctx.quadraticCurveTo(-1, -10, 2, -13); ctx.stroke();
      break;
  }
  ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
}

// Glowing translucent bubble with a little gold bow on top, bobbing gently.
export function drawPowerUp(ctx: CanvasRenderingContext2D, p: PowerUp, time: number, theme: Theme): void {
  const y = p.y + Math.sin(time * 2.4 + p.ph) * 5;
  const pulse = 1 + Math.sin(time * 4 + p.ph) * 0.06;
  ctx.save(); ctx.translate(p.x, y);
  ctx.fillStyle = theme.bubbleGlow;
  ctx.beginPath(); ctx.arc(0, 0, POWERUP_R * 1.75 * pulse, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(0, 0, POWERUP_R * 1.35 * pulse, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = theme.sky; ctx.globalAlpha = 0.55;
  ctx.beginPath(); ctx.arc(0, 0, POWERUP_R, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = theme.bubble; ctx.fill();
  ctx.strokeStyle = powerUpColor(p.kind, theme); ctx.lineWidth = 2.5; ctx.stroke();
  ctx.strokeStyle = theme.bubbleEdge; ctx.lineWidth = 2; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(0, 0, POWERUP_R - 5, Math.PI * 1.1, Math.PI * 1.45); ctx.stroke(); // shine
  ctx.lineCap = 'butt';
  ctx.fillStyle = theme.ribbon; ctx.save(); ctx.translate(0, -POWERUP_R); ctx.fill(BOW); ctx.restore();
  drawPowerUpIcon(ctx, p.kind, theme, time);
  ctx.restore();
}
