// Unified touch / mouse / keyboard input.
//  - Drag on the left ~55% of the screen (right side when left-handed): relative altitude control (accumulated in logical units).
//  - Tap on the right side or the DROP button: drop.
//  - Elf mode (fixed height, tapToDrop): no drag zone; a tap anywhere on the game drops.
//  - Keys: Up/Down/W/S fly, Space drop, C coal toggle, P/Esc pause.
export interface InputHandlers { pause: (() => void) | null; coal: (() => void) | null }

const KEYS = ['arrowup', 'arrowdown', 'w', 's', ' ', 'c', 'p', 'escape'];

export class Input {
  readonly surface: HTMLElement;
  readonly toLogical: (px: number) => number; // px -> logical units scale fn
  dragDY = 0;              // pending altitude change (logical units)
  axis = 0;                // keyboard axis -1..1
  drops = 0;               // queued drop requests
  enabled = false;
  leftHanded = false;      // swaps the drag zone and the tap-to-drop zone
  tapToDrop = false;       // Elf mode: the whole screen is a drop button (no altitude dragging)
  handlers: InputHandlers = { pause: null, coal: null };
  private _drag: { id: number; lastY: number } | null = null;
  private readonly _keys = new Set<string>();

  constructor(surface: HTMLElement, toLogical: (px: number) => number) {
    this.surface = surface;
    this.toLogical = toLogical;

    surface.addEventListener('pointerdown', (e) => this._down(e));
    window.addEventListener('pointermove', (e) => this._move(e));
    window.addEventListener('pointerup', (e) => this._up(e));
    window.addEventListener('pointercancel', (e) => this._up(e));
    window.addEventListener('keydown', (e) => this._key(e, true));
    window.addEventListener('keyup', (e) => this._key(e, false));
    window.addEventListener('blur', () => { this._keys.clear(); this._drag = null; this.axis = 0; });
  }

  private _down(e: PointerEvent): void {
    if (!this.enabled) return;
    e.preventDefault();
    const fx = e.clientX / window.innerWidth;
    if (!this.tapToDrop && (this.leftHanded ? fx > 0.45 : fx < 0.55)) {
      this._drag = { id: e.pointerId, lastY: e.clientY };
      try { this.surface.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    } else {
      this.drops++;
    }
  }
  private _move(e: PointerEvent): void {
    if (!this._drag || e.pointerId !== this._drag.id) return;
    this.dragDY += this.toLogical(e.clientY - this._drag.lastY);
    this._drag.lastY = e.clientY;
  }
  private _up(e: PointerEvent): void {
    if (this._drag && e.pointerId === this._drag.id) this._drag = null;
  }
  private _key(e: KeyboardEvent, down: boolean): void {
    const k = e.key.toLowerCase();
    if (KEYS.includes(k)) {
      if (this.enabled || k === 'p' || k === 'escape') e.preventDefault();
    } else return;
    if (down && !e.repeat) {
      if (k === ' ' && this.enabled) this.drops++;
      if (k === 'c' && this.enabled && this.handlers.coal) this.handlers.coal();
      if ((k === 'p' || k === 'escape') && this.handlers.pause) this.handlers.pause();
    }
    if (down) this._keys.add(k); else this._keys.delete(k);
    const up = this._keys.has('arrowup') || this._keys.has('w');
    const dn = this._keys.has('arrowdown') || this._keys.has('s');
    this.axis = (dn ? 1 : 0) - (up ? 1 : 0);
  }

  // Called by the game each step.
  consumeDrag(): number { const d = this.dragDY; this.dragDY = 0; return d; }
  consumeDrops(): number { const n = this.drops; this.drops = 0; return n; }
  reset(): void { this.dragDY = 0; this.drops = 0; this._drag = null; }
}
