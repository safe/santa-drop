// Entry point: canvas sizing, the fixed-timestep loop, screens/menus, HUD and persistence.
import './style.css';
import { Game, VIEW_H, PORTRAIT_W } from './game';
import { LEVELS } from './levels';
import { Input } from './input';
import { unlockAudio, suspendAudio, resumeAudio, configureAudio, sfx } from './audio';
import { loadSave, writeSave } from './save';
import type { ActivePowers, BestScore, LevelData, LevelResult, ModeKey, PowerUpKind, SettingKey } from './types';
import { POWERS } from './levels';

type State = 'title' | 'howto' | 'levels' | 'playing' | 'paused' | 'complete';
type ScreenName = 'title' | 'howto' | 'levels' | 'pause' | 'complete';

declare global {
  interface Window {
    /** Tiny hook for automated tests / debugging. */
    __santa: { readonly state: State; readonly game: Game | null; start(levelIndex: number): void };
  }
}

const STEP = 1 / 120;                 // fixed simulation step (120 Hz)
const MAX_DPR = 3;
/** querySelector that fails loudly: every selector used here exists in index.html. */
function $<T extends Element = HTMLElement>(sel: string): T {
  const el = document.querySelector<T>(sel);
  if (!el) throw new Error(`Missing element: ${sel}`);
  return el;
}
const fmt = (n: number): string => Math.round(n).toLocaleString('en-US');
const level = (i: number): LevelData => {
  const L = LEVELS[i];
  if (!L) throw new Error(`No level ${i}`);
  return L;
};

const canvas = $<HTMLCanvasElement>('#game');
const ctx = canvas.getContext('2d') as CanvasRenderingContext2D; // a 2D context is always available for a fresh canvas
const save = loadSave();
configureAudio({ music: save.music, sfx: save.sfx, vibration: save.vibration });

const input = new Input(canvas, (px) => px * unitsPerPx);
input.leftHanded = save.leftHanded;

let state: State = 'title';                  // title | howto | levels | playing | paused | complete
let game: Game | null = null;                      // current level run
const demo = new Game({ level: level(0), demo: true });
let pendingLevel = 0;                 // level to start after the How-to screen
let viewW = 844, viewH = VIEW_H, renderScale = 1, unitsPerPx = 1, portrait = false, bandUnits = 0;
const portraitQuery = matchMedia('(orientation: portrait)');

// ------------------------------------------------------------------ sizing
// The world is drawn at k CSS px per world unit.
// Phones, landscape: the view is 390 units tall and as wide as the aspect allows (k = height / 390).
// Phones, portrait: it is PORTRAIT_W units wide and the extra height is sky above the town.
// Tablets / big windows: k is capped (TABLET_K*) so houses and the sleigh stay a comfortable physical size and the
// player sees more of the town ahead; the extra height becomes sky above the town, and the controls get their own
// band of snow under it (#control-band), as in portrait. The town is always anchored to the bottom edge.
const TABLET_K = 1.35;                // landscape cap (CSS px per unit): reached once the view is >= 844 units wide
const TABLET_K_PORTRAIT = 1.3;        // portrait cap: an 820px-wide iPad shows ~630 units instead of 440
const MAX_VIEW_W = 1100;              // landscape: widest view (desktop monitors)
const BANDED_MIN_H = 520;             // landscape views at least this tall (units) move the controls into a snow band
const MAX_CANVAS_PX = 4.2e6;          // backing-store budget: iPad Pro 13" (2732x2048 at DPR 2) renders at DPR ~1.75
const UI_S_MAX = 1.25;                // DOM UI scale cap (design px -> CSS px) on tablets / desktops ...
const UI_S_MAX_BIG = 1.4;             // ... rising to this on 13" iPads / monitors, so text doesn't shrink into the screen

function worldScale(cw: number, ch: number, isPortrait: boolean): number {
  // (ch / 640: squat portrait windows keep the town in the bottom third, where the menus expect it)
  if (isPortrait) return Math.min(cw / PORTRAIT_W, TABLET_K_PORTRAIT, ch / 640);
  const k = Math.max(Math.max(1, Math.min(cw / 844, TABLET_K)), cw / MAX_VIEW_W);
  return Math.min(ch / VIEW_H, k);
}

function resize(): void {
  const cw = window.innerWidth, ch = window.innerHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR, Math.sqrt(MAX_CANVAS_PX / (cw * ch)));
  const wasPortrait = portrait;
  portrait = portraitQuery.matches;   // same rule as the CSS media queries
  canvas.width = Math.round(cw * dpr);
  canvas.height = Math.round(ch * dpr);
  const k = worldScale(cw, ch, portrait);
  renderScale = (k * canvas.width) / cw;
  viewW = cw / k;
  viewH = Math.max(VIEW_H, ch / k);
  unitsPerPx = 1 / k;
  const banded = portrait || viewH >= BANDED_MIN_H;
  // DOM UI: landscape is laid out in 390px-tall design space; portrait in 375px-wide design space. Capped on big
  // screens, and kept wide / tall enough for the layouts (landscape >= 690 design px wide, portrait >= 540 tall).
  const sMax = Math.max(UI_S_MAX, Math.min(UI_S_MAX_BIG, portrait ? cw / 780 : cw / 1000));
  const s = portrait ? Math.max(0.8, Math.min(sMax, cw / 375, ch / 540))
    : Math.max(0.7, Math.min(sMax, ch / 390, cw / 690));
  // landscape menus keep their 390-tall layout, centred in the taller design space of tablets
  const oy = portrait ? 0 : Math.max(0, (ch / s - 390) / 2);
  const root = document.documentElement;
  root.style.setProperty('--s', s.toFixed(4));
  root.style.setProperty('--oy', `${oy.toFixed(1)}px`);
  root.style.setProperty('--app-w', `${cw}px`);
  root.style.setProperty('--app-h', `${ch}px`);
  root.classList.toggle('banded', banded);
  // tall, wide portrait design space (iPads): menus centre as cards instead of spreading to the screen edges
  root.classList.toggle('roomy', portrait && ch / s > 860 && cw / s > 480);
  // the controls' band of snow under the town (CSS sizes it, incl. the home-indicator inset)
  const band = banded ? $('#control-band').getBoundingClientRect().height * unitsPerPx : 0;
  demo.resize(viewW, viewH, portrait);
  if (game) game.resize(viewW, viewH, portrait, band);
  bandUnits = band;
  placeDemoSleigh();
  // rotating mid-level: pause so the new layout doesn't catch the player out (Resume continues the same run)
  if (portrait !== wasPortrait && state === 'playing') pauseGame();
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 150));
portraitQuery.addEventListener?.('change', resize);

// Portrait title: fly the demo sleigh through the gap between the logo and the button stack.
function placeDemoSleigh(): void {
  if (!portrait || state !== 'title') return;
  const top = $('.title-block').getBoundingClientRect().bottom, bottom = $('.title-buttons').getBoundingClientRect().top;
  if (bottom > top) demo.demoFrac = ((top + bottom) / 2 + 10) / window.innerHeight;  // +10: the hat sticks up more than the runners hang down
}

// ------------------------------------------------------------------ main loop
let last = performance.now(), acc = 0;
function frame(now: number): void {
  const dt = Math.min((now - last) / 1000, 0.25);
  last = now;
  const world = (state === 'playing' || state === 'paused' || state === 'complete') && game ? game : demo;
  const running = world === demo || state === 'playing';
  if (running) {
    acc += dt * world.pace;
    while (acc >= STEP) { world.update(STEP); acc -= STEP; }
  }
  ctx.setTransform(renderScale, 0, 0, renderScale, 0, 0);
  world.render(ctx, running ? acc / STEP : 1);
  if (game && state === 'playing') updateHud(game);
  requestAnimationFrame(frame);
}

// ------------------------------------------------------------------ screens
const SCREENS: readonly ScreenName[] = ['title', 'howto', 'levels', 'pause', 'complete'];
function show(name: ScreenName | 'playing'): void {
  state = name === 'pause' ? 'paused' : name;
  for (const s of SCREENS) $(`#screen-${s}`).classList.toggle('hidden', s !== name);
  $('#hud').classList.toggle('hidden', !(state === 'playing' || state === 'paused'));
  input.enabled = state === 'playing';
  if (name === 'title') { refreshTitle(); placeDemoSleigh(); }
  if (name === 'levels') buildLevels();
}

function latestLevel(): number { return Math.min(save.unlocked, LEVELS.length) - 1; }

// How to play shows once (same for both modes).
function requestLevel(i: number): void {
  if (!save.seenHowTo) { pendingLevel = i; syncHowto(); show('howto'); return; }
  startLevel(i);
}

function startLevel(i: number): void {
  game = new Game({ level: level(i), levelIndex: i, mode: save.mode, aimGuide: save.aimGuide, input, onEnd: finishLevel,
    onPowerUp: introducePowerUp });
  game.resize(viewW, viewH, portrait, bandUnits);
  input.reset();
  hudCache = {};
  $('#toast').classList.add('hidden');
  acc = 0;
  show('playing');
}

function pauseGame(): void {
  if (state !== 'playing' || !game) return;
  $('#pause-info').innerHTML = `${game.level.name} · ${game.clockText()}<br>${fmt(game.score)} points` +
    (game.comboMult() > 1 ? ` · combo x${game.comboMult()}` : '');
  syncSettings();
  show('pause');
}
function resumeGame(): void { if (state === 'paused') { acc = 0; show('playing'); } }

// ------------------------------------------------------------------ HUD
type HudValue = number | string | boolean;
let hudCache: Record<string, HudValue> = {};
function setIf<V extends HudValue>(key: string, val: V, fn: (v: V) => void): void { if (hudCache[key] !== val) { hudCache[key] = val; fn(val); } }
function updateHud(g: Game): void {
  setIf('score', g.score, (v) => { $('#hud-score').textContent = fmt(v); });
  setIf('combo', g.comboMult(), (v) => {
    const el = $('#hud-combo');
    el.classList.toggle('hidden', v < 2);
    el.textContent = `x${v}`;
    el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
  });
  setIf('clock', g.clockText(), (v) => { $('#hud-clock').textContent = v; });
  setIf('night', Math.round(g.nightFrac * 100), (v) => {
    $('#hud-night').style.width = `${v}%`;
    $('.night-bar').setAttribute('aria-valuenow', String(v));
  });
  setIf('windOn', true, () => $('#hud-wind').classList.remove('hidden'));
  setIf('wind', Math.round(g.wind / 5), () => {
    const a = $<SVGSVGElement>('#wind-arrow');
    a.style.transform = `scaleX(${g.wind < 0 ? -1 : 1})`;
    a.style.opacity = String(0.35 + Math.min(1, Math.abs(g.wind) / 60) * 0.65);
  });
  setIf('coalLeft', g.coalLeft, (v) => { $('#coal-count').textContent = String(v); $<HTMLButtonElement>('#btn-coal').disabled = v <= 0; $('#btn-coal').setAttribute('aria-label', `Coal, ${v} left`); });
  setIf('coal', g.coal, (v) => {
    $('#btn-present').classList.toggle('on', !v); $('#btn-present').setAttribute('aria-pressed', String(!v));
    $('#btn-coal').classList.toggle('on', v); $('#btn-coal').setAttribute('aria-pressed', String(v));
    $('#btn-drop').classList.toggle('coal', v);
    $('#btn-drop').setAttribute('aria-label', v ? 'Drop coal' : 'Drop present');
  });
  updatePowerChips(g.powers);
  setIf('cool', Math.round((g.cooldown / 0.25) * 20), (v) => { $('#drop-cooldown').style.height = `${v * 5}%`; });
  setIf('knob', Math.round(g.sleigh.y), (v) => {
    const f = Math.max(0, Math.min(1, (v - g.minY) / (g.maxY - g.minY)));
    $('#drag-knob').style.top = `${12 + f * 76}%`;
  });
}

// ------------------------------------------------------------------ power-ups (HUD chips + one-time toast)
const POWER_ICONS: Record<PowerUpKind, string> = {
  nose: '<path d="M-4 -3 L-8 -10 M-6 -7 L-10 -6 M4 -3 L8 -10 M6 -7 L10 -6" stroke="#c98a4b" stroke-width="2" stroke-linecap="round" fill="none"/><ellipse cx="0" cy="0" rx="6" ry="5.5" fill="#c98a4b"/><circle cx="0" cy="5" r="5" fill="#ff4b5c" opacity="0.35"/><circle cx="0" cy="5" r="3.2" fill="#ff4b5c"/>',
  turbo: '<path d="M2 -10 L-6 2 L-1 2 L-3 10 L6 -3 L1 -3 Z" fill="#ffc94a"/>',
  magnet: '<path d="M-5 -7 V0 A5 5 0 0 0 5 0 V-7" stroke="#d7263d" stroke-width="4.5" fill="none"/><rect x="-7.3" y="-10" width="4.6" height="3.5" fill="#f4f7ff"/><rect x="2.7" y="-10" width="4.6" height="3.5" fill="#f4f7ff"/>',
  sack: '<circle cx="0" cy="2" r="8" fill="#1f6f50"/><rect x="-3" y="-7" width="6" height="3" fill="#ffc94a"/><rect x="-3.5" y="-11" width="7" height="4.5" rx="1" fill="#d7263d"/>',
  cocoa: '<rect x="-7" y="-4" width="11" height="12" rx="3" fill="#f4f7ff"/><path d="M4 -1 a3.5 3.5 0 0 1 0 6" stroke="#f4f7ff" stroke-width="2" fill="none"/><rect x="-5.5" y="-3" width="8" height="2.5" fill="#7a4a2e"/><path d="M-4 -6 q-2 -2 0 -4 M0 -6 q-2 -2 0 -4" stroke="#c9d4f5" stroke-width="1.5" fill="none" stroke-linecap="round"/>',
};
const iconSvg = (k: PowerUpKind, size: number): string =>
  `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="-11 -11 22 22">${POWER_ICONS[k]}</svg>`;
const TOASTS: Record<PowerUpKind, string> = {
  nose: 'Glowing nose! Chimneys light up',
  turbo: 'Turbo! Points x1.5',
  magnet: 'Present magnet! Drops drift to chimneys',
  sack: 'Sack of plenty! Next 3 drops x3',
  cocoa: 'Hot cocoa! Dawn waits 15 minutes',
};
type TimedPower = keyof ActivePowers;
const CHIPS: readonly { kind: TimedPower; full: number; label: (v: number) => string; name: string }[] = [
  { kind: 'nose', full: POWERS.nose, label: () => 'Nose', name: 'Glowing nose' },
  { kind: 'turbo', full: POWERS.turbo, label: () => 'Turbo x1.5', name: 'Turbo' },
  { kind: 'magnet', full: POWERS.magnet, label: () => 'Magnet', name: 'Present magnet' },
  { kind: 'sack', full: POWERS.sackDrops, label: (v) => `Sack · ${v} left`, name: 'Sack of plenty' },
];
const RING = 2 * Math.PI * 12;
const chipEls = new Map<TimedPower, { el: HTMLElement; fill: SVGCircleElement; text: HTMLElement }>();
for (const c of CHIPS) {
  const el = document.createElement('div');
  el.className = 'power-chip hidden';
  el.dataset.kind = c.kind;
  el.innerHTML = `<span class="ring"><svg aria-hidden="true" width="28" height="28" viewBox="0 0 28 28" style="transform:rotate(-90deg)">` +
    `<circle class="track" cx="14" cy="14" r="12" fill="none" stroke-width="3"/>` +
    `<circle class="fill" cx="14" cy="14" r="12" fill="none" stroke-width="3" stroke-linecap="round" stroke-dasharray="${RING.toFixed(2)}"/></svg>` +
    `<svg aria-hidden="true" width="18" height="18" viewBox="-11 -11 22 22" style="left:5px;top:5px">${POWER_ICONS[c.kind]}</svg></span><span class="label"></span>`;
  $('#hud-powers').appendChild(el);
  chipEls.set(c.kind, { el, fill: el.querySelector<SVGCircleElement>('.fill')!, text: el.querySelector<HTMLElement>('.label')! });
}

function updatePowerChips(p: ActivePowers): void {
  for (const c of CHIPS) {
    const v = p[c.kind], chip = chipEls.get(c.kind);
    if (!chip) continue;
    setIf(`pw-${c.kind}`, v > 0, (on) => {
      chip.el.classList.toggle('hidden', !on);
      if (on) { chip.el.classList.remove('pop'); void chip.el.offsetWidth; chip.el.classList.add('pop'); }
    });
    if (v <= 0) continue;
    // timed power-ups drain continuously; the sack drains per drop
    setIf(`pwv-${c.kind}`, c.kind === 'sack' ? v : Math.round(v * 20) / 20, (val) => {
      chip.fill.style.strokeDashoffset = (RING * (1 - Math.min(1, val / c.full))).toFixed(2);
      chip.el.classList.toggle('low', c.kind !== 'sack' && val < 2);
    });
    setIf(`pwl-${c.kind}`, c.label(v), (t) => { chip.text.textContent = t; chip.el.setAttribute('aria-label', `${c.name} active`); });
  }
}

// First time each kind is collected: a small toast, remembered in save data.
function introducePowerUp(kind: PowerUpKind): void {
  if (save.seenPowerUps.includes(kind)) return;
  save.seenPowerUps.push(kind);
  writeSave(save);
  const t = $('#toast');
  t.innerHTML = `<span class="icon">${iconSvg(kind, 20)}</span><span>${TOASTS[kind]}</span>`;
  t.classList.add('hidden'); void t.offsetWidth; t.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add('hidden'), 2800);
}
let toastTimer: ReturnType<typeof setTimeout> | undefined;

// ------------------------------------------------------------------ level end
const STAR_PATH = 'M8 1 L10 6 L15 6 L11 9.5 L12.5 15 L8 11.5 L3.5 15 L5 9.5 L1 6 L6 6 Z';
function starSvg(filled: boolean, size: number, extra = ''): string {
  return filled
    ? `<svg aria-hidden="true" ${extra} width="${size}" height="${size}" viewBox="0 0 16 16"><path d="${STAR_PATH}" fill="#ffc94a" stroke="#c99a1f" stroke-width="0.6" stroke-linejoin="round"/></svg>`
    : `<svg aria-hidden="true" ${extra} width="${size}" height="${size}" viewBox="0 0 16 16"><path d="M8 1.8 L9.9 6.4 L14.6 6.4 L10.8 9.6 L12.2 14.3 L8 11.6 L3.8 14.3 L5.2 9.6 L1.4 6.4 L6.1 6.4 Z" fill="none" stroke="#c9d4f5" stroke-width="1" stroke-linejoin="round"/></svg>`;
}

function finishLevel(res: LevelResult): void {
  if (!game) return;
  const L = level(res.levelIndex);
  const prev: BestScore = save.best[L.id] || { score: 0, stars: 0 };
  const newBest = res.score > prev.score;
  save.best[L.id] = { score: Math.max(prev.score, res.score), stars: Math.max(prev.stars, res.stars) };
  if (res.stars >= 1) save.unlocked = Math.max(save.unlocked, Math.min(LEVELS.length, res.levelIndex + 2));
  writeSave(save);
  sfx.fanfare();

  const st = res.stats;
  const targets = game.houses.filter((h) => h.kind !== 'awake').length;
  $('#done-title').textContent = `${L.name} delivered!`;
  $('#done-sub').textContent = `Stop ${res.levelIndex + 1} of ${LEVELS.length} · ${res.mode === 'elf' ? 'Elf' : 'Santa'} mode · ${st.chimneys + st.perfects} of ${targets} chimneys`;
  const stars = $('#done-stars');
  stars.setAttribute('aria-label', `${res.stars} of 3 stars`);
  stars.innerHTML = [58, 76, 58].map((sz, i) => starSvg(i < res.stars, sz, i < res.stars ? `class="pop" style="animation-delay:${0.2 + i * 0.25}s"` : '')).join('');
  $('#done-points').textContent = fmt(res.score);
  $('#done-newbest').classList.toggle('hidden', !newBest || res.score === 0);

  // [name, detail, value, detail is raw HTML, value class]
  const rows: [string, string, number, boolean?, string?][] = [
    ['Chimneys', `${st.chimneys} × 200`, st.chimneyPts],
    ['Perfects', `${st.perfects} × 300`, st.perfectPts],
    ['Combo bonus', `<span class="chip">best x${Math.min(4, Math.max(1, st.bestCombo))}</span>`, st.comboPts, true],
    ['Coal for naughty houses', `${st.coal}`, st.coalPts],
    ['Roofs', `${st.roofs} × 50`, st.roofPts],
    ['Power-ups', `${st.powerUps}${st.boostPts > 0 ? ' · turbo x1.5' : ''}`, st.boostPts, false, st.boostPts > 0 ? '' : 'muted'],
    ['Missed', `${st.misses}`, 0, false, 'muted'],
  ];
  rows.push(['Penalties', `${st.penalties}`, st.penaltyPts, false, st.penaltyPts < 0 ? 'bad' : 'muted']);
  $('#breakdown-rows').innerHTML = rows.map(([name, detail, val, raw, cls]) =>
    `<div class="brow"><b>${name}</b>${raw ? detail : `<span class="detail">${detail}</span>`}<span class="val ${cls || ''}">${val < 0 ? '−' + fmt(-val) : fmt(val)}</span></div>`).join('');
  $('#breakdown-total').textContent = fmt(res.score);
  const nextT = L.stars.find((t) => res.score < t);
  const starIcon = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16"><path d="' + STAR_PATH + '" fill="#ffc94a"/></svg>';
  if (nextT) {
    const n = L.stars.indexOf(nextT) + 1;
    $('#next-star-text').innerHTML = `${starIcon} Hit ${fmt(nextT)} for ${n} star${n > 1 ? 's' : ''}`;
    $('#next-star-fill').style.width = `${Math.round((res.score / nextT) * 100)}%`;
  } else {
    $('#next-star-text').innerHTML = `${starIcon} All 3 stars. Wonderful!`;
    $('#next-star-fill').style.width = '100%';
  }
  const hasNext = res.levelIndex + 1 < LEVELS.length && save.unlocked > res.levelIndex + 1;
  const next = $('#btn-next');
  next.classList.toggle('hidden', !hasNext);
  if (hasNext) next.setAttribute('aria-label', `Next: ${level(res.levelIndex + 1).name}`);
  $('#btn-retry').className = hasNext ? 'btn btn-cream' : 'btn btn-red';
  show('complete');
}

// ------------------------------------------------------------------ title / levels
function refreshTitle(): void {
  const best = Math.max(0, ...Object.values(save.best).map((b) => b.score));
  $('#title-best').classList.toggle('hidden', best <= 0);
  $('#title-best-text').textContent = `Best ${fmt(best)}`;
  const on = save.music || save.sfx;
  $('#btn-sound').setAttribute('aria-pressed', String(on));
  $('#btn-sound').setAttribute('aria-label', on ? 'Sound on' : 'Sound off');
  syncMode();
}

const MODE_HINTS: Record<ModeKey, string> = { elf: 'Shows where your present will land', santa: 'No aim line — trust your eye' };
function syncMode(): void {
  document.querySelectorAll<HTMLElement>('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === save.mode)));
  document.querySelectorAll<HTMLElement>('.mode-hint').forEach((p) => { p.textContent = MODE_HINTS[save.mode]; });
}

// Small round icons for each stop on the route.
const LEVEL_ICONS: Record<string, string> = {
  village: '<rect x="0" y="52" width="72" height="20" fill="#f4f7ff"/><rect x="18" y="34" width="30" height="22" fill="#7a3b2e"/><path d="M13 36 L33 20 L53 36 Z" fill="#f4f7ff"/><rect x="38" y="20" width="6" height="10" fill="#5c2b22"/><rect x="24" y="42" width="8" height="8" fill="#ffc94a"/><path d="M54 56 L60 40 L66 56 Z" fill="#1f6f50"/>',
  mountain: '<path d="M-4 60 L24 18 L40 40 L50 28 L78 60 Z" fill="#2f5d8a"/><path d="M24 18 L31 29 L26 27 L20 31 L17 29 Z M50 28 L56 37 L50 35 L46 37 Z" fill="#f4f7ff"/><rect x="0" y="56" width="72" height="16" fill="#f4f7ff"/><rect x="40" y="44" width="16" height="12" fill="#7a3b2e"/><path d="M37 46 L48 38 L59 46 Z" fill="#f4f7ff"/>',
  city: '<rect x="8" y="24" width="16" height="36" fill="#2f5d8a"/><rect x="28" y="12" width="18" height="48" fill="#5b4a7a"/><rect x="50" y="30" width="14" height="30" fill="#24476b"/><g fill="#ffc94a"><rect x="12" y="30" width="4" height="4"/><rect x="33" y="20" width="4" height="4"/><rect x="38" y="34" width="4" height="4"/><rect x="54" y="38" width="4" height="4"/></g><rect x="0" y="58" width="72" height="14" fill="#f4f7ff"/>',
  desert: '<circle cx="50" cy="22" r="8" fill="#fff3c4"/><rect x="0" y="54" width="72" height="18" fill="#e3c48f"/><rect x="14" y="36" width="28" height="20" fill="#b8764a"/><rect x="12" y="33" width="32" height="5" fill="#f4e6c8"/><rect x="20" y="42" width="7" height="7" fill="#2a3a66"/><rect x="52" y="34" width="6" height="22" rx="3" fill="#1f6f50"/><rect x="46" y="40" width="5" height="9" rx="2.5" fill="#1f6f50"/>',
  northpole: '<g fill="#d7263d"><rect x="32" y="20" width="8" height="5"/><rect x="32" y="31" width="8" height="5"/><rect x="32" y="42" width="8" height="5"/></g><rect x="32" y="25" width="8" height="6" fill="#f4f7ff"/><rect x="32" y="36" width="8" height="6" fill="#f4f7ff"/><rect x="32" y="47" width="8" height="9" fill="#f4f7ff"/><circle cx="36" cy="13" r="6" fill="#ffc94a"/><path d="M8 56 L14 40 L20 56 Z" fill="#1f6f50"/><path d="M52 56 L58 42 L64 56 Z" fill="#1f6f50"/><rect x="0" y="56" width="72" height="16" fill="#f4f7ff"/>',
};
const LOCK = '<span class="lock" aria-hidden="true"><svg width="14" height="16" viewBox="0 0 14 16"><path d="M3.5 7 V5 a3.5 3.5 0 0 1 7 0 V7" stroke="#c9d4f5" stroke-width="2" fill="none"/><rect x="1" y="7" width="12" height="8" rx="2" fill="#c9d4f5"/></svg></span>';

function buildLevels(): void {
  const wrap = $('#level-stops');
  wrap.innerHTML = '';
  let total = 0;
  LEVELS.forEach((L, i) => {
    const best = save.best[L.id] || { score: 0, stars: 0 };
    total += best.stars;
    const locked = i >= save.unlocked;
    const current = !locked && i === latestLevel() && best.stars < 3;
    const el = document.createElement('button');
    el.className = 'stop' + (locked ? ' locked' : '') + (current ? ' current' : '');
    el.disabled = locked;
    el.setAttribute('aria-label', locked ? `${L.name}, locked. Finish ${level(i - 1).name} to open`
      : `${L.name}, ${best.stars} of 3 stars${best.score ? `, best ${fmt(best.score)}` : ''}. Play`);
    el.innerHTML =
      (current ? '<span class="flag" aria-hidden="true">Next stop</span>' : '') +
      `<span class="disc"><svg aria-hidden="true" width="72" height="72" viewBox="0 0 72 72">${LEVEL_ICONS[L.id] ?? ''}</svg></span>` +
      (locked ? LOCK : '') +
      `<span class="name">${L.name}</span>` +
      `<span class="stars" aria-hidden="true">${[0, 1, 2].map((k) => starSvg(k < best.stars, 16)).join('')}</span>` +
      `<span class="best">${locked ? 'Locked' : best.score ? `Best ${fmt(best.score)}` : 'Not played'}</span>`;
    if (!locked) el.addEventListener('click', () => { sfx.click(); requestLevel(i); });
    wrap.appendChild(el);
  });
  $('#levels-stars').textContent = `${total} / ${LEVELS.length * 3}`;
}

// ------------------------------------------------------------------ settings
// data-setting attributes in index.html name boolean SaveData keys.
const settingOf = (b: HTMLElement): SettingKey => b.dataset.setting as SettingKey;
function syncSettings(): void {
  document.querySelectorAll<HTMLElement>('.switch-row').forEach((b) => b.setAttribute('aria-checked', String(!!save[settingOf(b)])));
  syncMode();
}
function applySettings(): void {
  configureAudio({ music: save.music, sfx: save.sfx, vibration: save.vibration });
  input.leftHanded = save.leftHanded;
  $('#hud').classList.toggle('lefty', save.leftHanded);
  $('#howto-side').textContent = save.leftHanded ? 'Use the right side.' : 'Use the left side.';
  writeSave(save);
}
function syncHowto(): void {
  $('#btn-aimguide').setAttribute('aria-pressed', String(save.aimGuide));
  $('#screen-howto').classList.toggle('elf', save.mode === 'elf');  // Elf adds the "follow the dotted line" tip
}

// ------------------------------------------------------------------ wiring
const on = (sel: string, ev: string, fn: (e: Event) => void): void => $(sel).addEventListener(ev, fn);
on('#btn-play', 'click', () => { sfx.click(); requestLevel(latestLevel()); });
on('#btn-levels', 'click', () => { sfx.click(); show('levels'); });
on('#btn-levels-back', 'click', () => { sfx.click(); show('title'); });
on('#btn-howto-ok', 'click', () => { sfx.click(); save.seenHowTo = true; writeSave(save); startLevel(pendingLevel); });
on('#btn-aimguide', 'click', () => { save.aimGuide = !save.aimGuide; syncHowto(); writeSave(save); sfx.click(); });
on('#btn-sound', 'click', () => {
  const nowOn = !(save.music || save.sfx);
  save.music = nowOn; save.sfx = nowOn; applySettings(); refreshTitle(); sfx.click();
});
document.querySelectorAll<HTMLElement>('[data-mode]').forEach((b) => b.addEventListener('click', () => {
  save.mode = b.dataset.mode as ModeKey; // data-mode is 'elf' | 'santa' in index.html
  writeSave(save); syncMode(); sfx.click();
}));
document.querySelectorAll<HTMLElement>('.switch-row').forEach((b) => b.addEventListener('click', () => {
  const k = settingOf(b); save[k] = !save[k]; applySettings(); syncSettings(); sfx.click();
}));

on('#btn-pause', 'click', () => { sfx.click(); pauseGame(); });
on('#btn-resume', 'click', () => { sfx.click(); resumeGame(); });
on('#btn-restart', 'click', () => { sfx.click(); if (game) startLevel(game.levelIndex); });
on('#btn-quit', 'click', () => { sfx.click(); game = null; show('levels'); });
on('#btn-next', 'click', () => { sfx.click(); if (game) startLevel(game.levelIndex + 1); });
on('#btn-retry', 'click', () => { sfx.click(); if (game) startLevel(game.levelIndex); });
on('#btn-done-levels', 'click', () => { sfx.click(); game = null; show('levels'); });

// DROP fires on pointerdown for responsiveness
const dropBtn = $('#btn-drop');
dropBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (state !== 'playing') return;
  input.drops++;
  dropBtn.classList.add('pressed');
});
['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => dropBtn.addEventListener(ev, () => dropBtn.classList.remove('pressed')));
dropBtn.addEventListener('click', (e) => { if (e.detail === 0 && state === 'playing') input.drops++; }); // keyboard activation
on('#btn-present', 'click', () => game && game.setCoal(false));
on('#btn-coal', 'click', () => game && game.setCoal(true));
input.handlers.coal = () => game && game.toggleCoal();
input.handlers.pause = () => { if (state === 'playing') pauseGame(); else if (state === 'paused') resumeGame(); };

// iOS: block page scroll, pinch and double-tap zoom, long-press menus
// (the portrait level list scrolls, so touches inside it are left alone)
document.addEventListener('touchmove', (e) => {
  if (!(portrait && e.target instanceof Element && e.target.closest('.scroll-y'))) e.preventDefault();
}, { passive: false });
canvas.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
['gesturestart', 'gesturechange', 'dblclick', 'contextmenu'].forEach((ev) => document.addEventListener(ev, (e) => e.preventDefault()));
let lastTouchEnd = 0;
document.addEventListener('touchend', (e) => {
  const now = Date.now();
  if (now - lastTouchEnd < 300 && e.target === canvas) e.preventDefault();
  lastTouchEnd = now;
}, { passive: false });

// Audio may only start from a user gesture
['pointerdown', 'touchend', 'keydown', 'click'].forEach((ev) => window.addEventListener(ev, unlockAudio, { passive: true }));

// Pause when the tab/app is hidden
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { pauseGame(); suspendAudio(); } else { resumeAudio(); last = performance.now(); }
});
window.addEventListener('blur', () => pauseGame());

applySettings();
syncSettings();
resize();
show('title');
requestAnimationFrame((t) => { last = t; frame(t); });

// Expose a tiny hook for automated tests / debugging.
window.__santa = { get state() { return state; }, get game() { return game; }, start: (i: number) => startLevel(i) };
