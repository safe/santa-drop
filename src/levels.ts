// Level data. Everything about a level that varies lives here (all numbers in logical units / seconds).
//   speed     : sleigh forward speed (units/s)
//   duration  : seconds of real time from 10:00 PM to 6:00 AM
//   houseW/H  : wall width / height ranges; flat=true gives flat-roofed buildings
//   gap       : spacing between buildings
//   naughty / awake : chance a house is naughty (wants coal) / has a kid awake (don't drop)
//   wind      : max wind gust acceleration in Santa mode
//   stars     : score needed for 1/2/3 stars
//   backdrop  : background layer style; decor: what grows between houses
//   powerUps  : relative spawn weight of each power-up kind (later levels lean on the nose + magnet)
//   fog       : opacity of the fog/dimming layer (0 = clear night); the glowing nose cuts through it
//   birdGap   : seconds between bird flocks in Santa mode (Elf mode spaces them out more)
//   planes    : planes cross high in Santa mode; sideStun: tall-building side hits stun in Santa mode
//   elfHeight : Elf mode flies at this fixed world y (smaller = higher; ground at 336). Chosen so the runners
//               (sleigh y + 22, plus a 3-unit bob) clear the tallest possible chimney top by 18+ units, near the
//               old default start height (140) for a readable fall, and low enough (>= 125) that Santa's hat stays
//               under the landscape power-up chips
//   elfHouseH : optional Elf-mode wall height range (same layout, just shorter buildings) where the Santa-mode
//               range is too tall for that flight line
import type { LevelData, ModeConfig, ModeKey } from './types';

export const LEVELS: readonly LevelData[] = [
  {
    id: 'village', name: 'Snowy Village', seed: 1201,
    speed: 140, duration: 60,
    houseW: [80, 120], houseH: [55, 85], roofH: [30, 45], gap: [60, 140], flat: false,
    naughty: 0.1, awake: 0.08, wind: 25,
    stars: [2000, 5000, 9000],
    backdrop: 'hills', decor: 'pine',
    powerUps: { turbo: 3, sack: 3, magnet: 2, cocoa: 2, nose: 1 },
    fog: 0, birdGap: [16, 22], planes: false, sideStun: false, elfHeight: 132,
  },
  {
    id: 'mountain', name: 'Mountain Pass', seed: 2412,
    speed: 150, duration: 65,
    houseW: [70, 110], houseH: [50, 80], roofH: [35, 55], gap: [70, 190], flat: false,
    naughty: 0.15, awake: 0.12, wind: 60,
    stars: [2000, 5000, 9000],
    backdrop: 'mountains', decor: 'pine',
    powerUps: { nose: 4, turbo: 2, sack: 2, magnet: 2, cocoa: 2 },
    fog: 0.5, birdGap: [12, 18], planes: false, sideStun: false, elfHeight: 128,
  },
  {
    id: 'city', name: 'Big City', seed: 3623,
    speed: 160, duration: 70,
    houseW: [80, 130], houseH: [100, 190], roofH: [0, 0], gap: [50, 100], flat: true,
    naughty: 0.15, awake: 0.15, wind: 45,
    stars: [2500, 6000, 11000],
    backdrop: 'skyline', decor: 'none',
    powerUps: { turbo: 2, sack: 3, magnet: 3, cocoa: 2, nose: 1 },
    fog: 0, birdGap: [12, 17], planes: true, sideStun: true, elfHeight: 128, elfHouseH: [100, 135],
  },
  {
    id: 'desert', name: 'Desert Town', seed: 4834,
    speed: 165, duration: 65,
    houseW: [70, 110], houseH: [45, 75], roofH: [0, 0], gap: [70, 170], flat: true,
    naughty: 0.18, awake: 0.12, wind: 70,
    stars: [2000, 5000, 9000],
    backdrop: 'dunes', decor: 'cactus',
    palette: { ground: '#e3c48f', hill: '#2a3466', hillFar: '#1f2a58', roof: '#f4e6c8',
      walls: [{ wall: '#b8764a', chimney: '#8a5a3c' }, { wall: '#c98d5a', chimney: '#9a6a3f' }, { wall: '#a8673f', chimney: '#7a4a2e' }] },
    powerUps: { magnet: 4, turbo: 2, sack: 2, cocoa: 2, nose: 1 },
    fog: 0, birdGap: [11, 16], planes: true, sideStun: false, elfHeight: 140,
  },
  {
    id: 'northpole', name: 'North Pole', seed: 5045,
    speed: 175, duration: 75,
    houseW: [80, 125], houseH: [55, 95], roofH: [30, 50], gap: [50, 140], flat: false,
    naughty: 0.2, awake: 0.15, wind: 80,
    stars: [2500, 6000, 11000],
    backdrop: 'aurora', decor: 'candy',
    powerUps: { nose: 4, magnet: 3, cocoa: 3, sack: 2, turbo: 2 },
    fog: 0.55, birdGap: [10, 15], planes: false, sideStun: false, elfHeight: 128, elfHouseH: [55, 85],
  },
];

// Tunables shared by all levels, split by difficulty mode.
export const MODES: Record<ModeKey, ModeConfig> = {
  elf:   { chimneyW: 40, penalties: false, wind: false, aimGuide: true },
  santa: { chimneyW: 26, penalties: true,  wind: true,  aimGuide: false },
};

export const SCORING = {
  roof: 50, chimney: 200, perfect: 300,
  coalBonus: 150,        // extra for coal down a naughty chimney
  naughtyPenalty: -100,  // present down a naughty chimney
  coalPenalty: -50,      // coal down a nice chimney
  awakePenalty: -100,    // dropping on a house with a kid awake
  comboCap: 4,
  turboMult: 1.5,        // points multiplier for presents dropped during Turbo
} as const;

// Power-up + hazard tuning (seconds unless noted).
export const POWERS = {
  first: [10, 15] as const,   // first pickup appears after this much play
  gap: [20, 30] as const,     // then one every this many seconds
  nose: 10, turbo: 6, magnet: 10, sackDrops: 3,
  turboSpeed: 1.45,           // scroll speed multiplier
  cocoaMinutes: 15,           // game-minutes Hot cocoa pushes dawn back
} as const;

export const HAZARDS = {
  birdFirst: 9,               // first flock after this much play
  elfBirdGapMult: 1.6,        // Elf mode: flocks further apart...
  elfBirdSpeedMult: 0.55,     // ...and slower
  birdSpeed: [70, 100] as const,
  wobble: 1, elfWobble: 0.45,
  planeFirst: 16, planeGap: [16, 24] as const, planeWarn: 1.5, planeSpeed: 260,
  planeStun: 1.5, sideStun: 0.7,
} as const;
