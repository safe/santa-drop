// localStorage persistence (wrapped in try/catch: private mode / disabled storage must not break the game).
const KEY = 'santaDrop.v1';
const DEFAULTS = {
  mode: 'elf', unlocked: 1, best: {},
  music: true, sfx: true, vibration: false, leftHanded: false, aimGuide: true, seenHowTo: false,
};

export function loadSave() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return Object.assign({}, DEFAULTS, { best: {} }, JSON.parse(raw));
  } catch (e) { /* ignore */ }
  return Object.assign({}, DEFAULTS, { best: {} });
}

export function writeSave(data) {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* ignore */ }
}
