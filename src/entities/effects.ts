// Juice: burst particles, floating score text, and screen-space snowfall.
import type { FloatText, Particle, Snowflake, Theme } from '../types';

export function spawnBurst(list: Particle[], x: number, y: number, colors: readonly string[], n = 14, speed = 160): void {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, s = speed * (0.3 + Math.random() * 0.7);
    list.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - speed * 0.4, life: 0, max: 0.5 + Math.random() * 0.4,
      color: colors[i % colors.length]!, size: 2 + Math.random() * 3, grav: 400 });
  }
}

// Chimney-hit sparkle: short gold rays shooting out of the chimney (as in the mockup).
export function spawnRays(list: Particle[], x: number, y: number, color: string, n = 5): void {
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (i - (n - 1) / 2) * 0.6;
    list.push({ ray: true, x, y, a, life: 0, max: 0.45, color });
  }
}

export function updateParticles(list: Particle[], dt: number): void {
  for (let i = list.length - 1; i >= 0; i--) {
    const p = list[i]!;
    p.life += dt;
    if (p.life >= p.max) { list.splice(i, 1); continue; }
    if (p.ray) continue;
    p.vy += p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt;
  }
}

export function drawParticles(ctx: CanvasRenderingContext2D, list: readonly Particle[]): void {
  ctx.lineCap = 'round';
  for (const p of list) {
    ctx.globalAlpha = 1 - p.life / p.max;
    if (p.ray) {
      const k = p.life / p.max, r0 = 10 + k * 18, r1 = r0 + 12 - k * 6;
      ctx.strokeStyle = p.color; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(p.x + Math.cos(p.a) * r0, p.y + Math.sin(p.a) * r0);
      ctx.lineTo(p.x + Math.cos(p.a) * r1, p.y + Math.sin(p.a) * r1); ctx.stroke();
      continue;
    }
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1; ctx.lineCap = 'butt';
}

// Floating score text: big number plus optional small caption ("PERFECT x2").
export function spawnText(list: FloatText[], x: number, y: number, text: string, color: string, size = 18, sub = ''): void {
  list.push({ x, y, text, color, size, sub, life: 0, max: 1.1 });
}

export function updateTexts(list: FloatText[], dt: number): void {
  for (let i = list.length - 1; i >= 0; i--) {
    const t = list[i]!;
    t.life += dt; t.y -= 40 * dt;
    if (t.life >= t.max) list.splice(i, 1);
  }
}

export function drawTexts(ctx: CanvasRenderingContext2D, list: readonly FloatText[], theme: Theme): void {
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const t of list) {
    const k = t.life / t.max;
    const pop = k < 0.15 ? 0.6 + (k / 0.15) * 0.5 : 1.1 - Math.min(0.1, (k - 0.15));
    ctx.globalAlpha = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1;
    ctx.font = `800 ${Math.round(t.size * pop)}px ${theme.fontTitle}`;
    ctx.lineWidth = 4; ctx.strokeStyle = theme.sky; ctx.strokeText(t.text, t.x, t.y);
    ctx.fillStyle = t.color; ctx.fillText(t.text, t.x, t.y);
    if (t.sub) {
      ctx.font = `800 13px ${theme.fontUi}`;
      ctx.lineWidth = 3; ctx.strokeText(t.sub, t.x, t.y + t.size * 0.62 + 4);
      ctx.fillStyle = theme.text; ctx.fillText(t.sub, t.x, t.y + t.size * 0.62 + 4);
    }
  }
  ctx.globalAlpha = 1;
}

// Screen-space snow (doesn't need world coordinates). Flakes drift with wind and scroll speed.
export function createSnow(n: number): Snowflake[] {
  const flakes: Snowflake[] = [];
  for (let i = 0; i < n; i++) flakes.push({ x: Math.random(), y: Math.random(), z: 0.3 + Math.random() * 0.7, ph: Math.random() * 6 });
  return flakes;
}

export function updateSnow(flakes: Snowflake[], dt: number, W: number, H: number, scroll: number, wind: number): void {
  for (const f of flakes) {
    f.y += (18 + 30 * f.z) * dt / H;
    f.x += ((-scroll * 0.35 + wind * 0.8) * f.z * dt + Math.sin(f.ph += dt) * 0.2) / W;
    if (f.y > 1) { f.y -= 1; f.x = Math.random(); }
    if (f.x < 0) f.x += 1; else if (f.x > 1) f.x -= 1;
  }
}

// Horizontal streaks that show wind strength/direction.
// top/H: view top (world y) and height; streak heights are laid out for a 390-tall view and stretched to fit.
export function drawWindStreaks(ctx: CanvasRenderingContext2D, W: number, top: number, H: number, time: number, wind: number,
  theme: Theme): void {
  const k = Math.min(1, Math.abs(wind) / 50);
  if (k < 0.1) return;
  ctx.strokeStyle = theme.windStreak; ctx.lineWidth = 2; ctx.lineCap = 'round';
  ctx.globalAlpha = k;
  for (let i = 0; i < 6; i++) {
    const speed = 240 * Math.sign(wind);
    const x = (((i * 173 + time * speed) % (W + 80)) + W + 80) % (W + 80) - 40;
    const y = top + (60 + ((i * 97) % 200)) * (H / 390);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 26 + i * 4, y); ctx.stroke();
  }
  ctx.globalAlpha = 1; ctx.lineCap = 'butt';
}

export function drawSnow(ctx: CanvasRenderingContext2D, flakes: readonly Snowflake[], W: number, top: number, H: number,
  theme: Theme): void {
  ctx.fillStyle = theme.snow;
  for (const f of flakes) {
    ctx.globalAlpha = 0.35 + f.z * 0.5;
    ctx.beginPath(); ctx.arc(f.x * W, top + f.y * H, 0.8 + f.z * 1.6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// Turbo speed lines: fast streaks rushing past (screen space). k fades them in/out (0..1).
export function drawSpeedLines(ctx: CanvasRenderingContext2D, W: number, top: number, H: number, time: number, k: number,
  theme: Theme): void {
  if (k <= 0) return;
  ctx.strokeStyle = theme.speedLine; ctx.lineCap = 'round';
  for (let i = 0; i < 14; i++) {
    const len = 50 + (i % 4) * 26;
    const span = W + len + 40;
    const x = W - ((((time * (900 + (i % 3) * 260) + i * 197) % span) + span) % span) + len;
    const y = top + (40 + ((i * 71) % 260)) * (H / 390);
    ctx.globalAlpha = k * (0.35 + (i % 3) * 0.2);
    ctx.lineWidth = 1.5 + (i % 2);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len, y); ctx.stroke();
  }
  ctx.globalAlpha = 1; ctx.lineCap = 'butt';
}
