// Core gameplay: one Game instance = one run of one level (or the attract-mode demo behind menus).
// update(dt) is called at a fixed timestep; render(ctx, alpha) interpolates between the last two steps.
import { MODES, SCORING } from './levels.js';
import { themeFor } from './theme.js';
import { mulberry32, lerp, clamp } from './util.js';
import { createSleigh, drawSleigh } from './entities/sleigh.js';
import { generateHouses, drawHouse, drawDecor, roofY, topInRange } from './entities/house.js';
import { createPresent, stepPresent, drawPresent, PRESENT_R } from './entities/present.js';
import { spawnBurst, updateParticles, drawParticles, spawnText, updateTexts, drawTexts,
  createSnow, updateSnow, drawSnow } from './entities/effects.js';
import { createBackdrop, drawBackdrop, drawGround } from './entities/backdrop.js';
import { sfx } from './audio.js';

export const VIEW_H = 390;          // fixed logical height; width follows the screen aspect
export const GROUND_Y = 350;
const MIN_Y = 46, MAX_Y = GROUND_Y - 70;
const SLEIGH_SCREEN_X = 0.26;       // sleigh position as a fraction of view width
const DROP_COOLDOWN = 0.35;
const DROP_OFFSET = { x: -12, y: 12 };
const NIGHT_START_MIN = 22 * 60;    // 10:00 PM
const NIGHT_LENGTH_MIN = 8 * 60;    // ... until 6:00 AM

export class Game {
  constructor({ level, levelIndex = 0, mode = 'elf', input = null, demo = false, onEnd = null }) {
    this.level = level;
    this.levelIndex = levelIndex;
    this.modeKey = mode;
    this.mode = MODES[mode];
    this.input = input;
    this.demo = demo;
    this.onEnd = onEnd;
    this.theme = themeFor(level);
    this.W = 844;

    const duration = demo ? 100000 : level.duration;
    this.duration = duration;
    this.length = level.speed * Math.min(duration, 3000) + 1500;
    const gen = generateHouses(level, mulberry32(level.seed), this.length, GROUND_Y, this.mode.chimneyW, this.theme);
    this.houses = gen.houses;
    this.decor = gen.decor;
    this.backdrop = createBackdrop(level);

    this.sleigh = createSleigh(0, 130);
    this.presents = [];
    this.particles = [];
    this.texts = [];
    this.snow = createSnow(70);

    this.time = 0;
    this.score = 0;
    this.combo = 0;
    this.coal = false;
    this.cooldown = 0;
    this.wind = 0; this.windTarget = 0; this.windTimer = 2;
    this.shake = 0;
    this.ended = false; this.finished = false; this.endTimer = 0;
    this.rng = mulberry32(level.seed ^ 0x9e37);
    this.stats = { dropped: 0, chimneys: 0, perfects: 0, roofs: 0, misses: 0, coal: 0, penalties: 0, bestCombo: 0 };
  }

  resize(W) { this.W = W; }

  get nightFrac() { return clamp(this.time / this.duration, 0, 1); }

  clockText() {
    const m = Math.floor(NIGHT_START_MIN + this.nightFrac * NIGHT_LENGTH_MIN);
    const h24 = Math.floor(m / 60) % 24, mm = Math.floor((m % 60) / 10) * 10;
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return `${h12}:${String(mm).padStart(2, '0')} ${h24 < 12 ? 'AM' : 'PM'}`;
  }

  comboMult() { return clamp(this.combo, 1, SCORING.comboCap); }

  toggleCoal() {
    if (this.ended) return;
    this.coal = !this.coal;
    sfx.coalToggle();
  }

  // ---------------------------------------------------------------- update
  update(dt) {
    this.time += dt;
    const s = this.sleigh, L = this.level;
    s.prevX = s.x; s.prevY = s.y;
    for (const p of this.presents) { p.prevX = p.x; p.prevY = p.y; }

    // altitude: relative drag + keys move a target; the sleigh eases toward it (smoothing)
    if (this.demo) {
      s.targetY = 120 + Math.sin(this.time * 0.7) * 35;
    } else if (this.input && !this.ended) {
      s.targetY += this.input.consumeDrag() * 1.35 + this.input.axis * 260 * dt;
    }
    s.targetY = clamp(s.targetY, MIN_Y, MAX_Y);
    const ny = s.y + (s.targetY - s.y) * (1 - Math.exp(-12 * dt));
    s.vy = (ny - s.y) / dt;
    s.y = ny;
    s.x += L.speed * dt;

    // tall buildings: the sleigh hops over them (bonk!)
    s.bonkTimer -= dt;
    let top = Infinity;
    for (const h of this.houses) {
      if (h.x > s.x + 90) break;
      if (h.x + h.w < s.x - 60) continue;
      top = Math.min(top, topInRange(h, s.x - 34, s.x + 78));
    }
    if (s.y + 16 > top) {
      s.y = top - 16; s.targetY = Math.min(s.targetY, s.y);
      if (s.bonkTimer <= 0 && !this.demo) {
        s.bonkTimer = 0.8; this.shake = Math.max(this.shake, 0.5); sfx.bonk();
        spawnText(this.texts, s.x + 40, s.y - 30, 'Bonk!', this.theme.muted, 16);
      }
    }

    // wind gusts (Santa mode only)
    if (this.mode.wind && !this.demo) {
      this.windTimer -= dt;
      if (this.windTimer <= 0) {
        this.windTarget = (this.rng() * 2 - 1) * L.wind;
        this.windTimer = 2 + this.rng() * 3;
      }
      this.wind += (this.windTarget - this.wind) * Math.min(1, dt * 1.5);
    }

    // dropping
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (this.input && !this.demo) {
      const n = this.input.consumeDrops();
      if (n > 0 && this.cooldown <= 0 && !this.ended) this.drop();
    }

    // projectiles
    for (const p of this.presents) {
      p.rot += p.vr * dt;
      stepPresent(p, dt, this.wind);
      this.collide(p);
    }
    this.presents = this.presents.filter((p) => p.alive);

    updateParticles(this.particles, dt);
    updateTexts(this.texts, dt);
    updateSnow(this.snow, dt, this.W, VIEW_H, L.speed, this.wind);
    this.shake = Math.max(0, this.shake - dt * 2.5);

    // night clock -> dawn ends the level once all presents have landed
    if (!this.demo && !this.ended && this.time >= this.duration) {
      this.ended = true;
      spawnText(this.texts, s.x + this.W * 0.2, 150, 'Dawn!', this.theme.gold, 34);
    }
    if (this.ended && !this.finished && this.presents.length === 0) {
      this.endTimer += dt;
      if (this.endTimer > 1.4) {
        this.finished = true;
        if (this.onEnd) this.onEnd(this.result());
      }
    }
  }

  drop() {
    const s = this.sleigh;
    this.cooldown = DROP_COOLDOWN;
    const kind = this.coal ? 'coal' : 'present';
    const color = this.theme.presents[this.stats.dropped % this.theme.presents.length];
    this.presents.push(createPresent(s.x + DROP_OFFSET.x, s.y + DROP_OFFSET.y, this.level.speed, clamp(s.vy * 0.5, -150, 150), kind, color));
    this.stats.dropped++;
    sfx.drop();
  }

  // Swept collision against chimney openings, chimney sides, roofs, then ground.
  collide(p) {
    const r = PRESENT_R;
    for (const h of this.houses) {
      if (h.x - 30 > p.x) break;
      if (h.x + h.w + 30 < p.x) continue;
      const dx = Math.abs(p.x - h.chimX), half = h.chimW / 2;
      if (p.prevY + r <= h.chimTop + 1 && p.y + r >= h.chimTop && dx <= half + r * 0.6) {
        return this.land(p, h, dx <= half - r ? 'perfect' : 'chimney');
      }
      if (dx < half + r && p.y + r > h.chimTop && p.y - r < h.chimBase) return this.land(p, h, 'roof');
      if (p.y + r >= roofY(h, p.x)) return this.land(p, h, 'roof');
    }
    if (p.y + r >= GROUND_Y) this.land(p, null, 'ground');
  }

  // Scoring rules for a landed present/coal.
  land(p, h, type) {
    p.alive = false;
    const T = this.theme, st = this.stats, pen = this.mode.penalties;
    const tx = p.x, ty = (h ? Math.min(p.y, h.chimTop) : p.y) - 22;
    const text = (t, c, size) => spawnText(this.texts, tx, ty, t, c, size);
    const add = (pts) => { this.score = Math.max(0, this.score + pts); };
    const penalty = (pts, label) => {
      st.penalties++;
      if (pen) { add(pts); this.combo = 0; text(`${label} ${pts}`, T.bad, 18); sfx.penalty(); this.shake = Math.max(this.shake, 0.6); }
      else { text(label, T.muted, 16); sfx.roof(); }
      spawnBurst(this.particles, p.x, p.y, [T.muted, T.snow], 8, 90);
    };

    if (type === 'ground') {
      st.misses++; this.combo = 0;
      text('Miss', T.neutral, 16); sfx.miss();
      spawnBurst(this.particles, p.x, GROUND_Y - 2, [T.snow, T.snowShade], 10, 110);
      return;
    }
    if (h.kind === 'awake') return penalty(SCORING.awakePenalty, 'Woke them!');

    if (type === 'roof') {
      st.roofs++; this.combo = 0;
      add(SCORING.roof); text(`+${SCORING.roof}`, T.muted, 16); sfx.roof();
      spawnBurst(this.particles, p.x, p.y, [T.snow, p.kind === 'coal' ? T.coal : p.color], 10, 120);
      this.shake = Math.max(this.shake, 0.15);
      return;
    }

    // chimney / perfect
    if (h.delivered) { text('Already got one!', T.muted, 14); return; }
    const naughty = h.kind === 'naughty', coal = p.kind === 'coal';
    if (naughty && !coal) return penalty(SCORING.naughtyPenalty, 'Naughty list!');
    if (!naughty && coal) return penalty(SCORING.coalPenalty, 'Coal?!');

    this.combo++;
    st.bestCombo = Math.max(st.bestCombo, this.combo);
    const mult = this.comboMult();
    const base = (type === 'perfect' ? SCORING.perfect : SCORING.chimney) + (coal ? SCORING.coalBonus : 0);
    const pts = base * mult;
    add(pts);
    h.delivered = true;
    st.chimneys++;
    if (type === 'perfect') st.perfects++;
    if (coal) st.coal++;
    const label = (type === 'perfect' ? 'Perfect! ' : '') + `+${pts}` + (mult > 1 ? ` x${mult}` : '');
    text(label, T.gold, type === 'perfect' ? 22 : 19);
    (type === 'perfect' ? sfx.perfect : sfx.chimney)(mult);
    spawnBurst(this.particles, h.chimX, h.chimTop, [T.gold, T.red, T.snow, T.pine], type === 'perfect' ? 26 : 16, 180);
    this.shake = Math.max(this.shake, type === 'perfect' ? 0.35 : 0.2);
  }

  result() {
    const stars = this.level.stars.filter((t) => this.score >= t).length;
    return { levelIndex: this.levelIndex, score: this.score, stars, stats: { ...this.stats }, mode: this.modeKey };
  }

  // Predict where a present dropped right now would land (Elf aim guide). Returns dot list.
  predict() {
    const s = this.sleigh;
    const p = { x: s.x + DROP_OFFSET.x, y: s.y + DROP_OFFSET.y, vx: this.level.speed, vy: clamp(s.vy * 0.5, -150, 150) };
    const dots = [];
    const dt = 1 / 60;
    for (let i = 0; i < 240; i++) {
      stepPresent(p, dt, 0);
      if (i % 3 === 0) dots.push({ x: p.x, y: p.y });
      let hit = p.y + PRESENT_R >= GROUND_Y;
      for (const h of this.houses) {
        if (h.x - 30 > p.x) break;
        if (h.x + h.w + 30 < p.x) continue;
        if (p.y + PRESENT_R >= roofY(h, p.x) || (Math.abs(p.x - h.chimX) < h.chimW / 2 + PRESENT_R && p.y + PRESENT_R >= h.chimTop)) hit = true;
      }
      if (hit) return { dots, land: { x: p.x, y: p.y } };
    }
    return { dots, land: null };
  }

  // ---------------------------------------------------------------- render
  render(ctx, alpha) {
    const T = this.theme, W = this.W, s = this.sleigh;
    const sx = lerp(s.prevX, s.x, alpha), sy = lerp(s.prevY, s.y, alpha);
    const camX = sx - W * SLEIGH_SCREEN_X;
    const shk = this.shake * this.shake * 10;
    const ox = (Math.random() - 0.5) * shk, oy = (Math.random() - 0.5) * shk;

    ctx.save();
    ctx.translate(ox, oy);
    drawBackdrop(ctx, this.backdrop, camX, W, VIEW_H, GROUND_Y, this.time, T);
    drawGround(ctx, W, VIEW_H + 20, GROUND_Y, T);

    ctx.save();
    ctx.translate(-camX, 0);
    for (const d of this.decor) if (d.x > camX - 40 && d.x < camX + W + 40) drawDecor(ctx, d, GROUND_Y, T);
    for (const h of this.houses) {
      if (h.x > camX + W + 40) break;
      if (h.x + h.w + 40 > camX) drawHouse(ctx, h, T, this.time, this.mode.aimGuide && !this.demo);
    }

    if (this.mode.aimGuide && !this.demo && !this.ended) {
      const { dots, land } = this.predict();
      ctx.fillStyle = T.aim;
      for (const d of dots) { ctx.beginPath(); ctx.arc(d.x, d.y, 1.8, 0, Math.PI * 2); ctx.fill(); }
      if (land) {
        ctx.strokeStyle = T.aimTarget; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(land.x, land.y, 8, 0, Math.PI * 2); ctx.stroke();
      }
    }

    for (const p of this.presents) drawPresent(ctx, lerp(p.prevX, p.x, alpha), lerp(p.prevY, p.y, alpha), p.rot, p, T);
    drawSleigh(ctx, sx, sy, clamp(s.vy * 0.0012, -0.22, 0.22), this.time, T);
    // coal-mode cue: a small coal lump riding in the sleigh
    if (this.coal && !this.demo) drawPresent(ctx, sx + 8, sy - 12, 0, { kind: 'coal' }, T);
    drawParticles(ctx, this.particles);
    drawTexts(ctx, this.texts, T);
    ctx.restore();

    drawSnow(ctx, this.snow, W, VIEW_H, T);
    // dawn: warm the sky over the last stretch of the night
    const dawn = clamp((this.nightFrac - 0.8) / 0.2, 0, 1);
    if (dawn > 0 && !this.demo) { ctx.fillStyle = `rgba(255, 201, 74, ${dawn * 0.12})`; ctx.fillRect(0, 0, W, VIEW_H); }
    ctx.restore();
  }
}
