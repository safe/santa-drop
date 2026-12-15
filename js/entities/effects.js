// Juice: burst particles, floating score text, and screen-space snowfall.

export function spawnBurst(list, x, y, colors, n = 14, speed = 160) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, s = speed * (0.3 + Math.random() * 0.7);
    list.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - speed * 0.4, life: 0, max: 0.5 + Math.random() * 0.4,
      color: colors[i % colors.length], size: 2 + Math.random() * 3, grav: 400 });
  }
}

export function updateParticles(list, dt) {
  for (let i = list.length - 1; i >= 0; i--) {
    const p = list[i];
    p.life += dt;
    if (p.life >= p.max) { list.splice(i, 1); continue; }
    p.vy += p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt;
  }
}

export function drawParticles(ctx, list) {
  for (const p of list) {
    ctx.globalAlpha = 1 - p.life / p.max;
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;
}

export function spawnText(list, x, y, text, color, size = 18) {
  list.push({ x, y, text, color, size, life: 0, max: 1.1 });
}

export function updateTexts(list, dt) {
  for (let i = list.length - 1; i >= 0; i--) {
    const t = list[i];
    t.life += dt; t.y -= 40 * dt;
    if (t.life >= t.max) list.splice(i, 1);
  }
}

export function drawTexts(ctx, list, theme) {
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const t of list) {
    const k = t.life / t.max;
    const pop = k < 0.15 ? 0.6 + (k / 0.15) * 0.5 : 1.1 - Math.min(0.1, (k - 0.15));
    ctx.globalAlpha = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1;
    ctx.font = `800 ${Math.round(t.size * pop)}px ${theme.fontTitle}`;
    ctx.lineWidth = 4; ctx.strokeStyle = theme.sky; ctx.strokeText(t.text, t.x, t.y);
    ctx.fillStyle = t.color; ctx.fillText(t.text, t.x, t.y);
  }
  ctx.globalAlpha = 1;
}

// Screen-space snow (doesn't need world coordinates). Flakes drift with wind and scroll speed.
export function createSnow(n) {
  const flakes = [];
  for (let i = 0; i < n; i++) flakes.push({ x: Math.random(), y: Math.random(), z: 0.3 + Math.random() * 0.7, ph: Math.random() * 6 });
  return flakes;
}

export function updateSnow(flakes, dt, W, H, scroll, wind) {
  for (const f of flakes) {
    f.y += (18 + 30 * f.z) * dt / H;
    f.x += ((-scroll * 0.35 + wind * 0.8) * f.z * dt + Math.sin(f.ph += dt) * 0.2) / W;
    if (f.y > 1) { f.y -= 1; f.x = Math.random(); }
    if (f.x < 0) f.x += 1; else if (f.x > 1) f.x -= 1;
  }
}

export function drawSnow(ctx, flakes, W, H, theme) {
  ctx.fillStyle = theme.snow;
  for (const f of flakes) {
    ctx.globalAlpha = 0.35 + f.z * 0.5;
    ctx.beginPath(); ctx.arc(f.x * W, f.y * H, 0.8 + f.z * 1.6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}
