// Core gameplay: one Game instance = one run of one level (or the attract-mode demo behind menus).
// update(dt) is called at a fixed timestep; render(ctx, alpha) interpolates between the last two steps.
import { HAZARDS, MODES, POWERS, SCORING } from './levels';
import { themeFor } from './theme';
import { mulberry32, lerp, clamp, rand, type Rng } from './util';
import { createSleigh, drawSleigh, noseWorld, sleighBoxes, DROP_POINT, SLEIGH_SCALE } from './entities/sleigh';
import { generateHouses, drawHouse, drawDecor, roofY, topInRange } from './entities/house';
import { createPresent, stepPresent, drawPresent, PRESENT_R } from './entities/present';
import { spawnBurst, spawnRays, updateParticles, drawParticles, spawnText, updateTexts, drawTexts,
  createSnow, updateSnow, drawSnow, drawWindStreaks, drawSpeedLines } from './entities/effects';
import { drawPowerUp, generatePowerUps, powerUpColor, skyCeiling, POWERUP_R } from './entities/powerup';
import { createFlock, createPlane, drawFlock, drawPlane, drawPlaneWarning, scatterFlock, updateFlock, BIRD_R, PLANE_H, PLANE_W }
  from './entities/hazard';
import { drawFog, drawSpotlights, type Light } from './entities/fog';
import { createBackdrop, drawBackdrop, drawGround, drawYard, type Backdrop } from './entities/backdrop';
import { sfx, vibrate } from './audio';
import type { Input } from './input';
import type {
  ActivePowers, Ballistic, Decor, FloatText, Flock, House, LevelData, LevelResult, ModeConfig, ModeKey, Moon, Particle, Plane,
  PowerUp, PowerUpKind, Present, PresentKind, RunStats, Sleigh, Snowflake, Theme,
} from './types';

export interface GameOptions {
  level: LevelData;
  levelIndex?: number;
  mode?: ModeKey;
  aimGuide?: boolean;
  input?: Input | null;
  demo?: boolean;
  onEnd?: ((result: LevelResult) => void) | null;
  /** Called whenever a power-up is collected (main.ts shows the one-time intro toast). */
  onPowerUp?: ((kind: PowerUpKind) => void) | null;
}

type LandType = 'perfect' | 'chimney' | 'roof' | 'ground';
interface Point { x: number; y: number }

export const VIEW_H = 390;          // landscape: fixed logical height; width follows the screen aspect
export const PORTRAIT_W = 440;      // portrait: fixed logical width; the extra height is sky above the town
/**
 * Portrait shows less of the town ahead, so the whole simulation runs a little slower there (main.ts scales the
 * fixed-step clock). Everything stays identical in game time and world units: same arcs, same houses per night,
 * same score potential; the player just gets more real seconds to read what's coming.
 */
export const PORTRAIT_PACE = 0.72;
export const GROUND_Y = 336;        // snow line (presents below this are a miss)
const MIN_Y = 70, MAX_Y = GROUND_Y - 60;
/** Portrait: highest the sleigh may fly (world y), so drops stay short enough to read and land on screen. */
const PORTRAIT_MIN_Y = MIN_Y - 170;
/** Portrait control band: snow (world units) left visible between the ground line and the top of the band. */
const BAND_LIP = 12;
const DROP_COOLDOWN = 0.25;
/** A tap during the cooldown is remembered this long and fires as soon as the cooldown ends. */
const DROP_BUFFER = 0.25;
const NIGHT_START_MIN = 22 * 60;    // 10:00 PM
const NIGHT_LENGTH_MIN = 8 * 60;    // ... until 6:00 AM
const POWERUP_Y: readonly [number, number] = [95, 215];   // height band pickups float in
const BIRD_Y: readonly [number, number] = [95, 230];
const PLANE_Y: readonly [number, number] = [80, 100];     // planes cross high
/** Elf mode: gentle bob (units, rad/s) around the level's fixed elfHeight so the sleigh doesn't look frozen. */
const ELF_BOB = 3, ELF_BOB_RATE = 1.7;
/** Elf mode: power-up bubbles float this far above the sleigh anchor, i.e. through the sleigh body. */
const ELF_POWERUP_DY = -6;
/** Elf mode: flocks keep at least this far above / below the flight line (the V spans +-26, the sleigh -32..+22). */
const ELF_BIRD_ABOVE: readonly [number, number] = [75, 110];
const ELF_BIRD_BELOW: readonly [number, number] = [70, 100];

interface Box { x0: number; y0: number; x1: number; y1: number }
const hitsCircle = (b: Box, x: number, y: number, r: number): boolean =>
  Math.hypot(x - clamp(x, b.x0, b.x1), y - clamp(y, b.y0, b.y1)) <= r;
const hitsBox = (a: Box, b: Box): boolean => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
/** Bubble height including its gentle bob (shared by drawing and pickup tests). */
const bobY = (p: PowerUp, time: number): number => p.y + Math.sin(time * 2.4 + p.ph) * 5;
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
  /** Elf mode: the sleigh flies at the level's fixed height (no steering); the player only times drops. */
  readonly fixedHeight: boolean;
  readonly input: Input | null;
  readonly demo: boolean;
  readonly onEnd: ((result: LevelResult) => void) | null;
  readonly onPowerUp: ((kind: PowerUpKind) => void) | null;
  readonly theme: Theme;
  /** View size in world units (landscape: W x 390; portrait: 440 x H). */
  W: number; H: number;
  /** World y at the top edge of the view (0 in landscape; negative in portrait, where there is extra sky). */
  viewTop: number;
  /**
   * Portrait: world units of snow below the ground line reserved for the on-screen controls (0 in landscape).
   * The camera drops the town above this band so DROP and the toggle never cover houses.
   */
  band = 0;
  portrait: boolean;
  /** Highest altitude (smallest y) the sleigh may currently fly at. */
  minY: number;
  /** Portrait title screen: height (fraction of the view, from the top) the demo sleigh cruises at. */
  demoFrac = 0.42;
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
  readonly powerUps: PowerUp[];
  readonly powers: ActivePowers;
  flocks: Flock[];
  planes: Plane[];
  birdTimer: number; planeTimer: number;
  readonly hazardRng: Rng;
  time: number;
  /** Seconds of night elapsed (drives the clock; Hot cocoa winds it back). */
  night: number;
  score: number;
  combo: number;
  coal: boolean;
  coalLeft: number;
  cooldown: number;
  /** Seconds a buffered drop request stays valid. */
  dropQueued = 0;
  wind: number; windTarget: number; windTimer: number;
  shake: number;
  ended: boolean; finished: boolean; endTimer: number;
  readonly rng: Rng;
  readonly stats: RunStats;

  constructor({ level, levelIndex = 0, mode = 'elf', aimGuide = true, input = null, demo = false, onEnd = null, onPowerUp = null }:
    GameOptions) {
    this.level = level;
    this.levelIndex = levelIndex;
    this.modeKey = mode;
    this.mode = MODES[mode];
    this.showAim = this.mode.aimGuide && aimGuide && !demo;
    this.fixedHeight = mode === 'elf' && !demo;
    this.input = input;
    this.demo = demo;
    this.onEnd = onEnd;
    this.onPowerUp = onPowerUp;
    this.theme = themeFor(level);
    this.W = 844; this.H = VIEW_H; this.viewTop = 0; this.portrait = false; this.minY = MIN_Y;
    this.moon = demo ? { x: 0.5, y: 72, r: 38 } : { x: 0.83, y: 118, r: 30 };

    const duration = demo ? 100000 : level.duration;
    this.duration = duration;
    // extra runway past dawn covers Turbo bursts and Hot cocoa time
    this.length = level.speed * Math.min(duration, 3000) + 3000;
    // Elf mode may use shorter buildings (same rng draws, so the same street, just lower) to clear the flight line
    const genLevel = this.fixedHeight && level.elfHouseH ? { ...level, houseH: level.elfHouseH } : level;
    const gen = generateHouses(genLevel, mulberry32(level.seed), this.length, GROUND_Y, this.mode.chimneyW, this.theme);
    this.houses = gen.houses;
    this.decor = gen.decor;
    this.backdrop = createBackdrop(level);

    this.sleigh = createSleigh(0, demo ? 150 : this.fixedHeight ? level.elfHeight : 140);
    this.presents = [];
    this.particles = [];
    this.texts = [];
    this.snow = createSnow(70);

    this.powerUps = demo ? [] : generatePowerUps(level, mulberry32(level.seed ^ 0x51ed), this.houses, this.length, this.sleigh.x,
      POWERS.first, POWERS.gap, POWERUP_Y[0], POWERUP_Y[1], GROUND_Y);
    // Elf mode: every bubble sits right on the flight line, so flying along collects it
    if (this.fixedHeight) for (const p of this.powerUps) p.y = level.elfHeight + ELF_POWERUP_DY;
    this.powers = { nose: 0, turbo: 0, magnet: 0, sack: 0 };
    this.flocks = [];
    this.planes = [];
    this.hazardRng = mulberry32(level.seed ^ 0x2b1d);
    this.birdTimer = HAZARDS.birdFirst * (this.mode.penalties ? 1 : HAZARDS.elfBirdGapMult);
    this.planeTimer = HAZARDS.planeFirst;

    this.time = 0;
    this.night = 0;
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
      penaltyPts: 0, bestCombo: 0, chimneyPts: 0, perfectPts: 0, comboPts: 0, coalPts: 0, roofPts: 0, powerUps: 0, boostPts: 0 };
  }

  /**
   * New view size (world units). Gameplay state lives in world units, so only the camera changes; the sleigh is
   * just kept inside the altitude band of the new layout.
   */
  resize(W: number, H = VIEW_H, portrait = false, band = 0): void {
    this.W = W; this.H = Math.max(H, VIEW_H); this.portrait = portrait;
    this.band = portrait ? band : 0;
    this.viewTop = this.viewBottom - this.H;
    this.minY = portrait ? Math.min(MIN_Y, Math.max(this.viewTop + this.H * 0.32, PORTRAIT_MIN_Y)) : MIN_Y;
    if (!this.demo && !this.fixedHeight) {
      const s = this.sleigh;
      s.targetY = clamp(s.targetY, this.minY, MAX_Y);
      s.y = clamp(s.y, this.minY, MAX_Y); s.prevY = clamp(s.prevY, this.minY, MAX_Y);
    }
  }

  /** World y at the bottom edge of the view: VIEW_H, or lower in portrait when a control band sits under the town. */
  get viewBottom(): number { return Math.max(VIEW_H, GROUND_Y + BAND_LIP + this.band); }

  /** Simulation speed factor (main.ts scales the fixed step by it); see PORTRAIT_PACE. */
  get pace(): number { return this.portrait && !this.demo ? PORTRAIT_PACE : 1; }

  /** Sleigh position as a fraction of view width (further left in portrait, where the view is narrow). */
  get sleighScreenX(): number { return this.demo ? (this.portrait ? 0.3 : 0.56) : (this.portrait ? 0.18 : 0.22); }

  /** Lowest altitude (largest y) the sleigh may fly at. */
  get maxY(): number { return MAX_Y; }

  /** Map a height from the landscape altitude band onto the current band (identity in landscape). */
  bandY(y: number): number { return MAX_Y - ((MAX_Y - y) * (MAX_Y - this.minY)) / (MAX_Y - MIN_Y); }

  /** Floating-text height near y that stays clear of the DOM HUD along the top edge. */
  textY(y: number, above: number, below: number): number {
    return y - above < this.viewTop + (this.portrait ? 150 : 120) ? y + below : y - above;
  }

  get nightFrac(): number { return clamp(this.night / this.duration, 0, 1); }

  /** Current scroll speed (Turbo speeds it up). */
  get speed(): number { return this.level.speed * (this.powers.turbo > 0 ? POWERS.turboSpeed : 1); }

  get camX(): number { return this.sleigh.x - this.W * this.sleighScreenX; }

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
    if (!this.demo && !this.ended) this.night += dt;
    const s = this.sleigh, L = this.level, P = this.powers;
    s.prevX = s.x; s.prevY = s.y;
    for (const p of this.presents) { p.prevX = p.x; p.prevY = p.y; }
    P.nose = Math.max(0, P.nose - dt); P.turbo = Math.max(0, P.turbo - dt); P.magnet = Math.max(0, P.magnet - dt);
    s.wobble = Math.max(0, s.wobble - dt); s.stun = Math.max(0, s.stun - dt);

    // altitude: relative drag + keys move a target; the sleigh eases toward it (smoothing)
    if (this.demo) {
      // portrait title screen: the demo sleigh flies mid-sky, between the title and the buttons
      s.targetY = (this.portrait ? this.viewTop + this.H * this.demoFrac : 150) + Math.sin(this.time * 0.7) * 14;
    } else if (this.fixedHeight) {
      // Elf mode: fixed altitude with a gentle bob; drags and up/down keys do nothing
      if (this.input) this.input.consumeDrag();
      s.targetY = L.elfHeight + Math.sin(this.time * ELF_BOB_RATE) * ELF_BOB;
    } else if (this.input && !this.ended) {
      const drag = this.input.consumeDrag();
      if (s.stun > 0) s.targetY += 18 * dt;  // stunned: no steering, drift down a touch
      else s.targetY += drag * 1.35 + this.input.axis * 260 * dt;
    }
    if (!this.fixedHeight) s.targetY = clamp(s.targetY, this.demo ? this.viewTop + 40 : this.minY, MAX_Y);
    const ny = this.fixedHeight ? s.targetY : s.y + (s.targetY - s.y) * (1 - Math.exp(-12 * dt));
    s.vy = (ny - s.y) / dt;
    s.y = ny;
    s.x += this.speed * dt;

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
        s.bonkTimer = 0.8;
        if (L.sideStun && this.mode.penalties) this.stunHit(HAZARDS.sideStun, 'Ouch!');  // tall city walls hurt in Santa mode
        else {
          this.shake = Math.max(this.shake, 0.5); sfx.bonk(); vibrate(30);
          spawnText(this.texts, s.x + 60, s.y - 40, 'Bonk!', this.theme.muted, 18);
        }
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
      if (this.input.consumeDrops() > 0) this.dropQueued = DROP_BUFFER;
      if (this.dropQueued > 0) {
        if (this.cooldown <= 0 && !this.ended && s.stun <= 0) { this.dropQueued = 0; this.drop(); }
        else this.dropQueued = Math.max(0, this.dropQueued - dt);
      }
    }

    // projectiles
    for (const p of this.presents) {
      p.rot += p.vr * dt;
      stepPresent(p, dt, this.wind);
      if (P.magnet > 0) this.magnetPull(p, dt);
      this.collide(p);
    }

    if (!this.demo) { this.updatePowerUps(); this.updateHazards(dt); }
    this.presents = this.presents.filter((p) => p.alive);

    updateParticles(this.particles, dt);
    updateTexts(this.texts, dt);
    updateSnow(this.snow, dt, this.W, this.H, this.speed, this.wind);
    this.shake = Math.max(0, this.shake - dt * 2.5);

    // night clock -> dawn ends the level once all presents have landed
    if (!this.demo && !this.ended && this.night >= this.duration) {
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
    return { x: s.x + DROP_POINT.x, y: s.y + DROP_POINT.y, vx: this.speed, vy: clamp(s.vy * 0.5, -150, 150) };
  }

  drop(): void {
    this.cooldown = DROP_COOLDOWN;
    let kind: PresentKind = 'present';
    if (this.coal && this.coalLeft > 0) {
      kind = 'coal';
      if (--this.coalLeft <= 0) this.coal = false;
    }
    const o = this.dropOrigin();
    // Sack of plenty: presents (not coal) come out three at a time in a small spread
    const spread = kind === 'present' && this.powers.sack > 0 ? [0, -42, 42] : [0];
    if (spread.length > 1) this.powers.sack--;
    spread.forEach((dvx, i) => {
      const color = this.theme.presents[this.stats.dropped % this.theme.presents.length]!;
      const p = createPresent(o.x, o.y, o.vx + dvx, o.vy - (i ? 40 : 0), kind, color);
      p.boost = this.powers.turbo > 0;
      p.extra = i > 0;
      this.presents.push(p);
      this.stats.dropped++;
    });
    sfx.drop();
  }

  // Present magnet: nudge a falling present sideways toward the nearest suitable chimney below it.
  magnetPull(p: Present, dt: number): void {
    let best: House | null = null, bestD = 150;
    for (const h of this.houses) {
      if (h.chimX - p.x > bestD) break;
      const d = Math.abs(h.chimX - p.x);
      if (d >= bestD || h.delivered || h.chimTop < p.y + 6) continue;
      if (h.kind !== (p.kind === 'coal' ? 'naughty' : 'nice')) continue;
      best = h; bestD = d;
    }
    if (best) p.x += clamp((best.chimX - p.x) * 3, -90, 90) * dt;
  }

  // ---------------------------------------------------------------- power-ups
  updatePowerUps(): void {
    if (this.ended) return;
    const s = this.sleigh, boxes = sleighBoxes(s.x, s.y);
    for (const p of this.powerUps) {
      if (p.taken) continue;
      if (p.x > s.x + 260) break;
      if (p.x < s.x - 60) continue;
      const y = bobY(p, this.time);
      if (boxes.some((b) => hitsCircle(b, p.x, y, POWERUP_R))) { p.taken = true; this.collect(p.kind, p.x, y); }
    }
  }

  collect(kind: PowerUpKind, x: number, y: number): void {
    const T = this.theme, P = this.powers;
    this.stats.powerUps++;
    const label: Record<PowerUpKind, [string, string]> = {
      nose: ['Glowing nose!', 'CHIMNEYS LIGHT UP'], turbo: ['Turbo!', 'POINTS x1.5'], magnet: ['Magnet!', 'PRESENTS DRIFT IN'],
      sack: ['Sack of plenty!', 'NEXT 3 DROPS x3'], cocoa: ['+15 min', 'HOT COCOA · DAWN DELAYED'],
    };
    switch (kind) {
      case 'nose': P.nose = POWERS.nose; break;
      case 'turbo': P.turbo = POWERS.turbo; break;
      case 'magnet': P.magnet = POWERS.magnet; break;
      case 'sack': P.sack = POWERS.sackDrops; break;
      case 'cocoa': this.night = Math.max(0, this.night - (this.duration * POWERS.cocoaMinutes) / NIGHT_LENGTH_MIN); break;
    }
    const [text, sub] = label[kind];
    const color = powerUpColor(kind, T);
    spawnText(this.texts, x + 20, this.textY(y, 34, 44), text, kind === 'cocoa' ? T.gold : T.text, 24, sub);
    spawnBurst(this.particles, x, y, [color, T.gold, T.snow], 20, 170);
    spawnRays(this.particles, x, y, T.gold, 8);
    sfx.powerUp(); vibrate([10, 30, 10]);
    if (this.onPowerUp) this.onPowerUp(kind);
  }

  /** Debug/test hook: float a power-up right in the sleigh's path. */
  spawnPowerUp(kind: PowerUpKind): void {
    const s = this.sleigh, x = s.x + 230;
    const y = Math.min(s.y - 6, skyCeiling(this.houses, x, GROUND_Y) - POWERUP_R - 4);
    const i = this.powerUps.findIndex((p) => p.x > x);
    const p: PowerUp = { x, y, kind, ph: -this.time * 2.4, taken: false };  // ph cancels the bob at spawn
    this.powerUps.splice(i < 0 ? this.powerUps.length : i, 0, p);
  }

  // ---------------------------------------------------------------- hazards
  updateHazards(dt: number): void {
    const s = this.sleigh, santa = this.mode.penalties, rng = this.hazardRng, L = this.level;
    if (!this.ended) {
      this.birdTimer -= dt;
      if (this.birdTimer <= 0) {
        this.birdTimer = rand(rng, L.birdGap[0], L.birdGap[1]) * (santa ? 1 : HAZARDS.elfBirdGapMult);
        this.spawnBirds(santa ? this.bandY(rand(rng, BIRD_Y[0], BIRD_Y[1])) : this.elfBirdY(), this.camX + this.W + 30);
      }
      if (santa && L.planes) {
        this.planeTimer -= dt;
        if (this.planeTimer <= 0) {
          this.planeTimer = rand(rng, HAZARDS.planeGap[0], HAZARDS.planeGap[1]);
          this.spawnPlane(this.bandY(rand(rng, PLANE_Y[0], PLANE_Y[1])));
        }
      }
    }
    const boxes = sleighBoxes(s.x, s.y), camX = this.camX;
    for (const f of this.flocks) {
      updateFlock(f, dt, this.time);
      if (f.hit || this.ended || this.fixedHeight) continue;  // Elf mode: birds are scenery, they never hit
      for (const b of f.birds) {
        if (boxes.some((bx) => hitsCircle(bx, b.x, b.y, BIRD_R))) { this.birdHit(f, b.x, b.y); break; }
      }
    }
    this.flocks = this.flocks.filter((f) => f.birds.some((b) => b.x > camX - 60 && b.y > -40));
    for (const p of this.planes) {
      if (p.warn > 0) {
        p.warn -= dt;
        if (p.warn <= 0) { p.live = true; p.x = this.camX + this.W + PLANE_W * 0.5 + 10; }
        continue;
      }
      p.x += p.vx * dt;
      const box: Box = { x0: p.x - PLANE_W * 0.5, y0: p.y - PLANE_H * 0.5, x1: p.x + PLANE_W * 0.9, y1: p.y + PLANE_H * 0.6 };
      if (!p.hit && !this.ended && boxes.some((b) => hitsBox(b, box))) {
        p.hit = true;
        if (santa) this.stunHit(HAZARDS.planeStun, 'Whoa!');
        else this.bump(p.x, p.y);
      }
    }
    this.planes = this.planes.filter((p) => !p.live || p.x + PLANE_W > camX - 40);
  }

  /** Elf mode: a flock height well clear of the fixed flight line: above it, or below it if there's no sky above. */
  elfBirdY(): number {
    const y = this.level.elfHeight, rng = this.hazardRng;
    const above = Math.max(y - rand(rng, ELF_BIRD_ABOVE[0], ELF_BIRD_ABOVE[1]), this.viewTop + 30);
    return y - above >= ELF_BIRD_ABOVE[0] ? above : y + rand(rng, ELF_BIRD_BELOW[0], ELF_BIRD_BELOW[1]);
  }

  /** Debug/test hook (also used by the spawner): a flock entering at world x (default: just ahead of the sleigh). */
  spawnBirds(y = this.sleigh.y - 8, x = this.sleigh.x + 300): void {
    const speedMult = this.mode.penalties ? 1 : HAZARDS.elfBirdSpeedMult;
    const speed = rand(this.hazardRng, HAZARDS.birdSpeed[0], HAZARDS.birdSpeed[1]) * speedMult;
    this.flocks.push(createFlock(this.hazardRng, x, y, speed));
  }

  /** Debug/test hook (also used by the spawner): warn, then send a plane across at height y. */
  spawnPlane(y = this.sleigh.y - 10): void {
    this.planes.push(createPlane(0, y, HAZARDS.planeSpeed, HAZARDS.planeWarn));
    sfx.warn();
  }

  birdHit(f: Flock, x: number, y: number): void {
    const T = this.theme, s = this.sleigh;
    scatterFlock(f, this.hazardRng);
    spawnBurst(this.particles, x, y, [T.bird, T.birdWing, T.snow], 12, 120);
    sfx.flap();
    if (!this.mode.penalties) { this.bump(x, y); return; }
    s.wobble = HAZARDS.wobble; s.targetY += 10;
    const lost = this.combo > 0;
    this.combo = 0;
    spawnText(this.texts, s.x + 60, this.textY(s.y, 44, 60), 'Flap!', T.bad, 22, lost ? 'COMBO LOST' : '');
    this.shake = Math.max(this.shake, 0.45); vibrate(40);
  }

  /** Elf-mode hazard contact: a harmless bump. */
  bump(x: number, y: number): void {
    const s = this.sleigh;
    s.wobble = Math.max(s.wobble, HAZARDS.elfWobble); s.targetY += 6;
    spawnText(this.texts, x, this.textY(y, 30, 50), 'Bump!', this.theme.muted, 18);
    this.shake = Math.max(this.shake, 0.25); sfx.bonk();
  }

  /** Santa-mode crash: stunned (no steering/dropping), combo reset. */
  stunHit(dur: number, label: string): void {
    const T = this.theme, s = this.sleigh;
    s.stun = Math.max(s.stun, dur); s.wobble = Math.max(s.wobble, dur * 0.6);
    this.combo = 0;
    spawnText(this.texts, s.x + 60, this.textY(s.y, 46, 62), label, T.bad, 24, 'STUNNED');
    spawnBurst(this.particles, s.x + 40, s.y - 20, [T.gold, T.snow], 12, 140);
    this.shake = Math.max(this.shake, 0.7); sfx.stun(); vibrate([40, 30, 40]);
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
    // keep the label on screen: presents that land far left (behind the sleigh) would clip at the edge
    const tx = Math.max(p.x, this.camX + 70), ty = (h ? Math.min(p.y, h.chimTop) : p.y) - 30;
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

    // Turbo: x1.5 on positive points; the extra is tracked separately so the breakdown adds up
    const boosted = (pts: number): number => {
      if (!p.boost) return add(pts);
      const total = Math.round(pts * SCORING.turboMult);
      add(total); st.boostPts += total - pts;
      return pts;
    };
    const boostTag = p.boost ? ' · TURBO' : '';
    const shown = (pts: number): number => (p.boost ? Math.round(pts * SCORING.turboMult) : pts);

    if (type === 'ground') {
      st.misses++;
      if (!p.extra) this.combo = 0;   // Sack-of-plenty extras don't break the combo
      text('Miss', T.neutral, 18); sfx.miss();
      spawnBurst(this.particles, p.x, GROUND_Y - 2, [T.snow, T.snowShade], 10, 110);
      return;
    }
    if (!h) return; // only ground landings have no house
    if (h.kind === 'awake') return penalty(SCORING.awakePenalty, 'WOKE THEM UP!');

    if (type === 'roof') {
      st.roofs++;
      if (!p.extra) this.combo = 0;
      st.roofPts += boosted(SCORING.roof); text(`+${shown(SCORING.roof)}`, T.muted, 18, 'ROOF' + boostTag); sfx.roof();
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
    boosted(pts);
    if (type === 'perfect') { st.perfects++; st.perfectPts += basePts; } else { st.chimneys++; st.chimneyPts += basePts; }
    if (coal) { st.coal++; st.coalPts += bonus; }
    st.comboPts += pts - basePts - bonus;
    h.delivered = true;
    const sub = (type === 'perfect' ? 'PERFECT' : coal ? 'COAL!' : 'CHIMNEY') + (mult > 1 ? ` x${mult}` : '') + boostTag;
    text(`+${shown(pts)}`, T.gold, type === 'perfect' ? 28 : 24, sub);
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
  // `pts` is the path as the player sees it on screen (relative to the moving sleigh/camera),
  // `land` is the world spot it hits; that spot scrolls left into the end of the path by landing time.
  predict(): { pts: Point[]; land: Point | null } {
    const p = this.dropOrigin();
    const v = this.speed;
    const pts: Point[] = [{ x: p.x, y: p.y }];
    const dt = 1 / 60;
    for (let i = 0; i < 240; i++) {
      stepPresent(p, dt, 0);
      const t = (i + 1) * dt;
      if (i % 2 === 0) pts.push({ x: p.x - v * t, y: p.y });
      let hit = p.y + PRESENT_R >= GROUND_Y;
      for (const h of this.houses) {
        if (h.x - 30 > p.x) break;
        if (h.x + h.w + 30 < p.x) continue;
        if (p.y + PRESENT_R >= roofY(h, p.x) || (Math.abs(p.x - h.chimX) < h.chimW / 2 + PRESENT_R && p.y + PRESENT_R >= h.chimTop)) hit = true;
      }
      if (hit) { pts.push({ x: p.x - v * t, y: p.y }); return { pts, land: { x: p.x, y: p.y } }; }
    }
    return { pts, land: null };
  }

  // ---------------------------------------------------------------- render
  render(ctx: CanvasRenderingContext2D, alpha: number): void {
    const T = this.theme, W = this.W, H = this.H, top = this.viewTop, s = this.sleigh;
    const sx = lerp(s.prevX, s.x, alpha), sy = lerp(s.prevY, s.y, alpha);
    const camX = sx - W * this.sleighScreenX;
    const P = this.powers;
    const tilt = clamp(s.vy * 0.0012, -0.22, 0.22)
      + (s.wobble > 0 ? Math.sin(this.time * 26) * 0.16 * Math.min(1, s.wobble * 2) : 0);
    const nose = noseWorld(sx, sy, tilt);
    const noseK = Math.min(1, P.nose * 2);
    // chimneys the spotlight picks out: the next few suitable ones ahead of the drop point
    const targets = noseK > 0 ? this.houses.filter((h) => !h.delivered && h.kind === (this.coal ? 'naughty' : 'nice')
      && h.chimX > sx + DROP_POINT.x + 10 && h.chimX < camX + W - 10).slice(0, 4) : [];
    const shk = this.shake * this.shake * 10;
    const ox = (Math.random() - 0.5) * shk, oy = (Math.random() - 0.5) * shk;

    ctx.save();
    // world y runs 0..390 with the ground near the bottom; portrait adds sky above (negative y)
    ctx.translate(ox, oy - top);
    // portrait: the moon rises into the extra sky (title screen: top right, beside the logo)
    const moon = top >= 0 ? this.moon : this.demo ? { x: 0.8, y: top + H * 0.17, r: 32 } : { ...this.moon, y: this.moon.y + top * 0.7 };
    drawBackdrop(ctx, this.backdrop, camX, W, top, this.viewBottom, GROUND_Y, this.time, T, moon);
    if (this.mode.wind && !this.demo) drawWindStreaks(ctx, W, top, H, this.time, this.wind, T);

    // world layer 1: scenery + houses
    ctx.save();
    ctx.translate(-camX, 0);
    for (const d of this.decor) if (d.x > camX - 40 && d.x < camX + W + 40) drawDecor(ctx, d, GROUND_Y, T);
    for (const h of this.houses) {
      if (h.x > camX + W + 60) break;
      if (h.x + h.w + 60 > camX) drawHouse(ctx, h, T, this.time, this.showAim);
    }
    ctx.restore();

    drawGround(ctx, camX, W, this.viewBottom + 20, GROUND_Y, T);
    if (this.band > 0) drawYard(ctx, camX, W, GROUND_Y, this.viewBottom, T);

    // fog (later levels); the glowing nose punches light through it around the nose and the chimneys ahead
    if (this.level.fog > 0 && !this.demo) {
      const lights: Light[] = [];
      if (noseK > 0) {
        lights.push({ x: nose.x - camX, y: nose.y - top, r: 80 * noseK });
        for (const h of targets) lights.push({ x: h.chimX - camX, y: h.chimTop + 6 - top, r: 85 * noseK });
      }
      drawFog(ctx, W, H, top, camX, this.time, this.level.fog, lights, T, VIEW_H - top);
    }

    // world layer 2: aim guide, projectiles, sleigh, effects
    ctx.save();
    ctx.translate(-camX, 0);
    drawSpotlights(ctx, targets, nose, noseK, this.time, T);
    for (const p of this.powerUps) {
      if (p.taken || p.x < camX - 40) continue;
      if (p.x > camX + W + 40) break;
      drawPowerUp(ctx, p, this.time, T);
    }
    for (const f of this.flocks) drawFlock(ctx, f, this.time, T);
    for (const p of this.planes) if (p.live) drawPlane(ctx, p, this.time, T);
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
    drawSleigh(ctx, sx, sy, tilt, this.time, T, { nose: noseK, stun: s.stun });
    drawParticles(ctx, this.particles);
    drawTexts(ctx, this.texts, T);
    ctx.restore();

    for (const p of this.planes) if (!p.live) drawPlaneWarning(ctx, W, p.y, p.warn, this.time, T);
    drawSpeedLines(ctx, W, top, H, this.time, Math.min(1, P.turbo * 2), T);

    drawSnow(ctx, this.snow, W, top, H, T);
    // dawn: warm the sky over the last stretch of the night
    const dawn = clamp((this.nightFrac - 0.8) / 0.2, 0, 1);
    if (dawn > 0 && !this.demo) { ctx.fillStyle = `rgba(255, 201, 74, ${dawn * 0.12})`; ctx.fillRect(0, top, W, H); }
    ctx.restore();
  }
}
