import { GAME } from '../config.js';

const RANK_ORDER = { S: 4, A: 3, B: 2, C: 1 };

const DEFAULT_SAVE = {
  unlocked: { level1: true, level2: false },
  records: {},
};

export function loadSave() {
  try {
    const raw = localStorage.getItem(GAME.STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_SAVE);
    const parsed = JSON.parse(raw);
    return {
      unlocked: { ...DEFAULT_SAVE.unlocked, ...(parsed.unlocked || {}) },
      records: { ...(parsed.records || {}) },
    };
  } catch {
    return structuredClone(DEFAULT_SAVE);
  }
}

export function writeSave(save) {
  try {
    localStorage.setItem(GAME.STORAGE_KEY, JSON.stringify(save));
  } catch {
    // localStorage bloqueado o lleno
  }
}

export function computeRank(cans, totalCans, lives) {
  const ratio = totalCans > 0 ? cans / totalCans : 0;
  if (ratio >= 0.80 && lives >= 2) return 'S';
  if (ratio >= 0.60) return 'A';
  if (ratio >= 0.35) return 'B';
  return 'C';
}

export function recordLevelCompletion(levelId, { score, cans, totalCans, time, rank }, nextLevelId) {
  const save = loadSave();
  if (nextLevelId) save.unlocked[nextLevelId] = true;
  const prev = save.records[levelId];
  const isNewBest = !prev || score > prev.bestScore;
  save.records[levelId] = {
    bestScore: prev ? Math.max(prev.bestScore, score) : score,
    bestCans: prev ? Math.max(prev.bestCans, cans) : cans,
    totalCans,
    bestTime: prev ? Math.min(prev.bestTime, time) : time,
    bestRank: prev && RANK_ORDER[prev.bestRank] > RANK_ORDER[rank] ? prev.bestRank : rank,
  };
  writeSave(save);
  return { save, isNewBest };
}

export function unlockAllLevels() {
  const save = loadSave();
  save.unlocked.level1 = true;
  save.unlocked.level2 = true;
  writeSave(save);
  return save;
}

export function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const d = Math.floor((sec % 1) * 10);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${d}`;
}

