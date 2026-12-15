// Parallax background: sky, stars, moon, and a per-level far layer (hills/mountains/skyline/dunes/aurora).
import { mulberry32 } from '../util.js';

export function createBackdrop(level) {
  const rng = mulberry32(level.seed + 7);
  const stars = [];
  for (let i = 0; i < 60; i++) stars.push({ x: rng(), y: rng() * 0.6, r: 0.6 + rng() * 1.2, tw: rng() * 6 });
  const towers = [];
  for (let i = 0; i < 40; i++) towers.push({ w: 30 + rng() * 40, h: 60 + rng() * 120, lit: Math.floor(rng() * 1000) });
  return { stars, towers, style: level.backdrop };
}

// Repeating wavy silhouette at a parallax factor.
function ridge(ctx, camX, W, groundY, factor, base, amp, freq, color, peaky) {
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

export function drawBackdrop(ctx, bd, camX, W, H, groundY, time, theme) {
  ctx.fillStyle = theme.sky; ctx.fillRect(0, 0, W, H);

  if (bd.style === 'aurora') {
    for (let i = 0; i < 2; i++) {
      ctx.fillStyle = theme.aurora[i];
      ctx.beginPath(); ctx.moveTo(0, 60 + i * 25);
      for (let sx = 0; sx <= W + 20; sx += 20) ctx.lineTo(sx, 50 + i * 25 + Math.sin(sx * 0.01 + time * 0.6 + i) * 18);
      for (let sx = W + 20; sx >= 0; sx -= 20) ctx.lineTo(sx, 90 + i * 30 + Math.sin(sx * 0.013 + time * 0.5 + i * 2) * 14);
      ctx.closePath(); ctx.fill();
    }
  }

  ctx.fillStyle = theme.skyStar;
  for (const s of bd.stars) {
    ctx.globalAlpha = 0.5 + 0.5 * Math.sin(time * 2 + s.tw);
    ctx.fillRect(((s.x * W - camX * 0.02) % W + W) % W, s.y * H, s.r, s.r);
  }
  ctx.globalAlpha = 1;

  // moon
  const mx = W * 0.8, my = 66;
  ctx.fillStyle = theme.moonGlow; ctx.beginPath(); ctx.arc(mx, my, 52, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = theme.moon; ctx.beginPath(); ctx.arc(mx, my, 30, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = theme.sky; ctx.beginPath(); ctx.arc(mx + 12, my - 8, 26, 0, Math.PI * 2); ctx.fill();

  switch (bd.style) {
    case 'mountains':
      ridge(ctx, camX, W, groundY, 0.08, 120, 90, 0.006, theme.hillFar, true);
      ridge(ctx, camX, W, groundY, 0.2, 40, 30, 0.012, theme.hill, false);
      break;
    case 'skyline': {
      ctx.fillStyle = theme.skyline;
      let sx = -((camX * 0.25) % 1600);
      for (let i = 0; sx < W; i = (i + 1) % bd.towers.length) {
        const t = bd.towers[i];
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
      ridge(ctx, camX, W, groundY, 0.25, 20, 18, 0.009, theme.hill, false);
      break;
    default:
      ridge(ctx, camX, W, groundY, 0.1, 70, 30, 0.007, theme.hillFar, false);
      ridge(ctx, camX, W, groundY, 0.25, 30, 22, 0.011, theme.hill, false);
  }
}

export function drawGround(ctx, W, H, groundY, theme) {
  ctx.fillStyle = theme.ground; ctx.fillRect(0, groundY, W, H - groundY);
  ctx.fillStyle = theme.groundEdge; ctx.fillRect(0, groundY, W, 3);
}
