// Level data. Everything about a level that varies lives here (all numbers in logical units / seconds).
//   speed     : sleigh forward speed (units/s)
//   duration  : seconds of real time from 10:00 PM to 6:00 AM
//   houseW/H  : wall width / height ranges; flat=true gives flat-roofed buildings
//   gap       : spacing between buildings
//   naughty / awake : chance a house is naughty (wants coal) / has a kid awake (don't drop)
//   wind      : max wind gust acceleration in Santa mode
//   stars     : score needed for 1/2/3 stars
//   backdrop  : background layer style; decor: what grows between houses
import type { LevelData, ModeConfig, ModeKey } from './types';

export const LEVELS: readonly LevelData[] = [
  {
    id: 'village', name: 'Snowy Village', seed: 1201,
    speed: 140, duration: 60,
    houseW: [80, 120], houseH: [55, 85], roofH: [30, 45], gap: [60, 140], flat: false,
    naughty: 0.1, awake: 0.08, wind: 25,
    stars: [2000, 5000, 9000],
    backdrop: 'hills', decor: 'pine',
  },
  {
    id: 'mountain', name: 'Mountain Pass', seed: 2412,
    speed: 150, duration: 65,
    houseW: [70, 110], houseH: [50, 80], roofH: [35, 55], gap: [70, 190], flat: false,
    naughty: 0.15, awake: 0.12, wind: 60,
    stars: [2000, 5000, 9000],
    backdrop: 'mountains', decor: 'pine',
  },
  {
    id: 'city', name: 'Big City', seed: 3623,
    speed: 160, duration: 70,
    houseW: [80, 130], houseH: [100, 190], roofH: [0, 0], gap: [50, 100], flat: true,
    naughty: 0.15, awake: 0.15, wind: 45,
    stars: [2500, 6000, 11000],
    backdrop: 'skyline', decor: 'none',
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
  },
  {
    id: 'northpole', name: 'North Pole', seed: 5045,
    speed: 175, duration: 75,
    houseW: [80, 125], houseH: [55, 95], roofH: [30, 50], gap: [50, 140], flat: false,
    naughty: 0.2, awake: 0.15, wind: 80,
    stars: [2500, 6000, 11000],
    backdrop: 'aurora', decor: 'candy',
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
} as const;
