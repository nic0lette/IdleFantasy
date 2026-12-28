import { stepCombat } from './combat';
import { DUNGEONS } from './data/dungeons';
import { grantXpAndGold, resetPartyForBattle, spawnEnemy } from './state';
import type { ModeSaveState, ReturnSummary } from './types';

function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function sampleIdleRates(state: ModeSaveState): {
  xpPerSec: number;
  goldPerSec: number;
  killsPerSec: number;
} {
  // Always farm the highest safe non-boss room in the current dungeon
  const farmRoom = Math.min(3, Math.max(0, state.roomIndex === 4 ? 3 : state.roomIndex));
  const sim = structuredClone(state) as ModeSaveState;
  sim.autoBattle = true;
  sim.roomIndex = farmRoom;
  sim.enemy = spawnEnemy(sim.dungeonId, farmRoom, sim.ascensionLevel);
  sim.events = [];
  sim.chronoSurgeFightsLeft = 0; // Sample base un-surged rate
  resetPartyForBattle(sim);

  const startKills = sim.totalKillsThisLoop;
  const startXp = sim.xp;
  const startLevel = sim.level;
  const startGold = sim.gold;
  const rng = createSeededRng(42197);

  const simDuration = 60;
  const dt = 0.1;
  for (let t = 0; t < simDuration; t += dt) {
    stepCombat(sim, dt, [], rng);
    // Keep sample locked to current farm room so rates are steady
    if (sim.roomIndex !== farmRoom) sim.roomIndex = farmRoom;
  }

  // Approximate total XP earned including any level ups during sample
  let xpEarned = sim.xp - startXp;
  if (sim.level > startLevel) {
    xpEarned += (sim.level - startLevel) * Math.round(75 * Math.pow(1.26, startLevel - 1));
  }
  const goldEarned = sim.gold - startGold;
  const kills = sim.totalKillsThisLoop - startKills;

  // Guarantee non-zero gentle baseline even if underpowered
  const def = DUNGEONS[sim.dungeonId].rooms[farmRoom];
  const minKillsPerSec = 0.04;
  const killsPerSec = Math.max(minKillsPerSec, kills / simDuration);
  const xpPerSec = Math.max(def.xpReward * minKillsPerSec * 0.6, xpEarned / simDuration);
  const goldPerSec = Math.max(def.goldReward * minKillsPerSec * 0.6, goldEarned / simDuration);

  return { xpPerSec, goldPerSec, killsPerSec };
}

export function simulateOfflineReturn(
  state: ModeSaveState,
  elapsedSecondsRaw: number,
): ReturnSummary {
  const clamped = Math.max(0, Math.min(24 * 3600, elapsedSecondsRaw));
  // 100% rate for first 12h, 50% rate for hours 12-24
  const fullRateSec = Math.min(clamped, 12 * 3600);
  const reducedRateSec = Math.max(0, clamped - 12 * 3600) * 0.5;
  const effectiveSeconds = fullRateSec + reducedRateSec;

  const rates = sampleIdleRates(state);
  const reservoirMult = 1 + state.meta.upgrades.reservoir * 0.22;
  // Tuned so an 8-hour idle soak grants ~5-6 levels on Loop 1 (big active boost without trivializing D2-D4)
  const pacingScale = 0.012;
  const xpEarned = Math.round(rates.xpPerSec * effectiveSeconds * reservoirMult * pacingScale);
  const goldEarned = Math.round(rates.goldPerSec * effectiveSeconds * reservoirMult * pacingScale * 1.8);
  const killsEstimated = Math.max(1, Math.round(rates.killsPerSec * effectiveSeconds * pacingScale * 1.5));

  const chronoSurgeBefore = state.chronoSurge;
  // Full 100% Chrono Surge in ~7 hours (25200s)
  const surgeGain = (clamped / 25200) * 100;
  state.chronoSurge = Math.min(100, Math.round(state.chronoSurge + surgeGain));
  state.chronoSurgeFightsLeft = Math.min(18, Math.max(state.chronoSurgeFightsLeft, Math.round((state.chronoSurge / 100) * 15)));
  state.totalIdleSeconds += clamped;

  const { levelsGained, spGained } = grantXpAndGold(state, xpEarned, goldEarned);

  // Solo mode: long idle runs can uncover a Heart Piece
  let heartPiecesFound = 0;
  if (state.mode === 'solo' && clamped >= 3600 * 4 && state.heartContainers < 10) {
    heartPiecesFound = clamped >= 3600 * 8 ? 1 : 0;
    if (heartPiecesFound > 0) {
      state.heartPieces += heartPiecesFound;
      if (state.heartPieces >= 4) {
        state.heartPieces -= 4;
        state.heartContainers += 1;
      }
    }
  }

  return {
    mode: state.mode,
    elapsedSeconds: clamped,
    effectiveSeconds,
    xpEarned,
    levelsGained,
    spGained,
    goldEarned,
    killsEstimated,
    chronoSurgeBefore,
    chronoSurgeAfter: state.chronoSurge,
    heartPiecesFound,
    dungeonName: DUNGEONS[state.dungeonId].name,
    roomNumber: Math.min(4, state.roomIndex + 1),
  };
}
