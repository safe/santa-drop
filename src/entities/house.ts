// Houses: procedural generation, roof geometry used for collisions, and flat-shape drawing.
import { rand, pick, roundRect, type Rng } from '../util';
import type { Decor, House, HouseKind, LevelData, Theme } from '../types';

const EAVE = 10;         // roof overhang past the walls
const CHIMNEY_H = 24;    // how far the chimney rises above the roof line

// Build every house for a level up front, deterministically from the level seed.
export function generateHouses(level: LevelData, rng: Rng, length: number, groundY: number, chimneyW: number, theme: Theme):
  { houses: House[]; decor: Decor[] } {
  const houses: House[] = [];
  const decor: Decor[] = [];
  let x = 520; // first house a little after the start
  while (x < length) {
    const w = rand(rng, level.houseW[0], level.houseW[1]);
    const h = rand(rng, level.houseH[0], level.houseH[1]);
    const roofH = level.flat ? 0 : rand(rng, level.roofH[0], level.roofH[1]);
    const r = rng();
    const kind: HouseKind = r < level.naughty ? 'naughty' : r < level.naughty + level.awake ? 'awake' : 'nice';
    const house: House = {
      x, w, h, roofH, flat: level.flat, kind,
      palette: pick(rng, theme.walls),
      kidWindow: Math.floor(rng() * 4),
      chimW: chimneyW,
      chimX: x + w * (rng() < 0.5 ? 0.28 : 0.72),
      delivered: false,
      wallTop: groundY - h,
      groundY,
      chimBase: 0, chimTop: 0, signX: 0, // filled in below (need roofY of the finished house)
    };
    // Chimney sits on the roof slope; top opening is CHIMNEY_H above the roof at its centre.
    house.chimBase = roofY(house, house.chimX) + 4;
    house.chimTop = roofY(house, house.chimX) - CHIMNEY_H - (level.flat ? 0 : 4);
    house.signX = x - 12; // naughty sign stands in the front yard, at the house's left corner
    houses.push(house);
    // decor between this house and the next
    const gap = rand(rng, level.gap[0], level.gap[1]);
    if (level.decor !== 'none' && gap > 50) {
      const n = Math.floor((gap - 50) / 45);
      for (let i = 0; i < n; i++) {
        if (rng() < 0.6) decor.push({ x: x + w + 22 + i * 45 + rand(rng, -6, 6), s: rand(rng, 0.7, 1.15), type: level.decor });
      }
    }
    x += w + gap;
  }
  return { houses, decor };
}

// Y of the roof surface at world x (inside the house span incl. eaves), or Infinity outside.
export function roofY(h: House, x: number): number {
  if (x < h.x - EAVE || x > h.x + h.w + EAVE) return Infinity;
  if (h.flat) return h.wallTop;
  const mid = h.x + h.w / 2;
  const half = h.w / 2 + EAVE;
  return h.wallTop - h.roofH + (Math.abs(x - mid) / half) * h.roofH;
}

// Highest solid point of a house in [x0, x1] — used to stop the sleigh clipping buildings.
export function topInRange(h: House, x0: number, x1: number): number {
  if (x1 < h.x - EAVE || x0 > h.x + h.w + EAVE) return Infinity;
  let top = Infinity;
  for (let x = Math.max(x0, h.x - EAVE); x <= Math.min(x1, h.x + h.w + EAVE); x += 6) top = Math.min(top, roofY(h, x));
  if (x1 >= h.chimX - h.chimW / 2 && x0 <= h.chimX + h.chimW / 2) top = Math.min(top, h.chimTop);
  return top;
}

export function houseLeft(h: House): number { return h.x - EAVE; }
export function houseRight(h: House): number { return h.x + h.w + EAVE; }

export function drawHouse(ctx: CanvasRenderingContext2D, h: House, theme: Theme, time: number, showGuide: boolean): void {
  const { x, w, wallTop, groundY } = h;
  const pal = h.palette;
  // walls (run a little below the ground line; the snow drawn later covers the base)
  ctx.fillStyle = pal.wall;
  ctx.fillRect(x, wallTop, w, groundY - wallTop + 12);

  // windows: 16x16 squares; lit gold with a kid silhouette when someone is awake
  const rows = h.flat ? Math.max(1, Math.floor((groundY - wallTop - 24) / 36)) : 1;
  const cols = Math.max(2, Math.floor(w / 40));
  const win = 16;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const wx = Math.round(x + ((c + 0.5) * w) / cols - win / 2);
      const wy = Math.round(wallTop + 16 + r * 36);
      const lit = h.kind === 'awake' && (r === rows - 1) && c === h.kidWindow % cols;
      if (lit) {
        ctx.fillStyle = theme.goldGlow;
        ctx.beginPath(); ctx.arc(wx + win / 2, wy + win / 2, 17 + Math.sin(time * 4) * 1.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = theme.windowLit; ctx.fillRect(wx - 2, wy - 2, win + 4, win + 6);
        ctx.fillStyle = theme.kid; // little head + shoulders peeking out
        ctx.beginPath(); ctx.arc(wx + win / 2, wy + 6, 4, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.moveTo(wx + 1, wy + win + 4); ctx.quadraticCurveTo(wx + 1, wy + 11, wx + win / 2, wy + 11);
        ctx.quadraticCurveTo(wx + win - 1, wy + 11, wx + win - 1, wy + win + 4); ctx.closePath(); ctx.fill();
      } else {
        ctx.fillStyle = theme.windowDark; ctx.fillRect(wx, wy, win, win);
      }
    }
  }

  // chimney (drawn before the roof so the roof overlaps its base)
  const cx = h.chimX, cw = h.chimW;
  ctx.fillStyle = pal.chimney;
  ctx.fillRect(cx - cw / 2, h.chimTop, cw, h.chimBase - h.chimTop);
  ctx.fillStyle = theme.roof;
  ctx.fillRect(cx - cw / 2 - 4, h.chimTop - 6, cw + 8, 7); // snow cap / rim
  if (h.kind === 'naughty') { ctx.fillStyle = theme.naughty; ctx.fillRect(cx - cw / 2, h.chimTop + 1, cw, 4); } // red band

  // roof: snow-covered gable or flat top
  ctx.fillStyle = theme.roof;
  if (h.flat) {
    ctx.fillRect(x - 6, wallTop - 6, w + 12, 8);
  } else {
    ctx.beginPath();
    ctx.moveTo(x - EAVE, wallTop + 4); ctx.lineTo(x + w / 2, wallTop - h.roofH); ctx.lineTo(x + w + EAVE, wallTop + 4);
    ctx.closePath(); ctx.fill();
  }

  // delivered marker: a little gold star floating over the chimney
  if (h.delivered) drawStar(ctx, cx, h.chimTop - 18 + Math.sin(time * 3) * 2, 6, theme.gold);

  // aim help (Elf mode): small gold dashed marker above open chimneys
  if (showGuide && !h.delivered && h.kind !== 'awake') {
    ctx.strokeStyle = theme.goldGlow; ctx.lineWidth = 2; ctx.setLineDash([3, 4]);
    ctx.beginPath(); ctx.moveTo(cx - cw / 2 + 3, h.chimTop - 12); ctx.lineTo(cx + cw / 2 - 3, h.chimTop - 12); ctx.stroke();
    ctx.setLineDash([]);
  }
}

// Naughty-house markers (drawn in a later pass than the houses, so they stay bright through fog):
// a bold red yard sign with a grumpy face + NAUGHTY on a tall post, and a red pennant on the roof beside the chimney.
// Purely decorative: neither affects collisions.
const SIGN_W = 64, SIGN_H = 44, SIGN_POST = 24;  // board size; board bottom sits this far above the ground
export function drawNaughtyMarks(ctx: CanvasRenderingContext2D, h: House, theme: Theme, time: number): void {
  if (h.kind !== 'naughty') return;
  const sx = h.signX, bottom = h.groundY - SIGN_POST, top = bottom - SIGN_H;
  // post
  ctx.fillStyle = theme.naughtyEdge; ctx.fillRect(sx - 3, bottom - 4, 6, SIGN_POST + 8);
  ctx.fillStyle = theme.naughtyPost; ctx.fillRect(sx - 2, bottom - 4, 4, SIGN_POST + 8);
  // board: soft red glow, dark edge, red face
  ctx.fillStyle = theme.naughtyGlow;
  roundRect(ctx, sx - SIGN_W / 2 - 5, top - 5, SIGN_W + 10, SIGN_H + 10, 9); ctx.fill();
  ctx.fillStyle = theme.naughty; ctx.strokeStyle = theme.naughtyEdge; ctx.lineWidth = 3;
  roundRect(ctx, sx - SIGN_W / 2, top, SIGN_W, SIGN_H, 5); ctx.fill(); ctx.stroke();
  // grumpy face (white): slanted brows, dot eyes, frown
  const fy = top + 12;
  ctx.fillStyle = theme.naughtyText; ctx.strokeStyle = theme.naughtyText; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(sx - 7, fy, 2.2, 0, Math.PI * 2); ctx.arc(sx + 7, fy, 2.2, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(sx - 11, fy - 6); ctx.lineTo(sx - 3, fy - 3); ctx.moveTo(sx + 11, fy - 6); ctx.lineTo(sx + 3, fy - 3); ctx.stroke();
  ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.moveTo(sx - 6, fy + 8); ctx.quadraticCurveTo(sx, fy + 3, sx + 6, fy + 8); ctx.stroke();
  ctx.lineCap = 'butt';
  // NAUGHTY (cap height ~11 units)
  ctx.font = `800 16px ${theme.fontUi}`; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.fillText('NAUGHTY', sx, top + SIGN_H - 6, SIGN_W - 8);

  // roof pennant: on the ridge side of the chimney, flag pointing away from it
  const mid = h.x + h.w / 2, dir = h.chimX < mid ? 1 : -1;
  const px = h.chimX + dir * (h.chimW / 2 + 9), base = roofY(h, px) + 2, ptop = base - 34;
  ctx.fillStyle = theme.naughtyPost; ctx.fillRect(px - 1.5, ptop, 3, base - ptop);
  const flap = Math.sin(time * 5 + h.x) * 2.5;
  ctx.fillStyle = theme.naughty; ctx.strokeStyle = theme.naughtyEdge; ctx.lineWidth = 1.5; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(px, ptop); ctx.quadraticCurveTo(px + dir * 10, ptop + 3 + flap, px + dir * 20, ptop + 7 + flap);
  ctx.quadraticCurveTo(px + dir * 10, ptop + 11 + flap * 0.5, px, ptop + 15); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.lineJoin = 'miter';
}

export function drawStar(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath(); ctx.fill();
}

// Small scenery between houses.
export function drawDecor(ctx: CanvasRenderingContext2D, d: Decor, groundY: number, theme: Theme): void {
  const s = d.s;
  if (d.type === 'pine') {
    ctx.fillStyle = theme.wood; ctx.fillRect(d.x - 3 * s, groundY - 10 * s, 6 * s, 10 * s);
    for (let i = 0; i < 3; i++) {
      const by = groundY - 8 * s - i * 14 * s, hw = (20 - i * 5) * s;
      ctx.fillStyle = theme.pine;
      ctx.beginPath(); ctx.moveTo(d.x - hw, by); ctx.lineTo(d.x, by - 22 * s); ctx.lineTo(d.x + hw, by); ctx.closePath(); ctx.fill();
      ctx.fillStyle = theme.snow;
      ctx.beginPath(); ctx.moveTo(d.x - hw * 0.35, by - 15 * s); ctx.lineTo(d.x, by - 22 * s); ctx.lineTo(d.x + hw * 0.35, by - 15 * s); ctx.closePath(); ctx.fill();
    }
  } else if (d.type === 'cactus') {
    ctx.fillStyle = theme.cactus;
    roundRect(ctx, d.x - 5 * s, groundY - 40 * s, 10 * s, 40 * s, 5 * s); ctx.fill();
    roundRect(ctx, d.x - 16 * s, groundY - 30 * s, 7 * s, 16 * s, 3.5 * s); ctx.fill();
    roundRect(ctx, d.x - 16 * s, groundY - 17 * s, 14 * s, 6 * s, 3 * s); ctx.fill();
    roundRect(ctx, d.x + 9 * s, groundY - 34 * s, 7 * s, 14 * s, 3.5 * s); ctx.fill();
    roundRect(ctx, d.x + 2 * s, groundY - 23 * s, 14 * s, 6 * s, 3 * s); ctx.fill();
  } else if (d.type === 'candy') {
    ctx.lineCap = 'round'; ctx.lineWidth = 6 * s;
    ctx.strokeStyle = theme.snow;
    ctx.beginPath(); ctx.moveTo(d.x, groundY); ctx.lineTo(d.x, groundY - 36 * s); ctx.arc(d.x + 8 * s, groundY - 36 * s, 8 * s, Math.PI, 0); ctx.stroke();
    ctx.strokeStyle = theme.candy; ctx.lineWidth = 6 * s; ctx.setLineDash([5 * s, 5 * s]);
    ctx.beginPath(); ctx.moveTo(d.x, groundY); ctx.lineTo(d.x, groundY - 36 * s); ctx.arc(d.x + 8 * s, groundY - 36 * s, 8 * s, Math.PI, 0); ctx.stroke();
    ctx.setLineDash([]); ctx.lineCap = 'butt';
  }
}
