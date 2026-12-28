import fs from 'node:fs';
import path from 'node:path';
import { stepCombat } from '../engine/combat';
import { DUNGEONS } from '../engine/data/dungeons';
import { ECHO_UPGRADES, getEchoUpgradeCost } from '../engine/data/meta';
import { simulateOfflineReturn } from '../engine/idle';
import { buyEchoUpgrade, executeTimeLoop } from '../engine/prestige';
import {
  buyForgeTier,
  buyPotion,
  choosePerk,
  createInitialModeState,
  resetPartyForBattle,
  selectDungeonRoom,
  spawnEnemy,
  upgradeSkill,
} from '../engine/state';
import type {
  CombatCadence,
  GameMode,
  ModeSaveState,
  SimCadenceResult,
  SimLoopMilestone,
  SimReport,
} from '../engine/types';
import { getBotActions, type BotKind } from './bots';

function seededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function autoSpendGoldAndSp(state: ModeSaveState): void {
  // Spend SP evenly across key skills & pick Lv3/6 perks
  let safety = 100;
  while (state.skillPoints > 0 && safety-- > 0) {
    let bestU = 0;
    let bestS = 0;
    let lowest = 99;
    for (let u = 0; u < state.heroes.length; u++) {
      for (let s = 0; s < state.heroes[u].skills.length; s++) {
        const lv = state.heroes[u].skills[s].level;
        if (lv < lowest && lv < 10) {
          lowest = lv;
          bestU = u;
          bestS = s;
        }
      }
    }
    if (!upgradeSkill(state, bestU, bestS)) break;
    const prog = state.heroes[bestU].skills[bestS];
    if (prog.level >= 3 && prog.perkLv3 === undefined) choosePerk(state, bestU, bestS, 'lv3', 0);
    if (prog.level >= 6 && prog.perkLv6 === undefined) choosePerk(state, bestU, bestS, 'lv6', 0);
  }

  // Buy forge tiers balanced
  let forgeSafety = 60;
  while (forgeSafety-- > 0) {
    const order: ('weapon' | 'armor' | 'focus')[] = ['weapon', 'armor', 'focus'];
    order.sort((a, b) => state.forge[a] - state.forge[b]);
    let bought = false;
    for (const slot of order) {
      if (buyForgeTier(state, slot)) {
        bought = true;
        break;
      }
    }
    if (!bought) break;
  }
  while (buyPotion(state)) {
    // fill potions
  }
}

function autoSpendEchoes(state: ModeSaveState): void {
  const priority = ['waystone', 'might', 'bulwark', 'memory', 'reservoir', 'haste', 'forge'] as const;
  let safety = 80;
  while (safety-- > 0) {
    let bought = false;
    for (const id of priority) {
      const def = ECHO_UPGRADES.find((e) => e.id === id)!;
      const cur = state.meta.upgrades[id];
      if (cur >= def.maxRank) continue;
      if (state.meta.echoes >= getEchoUpgradeCost(id, cur)) {
        if (buyEchoUpgrade(state, id)) {
          bought = true;
          break;
        }
      }
    }
    if (!bought) break;
  }
}

function runSingleBossTrial(
  mode: GameMode,
  cadence: CombatCadence,
  bossIndex: number,
  bot: BotKind,
  level: number,
  forgeTier: number,
  echoMight: number,
  seed: number,
): {
  won: boolean;
  timeSec: number;
  effectiveDps: number;
  apm: number;
  interrupts: number;
  parries: number;
  combos: number;
  syncs: number;
  hpLeftPct: number;
  decisionsPerAction: number;
} {
  const st = createInitialModeState(mode, 0);
  st.cadence = cadence;
  st.autoBattle = bot === 'idle';
  st.hasDrafted = true;
  st.level = level;
  st.forge.weapon = forgeTier;
  st.forge.armor = forgeTier;
  st.forge.focus = forgeTier;
  st.meta.upgrades.might = echoMight;
  st.meta.upgrades.bulwark = echoMight;
  st.chronoSurgeFightsLeft = 0; // Un-surged fair baseline comparison
  st.skillPoints = level;
  autoSpendGoldAndSp(st);
  st.dungeonId = bossIndex;
  st.roomIndex = 4;
  st.enemy = spawnEnemy(bossIndex, 4, 0);
  resetPartyForBattle(st);
  st.sessionStats = {
    interrupts: 0,
    parries: 0,
    combos: 0,
    syncChains: 0,
    skillsCast: 0,
    bossAttempts: 1,
    bossWins: 0,
  };

  const rng = seededRng(seed);
  const dt = 0.1;
  const maxTime = 95;
  let elapsed = 0;
  let manualActions = 0;
  const startHp = st.enemy.maxHp;
  let minBossHp = startHp;

  while (elapsed < maxTime) {
    const acts = getBotActions(st, bot);
    manualActions += acts.length;
    stepCombat(st, dt, acts, rng);
    if (st.enemy.isBoss) {
      minBossHp = Math.min(minBossHp, Math.max(0, st.enemy.hp));
    }
    elapsed += dt;
    if (st.lastOutcome === 'victory' || st.bossKillCountThisLoop > 0) break;
    if (st.lastOutcome === 'bossDefeat' || st.lastOutcome === 'defeat') break;
  }

  const won = st.bossKillCountThisLoop > 0;
  const dmgDealt = won ? startHp : startHp - minBossHp;
  const hpLeftPct = won
    ? Math.round(
        (st.heroes
          .filter((h) => !h.isCompanion)
          .reduce((a, b) => a + b.hp / b.maxHp, 0) /
          st.heroes.filter((h) => !h.isCompanion).length) *
          100,
      )
    : 0;
  const meaningful =
    st.sessionStats.interrupts +
    st.sessionStats.parries +
    st.sessionStats.combos +
    st.sessionStats.syncChains;

  return {
    won,
    timeSec: elapsed,
    effectiveDps: dmgDealt / Math.max(1, elapsed),
    apm: (manualActions / Math.max(1, elapsed)) * 60,
    interrupts: st.sessionStats.interrupts,
    parries: st.sessionStats.parries,
    combos: st.sessionStats.combos,
    syncs: st.sessionStats.syncChains,
    hpLeftPct,
    decisionsPerAction: manualActions > 0 ? meaningful / manualActions : 0,
  };
}

function runMatrixBenchmark(): SimCadenceResult[] {
  const results: SimCadenceResult[] = [];
  const modes: GameMode[] = ['party', 'solo'];
  const cadences: CombatCadence[] = ['realtime', 'atb'];
  const bots: BotKind[] = ['idle', 'masher', 'tactical'];
  const configs = [
    { bossIndex: 0, level: 5, forge: 2, echo: 0 },
    { bossIndex: 1, level: 10, forge: 4, echo: 2 },
  ];

  for (const mode of modes) {
    for (const cfg of configs) {
      for (const cadence of cadences) {
        for (const bot of bots) {
          const runs = 10;
          let wins = 0;
          let timeSum = 0;
          let dpsSum = 0;
          let apmSum = 0;
          let intrSum = 0;
          let parrySum = 0;
          let comboSum = 0;
          let syncSum = 0;
          let hpSum = 0;
          let dpaSum = 0;
          for (let r = 0; r < runs; r++) {
            const res = runSingleBossTrial(
              mode,
              cadence,
              cfg.bossIndex,
              bot,
              cfg.level,
              cfg.forge,
              cfg.echo,
              1000 + r * 37 + cfg.bossIndex * 11,
            );
            if (res.won) wins += 1;
            timeSum += res.timeSec;
            dpsSum += res.effectiveDps;
            apmSum += res.apm;
            intrSum += res.interrupts;
            parrySum += res.parries;
            comboSum += res.combos;
            syncSum += res.syncs;
            hpSum += res.hpLeftPct;
            dpaSum += res.decisionsPerAction;
          }
          results.push({
            mode,
            cadence,
            bossIndex: cfg.bossIndex,
            bossName: DUNGEONS[cfg.bossIndex].boss.name,
            bot,
            winRate: Number(((wins / runs) * 100).toFixed(1)),
            avgKillTimeSec: Number((timeSum / runs).toFixed(1)),
            avgEffectiveDps: Number((dpsSum / runs).toFixed(1)),
            apm: Number((apmSum / runs).toFixed(1)),
            interruptsPerFight: Number((intrSum / runs).toFixed(2)),
            parriesPerFight: Number((parrySum / runs).toFixed(2)),
            combosPerFight: Number((comboSum / runs).toFixed(2)),
            syncsPerFight: Number((syncSum / runs).toFixed(2)),
            avgHpLeftPct: Number((hpSum / runs).toFixed(1)),
            decisionsPerAction: Number((dpaSum / runs).toFixed(2)),
          });
        }
      }
    }
  }
  return results;
}

function runCampaignSim(mode: GameMode, cadence: CombatCadence): SimLoopMilestone[] {
  const milestones: SimLoopMilestone[] = [];
  let state = createInitialModeState(mode, 0);
  state.cadence = cadence;
  state.hasDrafted = true;
  const rng = seededRng(mode === 'party' ? 777 : 999);

  for (let loop = 1; loop <= 5; loop++) {
    const startLevel = state.level;
    autoSpendEchoes(state);
    state.chronoSurge = 25;
    state.chronoSurgeFightsLeft = 4;

    // 1. Short active push (warm-up ~8 min simulated quickly by farming + attempting current boss)
    const beforeIdleLv = state.level;
    const beforeIdleGold = state.gold;

    // 2. 8-hour idle soak on highest unlocked dungeon's Room 4 (safe auto-farm!)
    selectDungeonRoom(state, state.highestDungeonUnlocked, 3);
    const ret = simulateOfflineReturn(state, 8 * 3600);
    autoSpendGoldAndSp(state);

    const idleLevelsGained = ret.levelsGained || state.level - beforeIdleLv;
    const idleGoldGained = ret.goldEarned || state.gold - beforeIdleGold;

    // 3. 15-minute active boss push across conquered/new dungeons
    const beaten: number[] = [];
    let walledAt = 'Ascended!';
    for (let d = 0; d < DUNGEONS.length; d++) {
      if (d > state.highestDungeonUnlocked) {
        walledAt = DUNGEONS[d].name;
        break;
      }
      selectDungeonRoom(state, d, 4);
      let bossWon = false;
      for (let t = 0; t < 80; t += 0.1) {
        const acts = getBotActions(state, 'tactical');
        stepCombat(state, 0.1, acts, rng);
        if (state.bossDefeatedThisLoop[d]) {
          bossWon = true;
          break;
        }
        if (state.lastOutcome === 'bossDefeat') break;
      }
      if (bossWon) {
        beaten.push(d + 1);
        autoSpendGoldAndSp(state);
      } else {
        walledAt = `Boss ${d + 1}: ${DUNGEONS[d].boss.name}`;
        break;
      }
    }

    const endLevel = state.level;
    const { echoesGained, nextState } = executeTimeLoop(state);
    milestones.push({
      loop,
      startLevel,
      endLevel,
      echoesEarned: echoesGained,
      echoesTotal: nextState.meta.echoes,
      bossesBeaten: beaten,
      walledAt,
      idleLevelsGained,
      idleGoldGained,
    });
    state = nextState;
  }

  return milestones;
}

function getMetric(
  matrix: SimCadenceResult[],
  mode: GameMode,
  cadence: CombatCadence,
  bossIndex: number,
  bot: BotKind,
): SimCadenceResult {
  return matrix.find(
    (m) => m.mode === mode && m.cadence === cadence && m.bossIndex === bossIndex && m.bot === bot,
  )!;
}

function main() {
  const matrix = runMatrixBenchmark();

  const pAtbM = getMetric(matrix, 'party', 'atb', 0, 'masher');
  const pAtbT = getMetric(matrix, 'party', 'atb', 0, 'tactical');
  const pAtbI = getMetric(matrix, 'party', 'atb', 0, 'idle');
  const pRtM = getMetric(matrix, 'party', 'realtime', 0, 'masher');
  const pRtT = getMetric(matrix, 'party', 'realtime', 0, 'tactical');

  const sAtbM = getMetric(matrix, 'solo', 'atb', 0, 'masher');
  const sAtbT = getMetric(matrix, 'solo', 'atb', 0, 'tactical');
  const sRtM = getMetric(matrix, 'solo', 'realtime', 0, 'masher');
  const sRtT = getMetric(matrix, 'solo', 'realtime', 0, 'tactical');
  const sRtI = getMetric(matrix, 'solo', 'realtime', 0, 'idle');

  const gainPct = (t: SimCadenceResult, m: SimCadenceResult) =>
    Number((((t.avgEffectiveDps - m.avgEffectiveDps) / Math.max(1, m.avgEffectiveDps)) * 100).toFixed(1));

  const partyAtbGain = gainPct(pAtbT, pAtbM);
  const partyRtGain = gainPct(pRtT, pRtM);
  const soloAtbGain = gainPct(sAtbT, sAtbM);
  const soloRtGain = gainPct(sRtT, sRtM);

  const partyRecommended: CombatCadence =
    pAtbT.decisionsPerAction >= pRtT.decisionsPerAction || partyAtbGain >= partyRtGain
      ? 'atb'
      : 'realtime';
  const soloRecommended: CombatCadence =
    sRtT.parriesPerFight >= sAtbT.parriesPerFight || soloRtGain >= soloAtbGain
      ? 'realtime'
      : 'atb';

  const report: SimReport = {
    generatedAt: new Date().toISOString(),
    matrix,
    summary: {
      partyRecommended,
      soloRecommended,
      partyAtbTacticalGainPct: partyAtbGain,
      partyRtTacticalGainPct: partyRtGain,
      soloAtbTacticalGainPct: soloAtbGain,
      soloRtTacticalGainPct: soloRtGain,
      partyActiveVsIdleRatio: Number(
        (pAtbT.avgEffectiveDps / Math.max(1, pAtbI.avgEffectiveDps)).toFixed(2),
      ),
      soloActiveVsIdleRatio: Number(
        (sRtT.avgEffectiveDps / Math.max(1, sRtI.avgEffectiveDps)).toFixed(2),
      ),
    },
    campaigns: {
      party: runCampaignSim('party', partyRecommended),
      solo: runCampaignSim('solo', soloRecommended),
    },
  };

  const outPath = path.join(process.cwd(), 'src', 'sim', 'report.json');
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2), 'utf-8');

  console.log('\n=== LOOPBOUND HEADLESS SIMULATION REPORT ===');
  console.log(`Recommended -> Party: ${partyRecommended.toUpperCase()} | Solo: ${soloRecommended.toUpperCase()}`);
  console.log(
    `Party Active vs Idle DPS: ${report.summary.partyActiveVsIdleRatio}x | ATB Tact-vs-Mash: +${partyAtbGain}% | RT Tact-vs-Mash: +${partyRtGain}%`,
  );
  console.log(
    `Solo  Active vs Idle DPS: ${report.summary.soloActiveVsIdleRatio}x | ATB Tact-vs-Mash: +${soloAtbGain}% | RT Tact-vs-Mash: +${soloRtGain}%`,
  );
  console.log('\n--- Boss 1 & Boss 2 Matrix ---');
  for (const row of matrix) {
    console.log(
      `${row.mode.padEnd(5)} | ${row.cadence.padEnd(8)} | B${row.bossIndex + 1} | ${row.bot.padEnd(8)} | Win ${String(row.winRate).padStart(5)}% | DPS ${String(row.avgEffectiveDps).padStart(6)} | ${row.avgKillTimeSec}s | APM ${row.apm} | Intr ${row.interruptsPerFight} | Parry ${row.parriesPerFight} | Combo ${row.combosPerFight} | Sync ${row.syncsPerFight}`,
    );
  }
  console.log('\n--- Party Campaign (8h Idle -> Active Push -> Prestige) ---');
  for (const m of report.campaigns.party) {
    console.log(
      `Loop ${m.loop}: Lv ${m.startLevel}->${m.endLevel} (+${m.idleLevelsGained} idle lv, +${m.idleGoldGained}g) | Beat: [${m.bossesBeaten.join(',') || 'none'}] | Wall: ${m.walledAt} | +${m.echoesEarned} Echo`,
    );
  }
  console.log('\n--- Solo Campaign (8h Idle -> Active Push -> Prestige) ---');
  for (const m of report.campaigns.solo) {
    console.log(
      `Loop ${m.loop}: Lv ${m.startLevel}->${m.endLevel} (+${m.idleLevelsGained} idle lv, +${m.idleGoldGained}g) | Beat: [${m.bossesBeaten.join(',') || 'none'}] | Wall: ${m.walledAt} | +${m.echoesEarned} Echo`,
    );
  }
  console.log(`\nSaved JSON report to ${outPath}\n`);
}

main();
