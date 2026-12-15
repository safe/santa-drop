// Core gameplay: one Game instance = one run of one level (or the attract-mode demo behind menus).
// update(dt) is called at a fixed timestep; render(ctx, alpha) interpolates between the last two steps.
import { MODES, SCORING } from './levels';
import { themeFor } from './theme';
import { mulberry32, lerp, clamp, type Rng } from './util';
import { createSleigh, drawSleigh, DROP_POINT, SLEIGH_SCALE } from './entities/sleigh';
import { generateHouses, drawHouse, drawDecor, roofY, topInRange } from './entities/house';
import { createPresent, stepPresent, drawPresent, PRESENT_R } from './entities/present';
import { spawnBurst, spawnRays, updateParticles, drawParticles, spawnText, updateTexts, drawTexts,
  createSnow, updateSnow, drawSnow, drawWindStreaks } from './entities/effects';
import { createBackdrop, drawBackdrop, drawGround, type Backdrop } from './entities/backdrop';
import { sfx, vibrate } from './audio';
import type { Input } from './input';
import type {
  Ballistic, Decor, FloatText, House, LevelData, LevelResult, ModeConfig, ModeKey, Moon, Particle, Present, PresentKind,
  RunStats, Sleigh, Snowflake, Theme,
} from './types';

export interface GameOptions {
  level: LevelData;
  levelIndex?: number;
  mode?: ModeKey;
  aimGuide?: boolean;
  input?: Input | null;
  demo?: boolean;
  onEnd?: ((result: LevelResult) => void) | null;
}

type LandType = 'perfect' | 'chimney' | 'roof' | 'ground';
interface Point { x: number; y: number }

export const VIEW_H = 390;          // fixed logical height; width follows the screen aspect
export const GROUND_Y = 336;        // snow line (presents below this are a miss)
const MIN_Y = 70, MAX_Y = GROUND_Y - 60;
const DROP_COOLDOWN = 0.35;
const NIGHT_START_MIN = 22 * 60;    // 10:00 PM
const NIGHT_LENGTH_MIN = 8 * 60;    // ... until 6:00 AM
// Sleigh hull segments (relative x range + lowest point) used to hop over tall buildings.
const HULL = [
  { x0: -14 * SLEIGH_SCALE, x1: 94 * SLEIGH_SCALE, bottom: 36 * SLEIGH_SCALE },  // sleigh
  { x0: 84 * SLEIGH_SCALE, x1: 210 * SLEIGH_SCALE, bottom: 4 * SLEIGH_SCALE },   // reindeer
];

export class Game {
  readonly level: LevelData;
  readonly levelIndex: number;
  readonly modeKey: ModeKey;
  readonly mode: ModeConfig;
  readonly showAim: boolean;
  readonly input: Input | null;
  readonly demo: boolean;
  readonly onEnd: ((result: LevelResult) => void) | null;
  readonly theme: Theme;
  W: number;
  readonly sleighScreenX: number;
  readonly moon: Moon;
  readonly duration: number;
  readonly length: number;
  readonly houses: House[];
  readonly decor: Decor[];
  readonly backdrop: Backdrop;
  readonly sleigh: Sleigh;
  presents: Present[];
  readonly particles: Particle[];
  readonly texts: FloatText[];
  readonly snow: Snowflake[];
  time: number;
  score: number;
  combo: number;
  coal: boolean;
  coalLeft: number;
  cooldown: number;
  wind: number; windTarget: number; windTimer: number;
  shake: number;
  ended: boolean; finished: boolean; endTimer: number;
  readonly rng: Rng;
  readonly stats: RunStats;

  constructor({ level, levelIndex = 0, mode = 'elf', aimGuide = true, input = null, demo = false, onEnd = null }: GameOptions) {
    this.level = level;
    this.levelIndex = levelIndex;
    this.modeKey = mode;
    this.mode = MODES[mode];
    this.showAim = this.mode.aimGuide && aimGuide && !demo;
    this.input = input;
    this.demo = demo;
    this.onEnd = onEnd;
    this.theme = themeFor(level);
    this.W = 844;
    this.sleighScreenX = demo ? 0.56 : 0.22;   // fraction of view width
    this.moon = demo ? { x: 0.5, y: 72, r: 38 } : { x: 0.83, y: 118, r: 30 };

    const duration = demo ? 100000 : level.duration;
    this.duration = duration;
    this.length = level.speed * Math.min(duration, 3000) + 1500;
    const gen = generateHouses(level, mulberry32(level.seed), this.length, GROUND_Y, this.mode.chimneyW, this.theme);
    this.houses = gen.houses;
    this.decor = gen.decor;
    this.backdrop = createBackdrop(level);

    this.sleigh = createSleigh(0, demo ? 150 : 140);
    this.presents = [];
    this.particles = [];
    this.texts = [];
    this.snow = createSnow(70);

    this.time = 0;
    this.score = 0;
    this.combo = 0;
    this.coal = false;
    // limited coal: enough for every naughty house on the route plus a couple spare
    this.coalLeft = this.houses.filter((h) => h.kind === 'naughty').length + 2;
    this.cooldown = 0;
    this.wind = 0; this.windTarget = 0; this.windTimer = 2;
    this.shake = 0;
    this.ended = false; this.finished = false; this.endTimer = 0;
    this.rng = mulberry32(level.seed ^ 0x9e37);
    this.stats = { dropped: 0, chimneys: 0, perfects: 0, roofs: 0, misses: 0, coal: 0, penalties: 0,
      penaltyPts: 0, bestCombo: 0, chimneyPts: 0, perfectPts: 0, comboPts: 0, coalPts: 0, roofPts: 0 };
  }

  resize(W: number): void { this.W = W; }

  get nightFrac(): number { return clamp(this.time / this.duration, 0, 1); }

  clockText(): string {
    const m = Math.floor(NIGHT_START_MIN + this.nightFrac * NIGHT_LENGTH_MIN);
    const h24 = Math.floor(m / 60) % 24, mm = m % 60;
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return `${h12}:${String(mm).padStart(2, '0')} ${h24 < 12 ? 'AM' : 'PM'}`;
  }

  comboMult(): number { return clamp(this.combo, 1, SCORING.comboCap); }

  setCoal(on: boolean): void {
    if (this.ended || this.coal === on) return;
    if (on && this.coalLeft <= 0) return;
    this.coal = on;
    sfx.coalToggle();
  }
  toggleCoal(): void { this.setCoal(!this.coal); }

  // ---------------------------------------------------------------- update
  update(dt: number): void {
    this.time += dt;
    const s = this.sleigh, L = this.level;
    s.prevX = s.x; s.prevY = s.y;
    for (const p of this.presents) { p.prevX = p.x; p.prevY = p.y; }

    // altitude: relative drag + keys move a target; the sleigh eases toward it (smoothing)
    if (this.demo) {
      s.targetY = 150 + Math.sin(this.time * 0.7) * 14;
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
    let lift = 0;
    for (const h of this.houses) {
      if (h.x > s.x + 160) break;
      if (h.x + h.w < s.x - 40) continue;
      for (const seg of HULL) {
        const top = topInRange(h, s.x + seg.x0, s.x + seg.x1);
        lift = Math.max(lift, s.y + seg.bottom - top + 2);
      }
    }
    if (lift > 0) {
      s.y -= lift; s.targetY = Math.min(s.targetY, s.y);
      if (s.bonkTimer <= 0 && !this.demo && lift > 1.5) {
        s.bonkTimer = 0.8; this.shake = Math.max(this.shake, 0.5); sfx.bonk(); vibrate(30);
        spawnText(this.texts, s.x + 60, s.y - 40, 'Bonk!', this.theme.muted, 18);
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
      spawnText(this.texts, s.x + this.W * 0.3, 150, 'Dawn!', this.theme.gold, 40, 'TIME TO HEAD HOME');
    }
    if (this.ended && !this.finished && this.presents.length === 0) {
      this.endTimer += dt;
      if (this.endTimer > 1.6) {
        this.finished = true;
        if (this.onEnd) this.onEnd(this.result());
      }
    }
  }

  dropOrigin(): Ballistic {
    const s = this.sleigh;
    return { x: s.x + DROP_POINT.x, y: s.y + DROP_POINT.y, vx: this.level.speed, vy: clamp(s.vy * 0.5, -150, 150) };
  }

  drop(): void {
    this.cooldown = DROP_COOLDOWN;
    let kind: PresentKind = 'present';
    if (this.coal && this.coalLeft > 0) {
      kind = 'coal';
      if (--this.coalLeft <= 0) this.coal = false;
    }
    const color = this.theme.presents[this.stats.dropped % this.theme.presents.length]!;
    const o = this.dropOrigin();
    this.presents.push(createPresent(o.x, o.y, o.vx, o.vy, kind, color));
    this.stats.dropped++;
    sfx.drop();
  }

  // Swept collision against chimney openings, chimney sides, roofs, then ground.
  collide(p: Present): void {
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
  land(p: Present, h: House | null, type: LandType): void {
    p.alive = false;
    const T = this.theme, st = this.stats, pen = this.mode.penalties;
    const tx = p.x, ty = (h ? Math.min(p.y, h.chimTop) : p.y) - 30;
    const text = (t: string, c: string, size: number, sub?: string): void => spawnText(this.texts, tx, ty, t, c, size, sub);
    const add = (pts: number): number => { const before = this.score; this.score = Math.max(0, this.score + pts); return this.score - before; };
    const penalty = (pts: number, label: string): void => {
      st.penalties++;
      if (pen) {
        st.penaltyPts += add(pts); this.combo = 0;
        text(`${pts}`, T.bad, 24, label); sfx.penalty(); vibrate(70);
        this.shake = Math.max(this.shake, 0.6);
      } else { text(label, T.muted, 18); sfx.roof(); }
      spawnBurst(this.particles, p.x, p.y, [T.muted, T.snow], 8, 90);
    };

    if (type === 'ground') {
      st.misses++; this.combo = 0;
      text('Miss', T.neutral, 18); sfx.miss();
      spawnBurst(this.particles, p.x, GROUND_Y - 2, [T.snow, T.snowShade], 10, 110);
      return;
    }
    if (!h) return; // only ground landings have no house
    if (h.kind === 'awake') return penalty(SCORING.awakePenalty, 'WOKE THEM UP!');

    if (type === 'roof') {
      st.roofs++; this.combo = 0;
      st.roofPts += add(SCORING.roof); text(`+${SCORING.roof}`, T.muted, 18, 'ROOF'); sfx.roof();
      spawnBurst(this.particles, p.x, p.y, [T.snow, p.kind === 'coal' ? T.coal : p.color], 10, 120);
      this.shake = Math.max(this.shake, 0.15);
      return;
    }

    // chimney / perfect
    if (h.delivered) { text('Already got one!', T.muted, 16); return; }
    const naughty = h.kind === 'naughty', coal = p.kind === 'coal';
    if (naughty && !coal) return penalty(SCORING.naughtyPenalty, 'NAUGHTY LIST!');
    if (!naughty && coal) return penalty(SCORING.coalPenalty, 'COAL?!');

    this.combo++;
    st.bestCombo = Math.max(st.bestCombo, this.combo);
    const mult = this.comboMult();
    const basePts = type === 'perfect' ? SCORING.perfect : SCORING.chimney;
    const bonus = coal ? SCORING.coalBonus : 0;
    const pts = (basePts + bonus) * mult;
    add(pts);
    if (type === 'perfect') { st.perfects++; st.perfectPts += basePts; } else { st.chimneys++; st.chimneyPts += basePts; }
    if (coal) { st.coal++; st.coalPts += bonus; }
    st.comboPts += pts - basePts - bonus;
    h.delivered = true;
    const sub = (type === 'perfect' ? 'PERFECT' : coal ? 'COAL!' : 'CHIMNEY') + (mult > 1 ? ` x${mult}` : '');
    text(`+${pts}`, T.gold, type === 'perfect' ? 28 : 24, sub);
    (type === 'perfect' ? sfx.perfect : sfx.chimney)(mult);
    vibrate(type === 'perfect' ? [15, 40, 15] : 15);
    spawnRays(this.particles, h.chimX, h.chimTop - 4, T.gold, type === 'perfect' ? 7 : 5);
    spawnBurst(this.particles, h.chimX, h.chimTop, [T.gold, T.red, T.snow, T.pine], type === 'perfect' ? 24 : 14, 170);
    this.shake = Math.max(this.shake, type === 'perfect' ? 0.35 : 0.2);
  }

  result(): LevelResult {
    const stars = this.level.stars.filter((t) => this.score >= t).length;
    return { levelIndex: this.levelIndex, score: this.score, stars, stats: { ...this.stats }, mode: this.modeKey };
  }

  // Predict where a present dropped right now would land (Elf aim guide).
  predict(): { pts: Point[]; land: Point | null } {
    const p = this.dropOrigin();
    const pts: Point[] = [{ x: p.x, y: p.y }];
    const dt = 1 / 60;
    for (let i = 0; i < 240; i++) {
      stepPresent(p, dt, 0);
      if (i % 2 === 0) pts.push({ x: p.x, y: p.y });
      let hit = p.y + PRESENT_R >= GROUND_Y;
      for (const h of this.houses) {
        if (h.x - 30 > p.x) break;
        if (h.x + h.w + 30 < p.x) continue;
        if (p.y + PRESENT_R >= roofY(h, p.x) || (Math.abs(p.x - h.chimX) < h.chimW / 2 + PRESENT_R && p.y + PRESENT_R >= h.chimTop)) hit = true;
      }
      if (hit) { pts.push({ x: p.x, y: p.y }); return { pts, land: { x: p.x, y: p.y } }; }
    }
    return { pts, land: null };
  }

  // ---------------------------------------------------------------- render
  render(ctx: CanvasRenderingContext2D, alpha: number): void {
    const T = this.theme, W = this.W, s = this.sleigh;
    const sx = lerp(s.prevX, s.x, alpha), sy = lerp(s.prevY, s.y, alpha);
    const camX = sx - W * this.sleighScreenX;
    const shk = this.shake * this.shake * 10;
    const ox = (Math.random() - 0.5) * shk, oy = (Math.random() - 0.5) * shk;

    ctx.save();
    ctx.translate(ox, oy);
    drawBackdrop(ctx, this.backdrop, camX, W, VIEW_H, GROUND_Y, this.time, T, this.moon);
    if (this.mode.wind && !this.demo) drawWindStreaks(ctx, W, VIEW_H, this.time, this.wind, T);

    // world layer 1: scenery + houses
    ctx.save();
    ctx.translate(-camX, 0);
    for (const d of this.decor) if (d.x > camX - 40 && d.x < camX + W + 40) drawDecor(ctx, d, GROUND_Y, T);
    for (const h of this.houses) {
      if (h.x > camX + W + 60) break;
      if (h.x + h.w + 60 > camX) drawHouse(ctx, h, T, this.time, this.showAim);
    }
    ctx.restore();

    drawGround(ctx, camX, W, VIEW_H + 20, GROUND_Y, T);

    // world layer 2: aim guide, projectiles, sleigh, effects
    ctx.save();
    ctx.translate(-camX, 0);
    if (this.showAim && !this.ended) {
      const { pts, land } = this.predict();
      ctx.strokeStyle = T.aim; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
      ctx.setLineDash([1, 8]);
      ctx.beginPath(); pts.forEach((d, i) => (i ? ctx.lineTo(d.x, d.y) : ctx.moveTo(d.x, d.y))); ctx.stroke();
      if (land) {
        ctx.strokeStyle = T.aimTarget; ctx.lineWidth = 2; ctx.setLineDash([3, 4]);
        ctx.beginPath(); ctx.arc(land.x, land.y, 9, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.setLineDash([]); ctx.lineCap = 'butt';
    }

    for (const p of this.presents) drawPresent(ctx, lerp(p.prevX, p.x, alpha), lerp(p.prevY, p.y, alpha), p.rot, p, T);
    drawSleigh(ctx, sx, sy, clamp(s.vy * 0.0012, -0.22, 0.22), this.time, T);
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
