import { DUNGEONS } from './data/dungeons';
import { ECHO_UPGRADE_MAP, getEchoUpgradeCost } from './data/meta';
import { applyPartyDraft, createInitialModeState, recomputeHeroStats } from './state';
import type {
  ClassId,
  CompanionId,
  EchoPreview,
  EchoUpgradeId,
  ModeSaveState,
} from './types';

export function calculateEchoPreview(state: ModeSaveState): EchoPreview {
  const fromBosses = state.bossDefeatedThisLoop.reduce((sum, cleared, idx) => {
    if (!cleared) return sum;
    return sum + Math.round((DUNGEONS[idx].boss.echoReward || 0) * 0.65);
  }, 0);

  const depthScore =
    state.highestDungeonUnlocked * 4 +
    state.highestRoomInDungeon.reduce((a, b) => a + b, 0);
  const fromDepth = Math.floor(depthScore * 1.8);
  const fromLevels = Math.floor(Math.max(0, state.level - 1) * 1.45);
  const baseTotal = fromBosses + fromDepth + fromLevels;
  const fromSurge = state.chronoSurge >= 50 ? Math.round(baseTotal * 0.2) : 0;

  const reachedRoom3 =
    state.dungeonId > 0 ||
    state.highestRoomInDungeon[0] >= 2 ||
    state.bossKillCountThisLoop > 0 ||
    state.level >= 4;

  return {
    total: baseTotal + fromSurge,
    fromBosses,
    fromDepth,
    fromLevels,
    fromSurge,
    canRewind: reachedRoom3,
    minRequirementText: 'Reach Sunken Shrine Room 3 (or Lv 4) to Rewind.',
  };
}

export function buyEchoUpgrade(state: ModeSaveState, id: EchoUpgradeId): boolean {
  const def = ECHO_UPGRADE_MAP[id];
  const current = state.meta.upgrades[id] || 0;
  if (current >= def.maxRank) return false;
  const cost = getEchoUpgradeCost(id, current);
  if (state.meta.echoes < cost) return false;

  state.meta.echoes -= cost;
  state.meta.upgrades[id] = current + 1;
  recomputeHeroStats(state, false);
  return true;
}

export function executeTimeLoop(
  state: ModeSaveState,
  options?: {
    partyClasses?: [ClassId, ClassId, ClassId, ClassId];
    companionId?: CompanionId;
    openDraft?: boolean;
  },
): { echoesGained: number; nextState: ModeSaveState } {
  const preview = calculateEchoPreview(state);
  const echoesGained = preview.total;

  // Persist permanent meta data & accumulate Class / Companion Mastery
  const nextMeta = structuredClone(state.meta);
  nextMeta.loopCount += 1;
  nextMeta.echoes += echoesGained;
  nextMeta.totalEchoesEarned += echoesGained;

  if (state.mode === 'party') {
    const uniqueClasses = new Set(state.partyClasses);
    for (const cls of uniqueClasses) {
      nextMeta.classMastery[cls] = (nextMeta.classMastery[cls] || 0) + state.level;
    }
  } else {
    nextMeta.companionMastery[state.companionId] =
      (nextMeta.companionMastery[state.companionId] || 0) + state.level;
    if (state.heartContainers > 5) {
      // Carry forward bonus heart pieces permanently across loops!
      nextMeta.heartPiecesPermanent += 1;
    }
  }

  const nextState = createInitialModeState(state.mode, Date.now(), nextMeta);
  nextState.cadence = state.cadence;
  nextState.autoBattle = false;
  nextState.chronoSurge = Math.min(100, Math.max(35, state.chronoSurge));
  nextState.chronoSurgeFightsLeft = Math.max(6, Math.round((nextState.chronoSurge / 100) * 15));

  if (state.mode === 'party') {
    const chosen = options?.partyClasses || state.partyClasses;
    applyPartyDraft(nextState, chosen);
    nextState.hasDrafted = !options?.openDraft;
    return { echoesGained, nextState };
  }

  nextState.companionId = options?.companionId || state.companionId;
  nextState.activeRelic = state.activeRelic;
  nextState.hasDrafted = !options?.openDraft;
  recomputeHeroStats(nextState, true);
  return { echoesGained, nextState };
}
