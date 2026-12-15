// Shared data shapes used across modules.

export type ModeKey = 'elf' | 'santa';
export type BackdropStyle = 'hills' | 'mountains' | 'skyline' | 'dunes' | 'aurora';
export type DecorType = 'pine' | 'cactus' | 'candy' | 'none';
export type Range = readonly [min: number, max: number];

export interface WallPalette { wall: string; chimney: string }

/** Every colour + font used by the canvas renderer. */
export interface Theme {
  sky: string; skyTop: string; star: string; moon: string; moonCrater: string;
  hillFar: string; hill: string; skyline: string; skylineWindow: string;
  aurora: readonly [string, string];
  windStreak: string; snow: string; snowShade: string; ground: string;
  /** Portrait control band under the town: trodden-path / drift shading and footprints (tints over `ground`). */
  yardShade: string; footprint: string;
  text: string; muted: string; red: string; redShadow: string; gold: string; goldGlow: string; pine: string;
  walls: readonly WallPalette[];
  roof: string; windowDark: string; windowLit: string; kid: string; door: string;
  sign: string; signEdge: string; signFace: string; wood: string;
  reindeer: string; nose: string; skin: string; beard: string; sack: string;
  presents: readonly string[];
  ribbon: string; coal: string; coalEdge: string; coalShine: string;
  cactus: string; candy: string; aim: string; aimTarget: string;
  good: string; bad: string; neutral: string;
  bubble: string; bubbleEdge: string; bubbleGlow: string; spotlight: string; noseGlow: string;
  fog: string; fogWisp: string; speedLine: string;
  cocoa: string; mug: string; magnet: string; magnetTip: string;
  bird: string; birdWing: string; beak: string;
  plane: string; planeWindow: string; planeLightL: string; planeLightR: string; warn: string;
  fontTitle: string; fontUi: string;
}

export interface LevelData {
  id: string;
  name: string;
  seed: number;
  /** Sleigh forward speed (units/s). */
  speed: number;
  /** Seconds of real time from 10:00 PM to 6:00 AM. */
  duration: number;
  houseW: Range; houseH: Range; roofH: Range; gap: Range;
  /** Flat-roofed buildings. */
  flat: boolean;
  /** Chance a house is naughty (wants coal) / has a kid awake (don't drop). */
  naughty: number; awake: number;
  /** Max wind gust acceleration in Santa mode. */
  wind: number;
  /** Score needed for 1/2/3 stars. */
  stars: readonly [number, number, number];
  backdrop: BackdropStyle;
  decor: DecorType;
  /** Per-level overrides merged over THEME. */
  palette?: Partial<Theme>;
  /** Relative spawn weight of each power-up kind. */
  powerUps: Readonly<Record<PowerUpKind, number>>;
  /** Fog/dimming layer opacity (0 = none); the glowing nose cuts through it. */
  fog: number;
  /** Seconds between bird flocks (Santa mode; Elf mode stretches this). */
  birdGap: Range;
  /** Planes cross high (Santa mode). */
  planes: boolean;
  /** Hitting the side of a tall building stuns (Santa mode) instead of the gentle bump. */
  sideStun: boolean;
  /**
   * Elf mode: world y the sleigh flies at (fixed height, no steering). Must keep the runners well above the
   * tallest possible chimney top on the level: GROUND_Y - houseH[1] - roofH[1] - 28 (flat roofs: - houseH[1] - 24),
   * using elfHouseH when set.
   */
  elfHeight: number;
  /** Elf mode: wall height range used instead of houseH (same layout, shorter buildings). */
  elfHouseH?: Range;
}

export type PowerUpKind = 'nose' | 'turbo' | 'magnet' | 'sack' | 'cocoa';

/** A floating gift-bubble pickup (world space). */
export interface PowerUp { x: number; y: number; kind: PowerUpKind; ph: number; taken: boolean }

/** Remaining time (s) of each timed power-up, plus sack drops left. */
export interface ActivePowers { nose: number; turbo: number; magnet: number; sack: number }

export interface Bird { x: number; y: number; vx: number; vy: number; ph: number }
export interface Flock { birds: Bird[]; hit: boolean }
/** warn > 0: only the edge chevron shows; then the plane flies in from the right edge. */
export interface Plane { x: number; y: number; vx: number; warn: number; hit: boolean; live: boolean }

export interface ModeConfig { chimneyW: number; penalties: boolean; wind: boolean; aimGuide: boolean }

export type HouseKind = 'nice' | 'naughty' | 'awake';

export interface House {
  x: number; w: number; h: number; roofH: number; flat: boolean; kind: HouseKind;
  palette: WallPalette;
  kidWindow: number;
  chimW: number; chimX: number; chimBase: number; chimTop: number;
  delivered: boolean;
  wallTop: number; groundY: number;
  signX: number;
}

export interface Decor { x: number; s: number; type: DecorType }

export type PresentKind = 'present' | 'coal';

export interface Present {
  x: number; y: number; prevX: number; prevY: number;
  vx: number; vy: number;
  kind: PresentKind; color: string;
  rot: number; vr: number;
  alive: boolean;
  /** Dropped during Turbo: points x1.5. */
  boost: boolean;
  /** Extra present from the Sack of plenty: missing with it doesn't break the combo. */
  extra: boolean;
}

/** Point + velocity: what stepPresent() integrates (a Present, or a throwaway prediction). */
export interface Ballistic { x: number; y: number; vx: number; vy: number }

export interface Sleigh {
  x: number; y: number; prevX: number; prevY: number; targetY: number; vy: number; bonkTimer: number;
  /** Seconds left of the bird-hit wobble / stun (no steering or dropping). */
  wobble: number; stun: number;
}

export interface BurstParticle {
  ray?: false; x: number; y: number; vx: number; vy: number; life: number; max: number;
  color: string; size: number; grav: number;
}
export interface RayParticle { ray: true; x: number; y: number; a: number; life: number; max: number; color: string }
export type Particle = BurstParticle | RayParticle;

export interface FloatText { x: number; y: number; text: string; color: string; size: number; sub: string; life: number; max: number }

export interface Snowflake { x: number; y: number; z: number; ph: number }

export interface Moon { x: number; y: number; r: number }

export interface BestScore { score: number; stars: number }

/** Toggleable boolean settings (pause-menu switches use these keys via data-setting). */
export interface Settings {
  music: boolean; sfx: boolean; vibration: boolean; leftHanded: boolean; aimGuide: boolean;
}
export type SettingKey = keyof Settings;

export interface SaveData extends Settings {
  mode: ModeKey;
  unlocked: number;
  best: Record<string, BestScore>;
  /** Has seen the How-to-play screen (any mode). */
  seenHowTo: boolean;
  /** Has seen the Santa-mode version (with the steering step). Older saves: same as seenHowTo. */
  seenHowToSanta: boolean;
  /** Power-up kinds whose one-time intro toast has been shown. */
  seenPowerUps: PowerUpKind[];
}

export interface RunStats {
  dropped: number; chimneys: number; perfects: number; roofs: number; misses: number; coal: number; penalties: number;
  penaltyPts: number; bestCombo: number; chimneyPts: number; perfectPts: number; comboPts: number; coalPts: number; roofPts: number;
  /** Power-ups collected, and the extra points Turbo's x1.5 earned. */
  powerUps: number; boostPts: number;
}

export interface LevelResult { levelIndex: number; score: number; stars: number; stats: RunStats; mode: ModeKey }
