// Central palette + font settings ("Option A: Moonlit storybook", matching the approved mockups).
// Every colour used by the canvas renderer lives here so art can be restyled in one place.
import type { LevelData, Theme } from './types';

export const THEME: Theme = {
  sky: '#0e1a3d',
  skyTop: '#070f2a',        // top of the tall portrait sky
  star: '#ffffff',
  moon: '#fff3c4',
  moonCrater: '#f2e3a6',
  hillFar: '#16254f',
  hill: '#1b2d5c',
  skyline: '#16254f',
  skylineWindow: 'rgba(255, 201, 74, 0.35)',
  aurora: ['rgba(31, 111, 80, 0.35)', 'rgba(120, 220, 180, 0.16)'],
  windStreak: 'rgba(201, 212, 245, 0.35)',
  snow: '#f4f7ff',
  snowShade: '#c9d4f5',
  ground: '#f4f7ff',
  yardShade: 'rgba(42, 58, 102, 0.07)',
  footprint: 'rgba(42, 58, 102, 0.16)',
  text: '#fff8ec',
  muted: '#c9d4f5',
  red: '#d7263d',
  redShadow: '#8f1426',
  gold: '#ffc94a',
  goldGlow: 'rgba(255, 201, 74, 0.25)',
  pine: '#1f6f50',
  // house wall colour + matching darker chimney colour
  walls: [
    { wall: '#7a3b2e', chimney: '#5c2b22' },
    { wall: '#2f5d8a', chimney: '#24476b' },
    { wall: '#1f6f50', chimney: '#17523b' },
    { wall: '#5b4a7a', chimney: '#433660' },
  ],
  roof: '#f4f7ff',          // snow-covered roofs
  windowDark: '#2a3a66',
  windowLit: '#ffc94a',
  kid: '#3a2a1a',
  door: '#3a2430',
  // naughty houses: bold red yard sign (white grumpy face + NAUGHTY) and a red pennant on the roof
  naughty: '#d7263d',
  naughtyEdge: '#7a0f1f',
  naughtyText: '#ffffff',
  naughtyPost: '#e3e8f5',
  naughtyGlow: 'rgba(215, 38, 61, 0.3)',
  wood: '#5c2b22',
  reindeer: '#c98a4b',
  nose: '#ff4b5c',
  skin: '#ffd9c2',
  beard: '#ffffff',
  sack: '#1f6f50',
  presents: ['#d7263d', '#1f6f50', '#2f5d8a', '#5b4a7a'],
  ribbon: '#ffc94a',
  coal: '#3b3f4f',
  coalEdge: '#c9d4f5',
  coalShine: '#8a90a6',
  cactus: '#1f6f50',
  candy: '#d7263d',
  aim: 'rgba(255, 248, 236, 0.6)',
  aimTarget: 'rgba(255, 201, 74, 0.8)',
  good: '#ffc94a',
  bad: '#ff8a96',
  neutral: '#c9d4f5',
  // power-ups
  bubble: 'rgba(255, 248, 236, 0.14)',
  bubbleEdge: 'rgba(255, 248, 236, 0.8)',
  bubbleGlow: 'rgba(255, 201, 74, 0.22)',
  spotlight: 'rgba(255, 220, 140, 0.28)',
  noseGlow: 'rgba(255, 75, 92, 0.35)',
  fog: '#2b3762',
  fogWisp: '#55618c',
  speedLine: 'rgba(255, 248, 236, 0.5)',
  cocoa: '#7a4a2e',
  mug: '#f4f7ff',
  magnet: '#d7263d',
  magnetTip: '#f4f7ff',
  // hazards
  bird: '#c9d4f5',
  birdWing: '#8f9cc8',
  beak: '#ffc94a',
  plane: '#dfe6fa',
  planeWindow: '#ffc94a',
  planeLightL: '#ff4b5c',
  planeLightR: '#4be08a',
  warn: '#d7263d',
  fontTitle: "'Baloo 2', 'Nunito', system-ui, sans-serif",
  fontUi: "'Nunito', system-ui, sans-serif",
};

// Per-level palette overrides (e.g. Desert sand ground) merged over THEME.
export function themeFor(level: LevelData): Theme {
  return Object.assign({}, THEME, level.palette || {});
}
