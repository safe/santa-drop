// localStorage persistence (wrapped in try/catch: private mode / disabled storage must not break the game).
import type { SaveData } from './types';

const KEY = 'santaDrop.v1';
const DEFAULTS: Omit<SaveData, 'best' | 'seenPowerUps' | 'seenHowToSanta'> = {
  mode: 'elf', unlocked: 1,
  music: true, sfx: true, vibration: false, leftHanded: false, aimGuide: true, seenHowTo: false,
};

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const data = JSON.parse(raw) as Partial<SaveData>;
      // older saves only knew one How-to screen, and it already had the Santa (steering) steps
      return Object.assign({}, DEFAULTS, { best: {}, seenPowerUps: [], seenHowToSanta: !!data.seenHowTo }, data);
    }
  } catch { /* ignore */ }
  return Object.assign({}, DEFAULTS, { best: {}, seenPowerUps: [], seenHowToSanta: false });
}

export function writeSave(data: SaveData): void {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* ignore */ }
}
