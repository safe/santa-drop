// Fog/dimming layer (Mountain Pass, North Pole) and the Glowing-nose spotlight that cuts through it.
// The fog is painted into a small offscreen canvas so light "holes" can be punched out with soft edges.
import type { House, Theme } from '../types';

export interface Light { x: number; y: number; r: number }  // screen space

const RES = 0.5;   // offscreen resolution (fog is soft, so half-res is plenty)
let layer: { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null = null;

function getLayer(W: number, H: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (!layer) {
    const canvas = document.createElement('canvas');
    const c = canvas.getContext('2d');
    if (!c) return null;
    layer = { canvas, ctx: c };
  }
  const w = Math.ceil(W * RES), h = Math.ceil(H * RES);
  if (layer.canvas.width !== w || layer.canvas.height !== h) { layer.canvas.width = w; layer.canvas.height = h; }
  return layer;
}

/** Fog over the whole view (heavier toward the ground), with drifting wisps and soft holes where light shines. */
// top: world y of the view's top edge (ctx is in world space); lights are relative to that top-left corner.
// groundBottom: view y of world y 390 (the landscape bottom edge), which the fog banks are hung from.
export function drawFog(ctx: CanvasRenderingContext2D, W: number, H: number, top: number, camX: number, time: number, strength: number,
  lights: readonly Light[], theme: Theme, groundBottom = H): void {
  if (strength <= 0) return;
  const L = getLayer(W, H);
  if (!L) return;
  const c = L.ctx;
  c.setTransform(RES, 0, 0, RES, 0, 0);
  c.globalCompositeOperation = 'source-over';
  c.clearRect(0, 0, W, H);
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgba(0,0,0,0.55)'); g.addColorStop(0.45, 'rgba(0,0,0,0.9)'); g.addColorStop(1, 'rgba(0,0,0,1)');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.globalCompositeOperation = 'source-in';
  c.fillStyle = theme.fog; c.fillRect(0, 0, W, H);
  c.globalCompositeOperation = 'source-over';
  // flat drifting fog banks
  c.fillStyle = theme.fogWisp; c.globalAlpha = 0.5;
  const span = W + 400;
  for (let i = 0; i < 7; i++) {
    const x = ((((i * 311 - camX * 0.5 - time * 12) % span) + span) % span) - 200;
    const y = groundBottom - 240 + ((i * 53) % 170);   // banks hang over the town, measured up from 54 units under it
    c.beginPath(); c.ellipse(x, y, 110 + (i % 3) * 40, 12 + (i % 2) * 6, 0, 0, Math.PI * 2); c.fill();
  }
  c.globalAlpha = 1;
  // light holes
  c.globalCompositeOperation = 'destination-out';
  for (const l of lights) {
    const rg = c.createRadialGradient(l.x, l.y, 0, l.x, l.y, l.r);
    rg.addColorStop(0, 'rgba(0,0,0,1)'); rg.addColorStop(0.55, 'rgba(0,0,0,0.85)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = rg; c.beginPath(); c.arc(l.x, l.y, l.r, 0, Math.PI * 2); c.fill();
  }
  c.globalCompositeOperation = 'source-over';
  ctx.save();
  ctx.globalAlpha = strength;
  ctx.drawImage(L.canvas, 0, top, W, H);
  ctx.restore();
}

/**
 * Glowing-nose spotlight (world space): warm pools of light on the chimneys ahead plus a soft beam
 * from the nose to the next one. `k` fades it in/out (0..1).
 */
export function drawSpotlights(ctx: CanvasRenderingContext2D, targets: readonly House[], nose: { x: number; y: number },
  k: number, time: number, theme: Theme): void {
  if (k <= 0 || targets.length === 0) return;
  ctx.save();
  ctx.globalAlpha = k;
  const first = targets[0]!;
  // beam: narrow at the nose, wide at the chimney
  const bx = first.chimX, by = first.chimTop;
  const dx = bx - nose.x, dy = by - nose.y, len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;
  const grad = ctx.createLinearGradient(nose.x, nose.y, bx, by);
  grad.addColorStop(0, theme.noseGlow); grad.addColorStop(1, 'rgba(255, 220, 140, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(nose.x + nx * 3, nose.y + ny * 3); ctx.lineTo(bx + nx * 34, by + ny * 34);
  ctx.lineTo(bx - nx * 34, by - ny * 34); ctx.lineTo(nose.x - nx * 3, nose.y - ny * 3); ctx.closePath(); ctx.fill();
  // pools of light on each chimney ahead
  for (const h of targets) {
    const r = 34 + Math.sin(time * 5 + h.x) * 3;
    const rg = ctx.createRadialGradient(h.chimX, h.chimTop, 0, h.chimX, h.chimTop, r);
    rg.addColorStop(0, theme.spotlight); rg.addColorStop(1, 'rgba(255, 220, 140, 0)');
    ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(h.chimX, h.chimTop, r, 0, Math.PI * 2); ctx.fill();
    // little bobbing marker above the opening
    const y = h.chimTop - 26 + Math.sin(time * 6 + h.x) * 3;
    ctx.fillStyle = theme.gold;
    ctx.beginPath(); ctx.moveTo(h.chimX - 6, y - 5); ctx.lineTo(h.chimX + 6, y - 5); ctx.lineTo(h.chimX, y + 3); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}
