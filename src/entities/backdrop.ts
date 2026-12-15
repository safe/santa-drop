// Parallax background: sky, stars, moon, and a per-level far layer (hills/mountains/skyline/dunes/aurora).
import { mulberry32 } from '../util';
import type { BackdropStyle, LevelData, Moon, Theme } from '../types';

interface BgStar { x: number; y: number; r: number; tw: number }
interface Tower { w: number; h: number; lit: number }
export interface Backdrop { stars: BgStar[]; towers: Tower[]; style: BackdropStyle }

export function createBackdrop(level: LevelData): Backdrop {
  const rng = mulberry32(level.seed + 7);
  const stars: BgStar[] = [];
  for (let i = 0; i < 60; i++) stars.push({ x: rng(), y: rng() * 0.6, r: 0.6 + rng() * 1.2, tw: rng() * 6 });
  const towers: Tower[] = [];
  for (let i = 0; i < 40; i++) towers.push({ w: 30 + rng() * 40, h: 60 + rng() * 120, lit: Math.floor(rng() * 1000) });
  return { stars, towers, style: level.backdrop };
}

// Repeating wavy silhouette at a parallax factor.
function ridge(ctx: CanvasRenderingContext2D, camX: number, W: number, groundY: number, factor: number, base: number, amp: number, freq: number,
  color: string, peaky: boolean): void {
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.moveTo(0, groundY);
  for (let sx = 0; sx <= W + 10; sx += 10) {
    const wx = (sx + camX * factor) * freq;
    let y = Math.sin(wx) * 0.6 + Math.sin(wx * 2.3 + 1.7) * 0.4;
    if (peaky) y = 1 - Math.abs(Math.sin(wx * 0.9)) * 1.8 + Math.sin(wx * 3.1) * 0.15;
    ctx.lineTo(sx, groundY - base - y * amp);
  }
  ctx.lineTo(W, groundY); ctx.closePath(); ctx.fill();
}

// moon: { x: fraction of width, y, r } so menus can place it clear of the UI.
export function drawBackdrop(ctx: CanvasRenderingContext2D, bd: Backdrop, camX: number, W: number, H: number, groundY: number, time: number,
  theme: Theme, moon: Moon = { x: 0.83, y: 112, r: 30 }): void {
  ctx.fillStyle = theme.sky; ctx.fillRect(0, 0, W, H);

  if (bd.style === 'aurora') {
    for (let i = 0; i < 2; i++) {
      ctx.fillStyle = theme.aurora[i]!;
      ctx.beginPath(); ctx.moveTo(0, 60 + i * 25);
      for (let sx = 0; sx <= W + 20; sx += 20) ctx.lineTo(sx, 50 + i * 25 + Math.sin(sx * 0.01 + time * 0.6 + i) * 18);
      for (let sx = W + 20; sx >= 0; sx -= 20) ctx.lineTo(sx, 90 + i * 30 + Math.sin(sx * 0.013 + time * 0.5 + i * 2) * 14);
      ctx.closePath(); ctx.fill();
    }
  }

  ctx.fillStyle = theme.star;
  for (const s of bd.stars) {
    ctx.globalAlpha = 0.55 + 0.3 * Math.sin(time * 2 + s.tw);
    ctx.beginPath(); ctx.arc(((s.x * W - camX * 0.02) % W + W) % W, s.y * H, s.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  // full moon with two craters (mockup style)
  const mx = W * moon.x, my = moon.y, mr = moon.r;
  ctx.fillStyle = theme.moon; ctx.beginPath(); ctx.arc(mx, my, mr, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = theme.moonCrater;
  ctx.beginPath(); ctx.arc(mx - mr * 0.33, my - mr * 0.27, mr * 0.18, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(mx + mr * 0.33, my + mr * 0.33, mr * 0.12, 0, Math.PI * 2); ctx.fill();

  switch (bd.style) {
    case 'mountains':
      ridge(ctx, camX, W, groundY, 0.08, 120, 90, 0.006, theme.hillFar, true);
      ridge(ctx, camX, W, groundY, 0.25, 48, 16, 0.006, theme.hill, false);
      break;
    case 'skyline': {
      ctx.fillStyle = theme.skyline;
      let sx = -((camX * 0.25) % 1600);
      for (let i = 0; sx < W; i = (i + 1) % bd.towers.length) {
        const t = bd.towers[i]!;
        ctx.fillStyle = theme.skyline; ctx.fillRect(sx, groundY - t.h, t.w, t.h);
        ctx.fillStyle = theme.skylineWindow;
        for (let wy = groundY - t.h + 8; wy < groundY - 10; wy += 14)
          for (let wx = sx + 5; wx < sx + t.w - 6; wx += 10) if ((wx * 7 + wy * 3 + t.lit) % 5 === 0) ctx.fillRect(wx, wy, 4, 6);
        sx += t.w + 6;
      }
      break;
    }
    case 'dunes':
      ridge(ctx, camX, W, groundY, 0.1, 50, 25, 0.005, theme.hillFar, false);
      ridge(ctx, camX, W, groundY, 0.25, 40, 16, 0.006, theme.hill, false);
      break;
    default:
      ridge(ctx, camX, W, groundY, 0.25, 48, 16, 0.006, theme.hill, false);
  }
}

// Snow (or sand) ground with a gentle wavy top edge that scrolls with the world.
export function drawGround(ctx: CanvasRenderingContext2D, camX: number, W: number, H: number, groundY: number, theme: Theme): void {
  ctx.fillStyle = theme.ground;
  ctx.beginPath(); ctx.moveTo(0, H);
  for (let sx = 0; sx <= W + 20; sx += 20) {
    const wx = (sx + camX) * 0.006;
    ctx.lineTo(sx, groundY - 4 + Math.sin(wx) * 3 + Math.sin(wx * 2.7) * 1.5);
  }
  ctx.lineTo(W + 20, H); ctx.closePath(); ctx.fill();
}
