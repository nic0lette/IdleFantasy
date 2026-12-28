import { createInitialRootSave, hydrateModeState, recomputeHeroStats } from './state';
import type { RootSaveData } from './types';

export const SAVE_STORAGE_KEY = 'loopbound_save_v1';

export function loadSave(): RootSaveData {
  try {
    const raw = typeof window !== 'undefined' ? window.localStorage.getItem(SAVE_STORAGE_KEY) : null;
    if (!raw) return createInitialRootSave();
    const parsed = JSON.parse(raw) as RootSaveData;
    if (!parsed || parsed.version !== 1 || !parsed.slots?.party || !parsed.slots?.solo) {
      return createInitialRootSave();
    }
    parsed.activeMode = 'solo';
    hydrateModeState(parsed.slots.party);
    hydrateModeState(parsed.slots.solo);
    recomputeHeroStats(parsed.slots.party, false);
    recomputeHeroStats(parsed.slots.solo, false);
    return parsed;
  } catch {
    return createInitialRootSave();
  }
}

export function persistSave(data: RootSaveData): void {
  try {
    if (typeof window === 'undefined') return;
    data.lastOpenedAt = Date.now();
    data.slots.party.lastSavedAt = data.lastOpenedAt;
    data.slots.solo.lastSavedAt = data.lastOpenedAt;
    window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function exportSaveJson(data: RootSaveData): string {
  return JSON.stringify(data, null, 2);
}

export function importSaveJson(raw: string): RootSaveData | null {
  try {
    const parsed = JSON.parse(raw) as RootSaveData;
    if (!parsed || parsed.version !== 1 || !parsed.slots?.party || !parsed.slots?.solo) {
      return null;
    }
    parsed.activeMode = 'solo';
    hydrateModeState(parsed.slots.party);
    hydrateModeState(parsed.slots.solo);
    recomputeHeroStats(parsed.slots.party, false);
    recomputeHeroStats(parsed.slots.solo, false);
    return parsed;
  } catch {
    return null;
  }
}
