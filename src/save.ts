// localStorage persistence (wrapped in try/catch: private mode / disabled storage must not break the game).
import type { SaveData } from './types';

const KEY = 'santaDrop.v1';
const DEFAULTS: Omit<SaveData, 'best' | 'seenPowerUps'> = {
  mode: 'elf', unlocked: 1,
  music: true, sfx: true, vibration: false, leftHanded: false, aimGuide: true, seenHowTo: false,
};

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return Object.assign({}, DEFAULTS, { best: {}, seenPowerUps: [] }, JSON.parse(raw) as Partial<SaveData>);
  } catch { /* ignore */ }
  return Object.assign({}, DEFAULTS, { best: {}, seenPowerUps: [] });
}

export function writeSave(data: SaveData): void {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* ignore */ }
}
