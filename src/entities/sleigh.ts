// Santa's sleigh + reindeer team, built from the approved mockup's SVG path data (via Path2D).
// Local coordinates come straight from the mockup (sleigh body spans roughly x -14..94, y -55..36);
// the game draws it scaled by SLEIGH_SCALE around (x, y) = sleigh body anchor.
import type { Sleigh, Theme } from '../types';

export const SLEIGH_SCALE = 0.62;

const P = (d: string): Path2D => new Path2D(d);
const SHAPES = {
  body: P('M-8 -20 H6 V0 H70 Q88 0 86 14 Q84 26 66 26 H8 Q-8 26 -8 10 Z'),
  runner: P('M-14 34 H78 q12 0 16 -10'),
  sackTie: P('M6 -19 L14 -19 L12 -14 L8 -14 Z'),
  hat: P('M33 -33 L28 -50 L51 -33 Z'),
  beard: P('M34 -26 Q43 -12 52 -26'),
  reins: P('M60 2 Q120 -8 150 -18 Q170 -24 190 -30'),
  // reindeer (local to each deer)
  deerNeck: P('M8 -3 L16 -13 L20 -10 L13 2 Z'),
  antlers: P('M18 -17 l-4 -8 M18 -17 l3 -9 M15 -22 l-4 -1'),
};
interface DeerPos { x: number; y: number }
const DEER: readonly DeerPos[] = [{ x: 100, y: -10 }, { x: 144, y: -20 }, { x: 188, y: -30 }];

export function createSleigh(x: number, y: number): Sleigh {
  return { x, y, prevX: x, prevY: y, targetY: y, vy: 0, bonkTimer: 0 };
}

function drawDeer(ctx: CanvasRenderingContext2D, d: DeerPos, time: number, i: number, theme: Theme, lead: boolean): void {
  ctx.save(); ctx.translate(d.x, d.y + Math.sin(time * 8 + i) * 1.5);
  ctx.fillStyle = theme.reindeer; ctx.strokeStyle = theme.reindeer;
  ctx.beginPath(); ctx.ellipse(0, 0, 14, 7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fill(SHAPES.deerNeck);
  ctx.beginPath(); ctx.ellipse(21, -14, 6, 4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.lineCap = 'round';
  ctx.lineWidth = 2; ctx.stroke(SHAPES.antlers);
  // galloping legs
  const g = Math.sin(time * 14 + i * 1.3) * 3;
  ctx.lineWidth = 3; ctx.beginPath();
  ctx.moveTo(-9, 4); ctx.lineTo(-17 + g, 11);
  ctx.moveTo(-4, 5); ctx.lineTo(-7 - g, 14);
  ctx.moveTo(6, 5); ctx.lineTo(12 + g, 13);
  ctx.moveTo(10, 4); ctx.lineTo(19 - g, 9);
  ctx.stroke(); ctx.lineCap = 'butt';
  if (lead) { // glowing red nose on the lead reindeer
    ctx.fillStyle = theme.goldGlow; ctx.beginPath(); ctx.arc(27, -14, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = theme.nose; ctx.beginPath(); ctx.arc(27, -14, 2.6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

export function drawSleigh(ctx: CanvasRenderingContext2D, x: number, y: number, tilt: number, time: number, theme: Theme): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt - 0.07);
  ctx.scale(SLEIGH_SCALE, SLEIGH_SCALE);

  ctx.strokeStyle = theme.reindeer; ctx.lineWidth = 2;
  ctx.stroke(SHAPES.reins);
  DEER.forEach((d, i) => drawDeer(ctx, d, time, i, theme, i === DEER.length - 1));

  ctx.fillStyle = theme.red; ctx.fill(SHAPES.body);
  ctx.strokeStyle = theme.gold; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.stroke(SHAPES.runner); ctx.lineCap = 'butt';
  // sack
  ctx.fillStyle = theme.sack; ctx.beginPath(); ctx.arc(10, -6, 13, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = theme.gold; ctx.fill(SHAPES.sackTie);
  // Santa
  ctx.fillStyle = theme.red; ctx.beginPath(); ctx.arc(40, -12, 14, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = theme.skin; ctx.beginPath(); ctx.arc(42, -29, 9, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = theme.red; ctx.fill(SHAPES.hat);
  ctx.fillStyle = theme.beard; ctx.beginPath(); ctx.arc(27, -51, 4, 0, Math.PI * 2); ctx.fill();
  ctx.fill(SHAPES.beard);
  ctx.restore();
}

// World-space offset (relative to sleigh anchor) where presents leave the sack.
export const DROP_POINT = { x: 30 * SLEIGH_SCALE, y: 28 * SLEIGH_SCALE };
// Horizontal extent used to keep the sleigh above buildings.
export const HULL = { left: -14 * SLEIGH_SCALE, right: 210 * SLEIGH_SCALE, bottom: 36 * SLEIGH_SCALE };
