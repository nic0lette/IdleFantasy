import { describe, expect, test } from 'bun:test';
import { executeSkill, executeSyncChain, stepCombat } from '../src/engine/combat';
import { simulateOfflineReturn } from '../src/engine/idle';
import { buyEchoUpgrade, calculateEchoPreview, executeTimeLoop } from '../src/engine/prestige';
import {
  applyCompanionDraft,
  applyPartyDraft,
  buyForgeTier,
  choosePerk,
  createInitialModeState,
  createInitialRootSave,
  setSoloStyle,
  spawnEnemy,
  upgradeSkill,
} from '../src/engine/state';
import { exportSaveJson, importSaveJson } from '../src/engine/storage';

function fixedRng(val = 0.5): () => number {
  return () => val;
}

describe('LOOPBOUND engine determinism & invariants', () => {
  test('ATB idle safety auto-strikes on Rooms 1-4 so grinding never stalls', () => {
    const state = createInitialModeState('party', 0);
    state.cadence = 'atb';
    state.autoBattle = false;
    state.timeSincePlayerInput = 5;
    const startHp = state.enemy.hp;
    for (let i = 0; i < 60; i++) {
      stepCombat(state, 0.1, [], fixedRng(0.5));
    }
    expect(state.enemy.hp < startHp || state.totalKillsThisLoop > 0).toBe(true);
  });

  test('Sync Chain triggers when 2+ party units hold ATB >= 100', () => {
    const state = createInitialModeState('party', 0);
    state.cadence = 'atb';
    state.heroes[0].atb = 110;
    state.heroes[1].atb = 120;
    state.heroes[2].atb = 40;
    state.heroes[3].atb = 40;
    const hpBefore = state.enemy.hp;
    const ok = executeSyncChain(state, fixedRng(0.3));
    expect(ok).toBe(true);
    expect(state.enemy.hp).toBeLessThan(hpBefore);
    expect(state.sessionStats.syncChains).toBe(1);
    expect(state.heroes[0].atb).toBeLessThan(100);
    expect(state.heroes[1].atb).toBeLessThan(100);
  });

  test('Solo Perfect Parry cracks 2 armor plates, skips to Step 3 BOOM, and counters hard', () => {
    const state = createInitialModeState('solo', 0);
    state.cadence = 'realtime';
    state.enemy = spawnEnemy(0, 4, 0);
    expect(state.enemy.armorPlates).toBe(3);
    state.enemy.telegraph = {
      move: {
        id: 'iron_cleave',
        name: 'Iron Cleave',
        kind: 'ultimate',
        damagePct: 0.72,
        windupDuration: 3.0,
        parryWindow: 1.0,
        interruptable: true,
      },
      elapsed: 2.3,
      duration: 3.0,
      parryWindow: 1.0,
      inParryWindow: true,
      resolved: false,
    };
    const hpBefore = state.enemy.hp;
    const ok = executeSkill(state, 0, 1, fixedRng(0.2));
    expect(ok).toBe(true);
    expect(state.sessionStats.parries).toBe(1);
    expect(state.enemy.armorPlates).toBe(1);
    expect(state.comboStep).toBe(2); // Straight to 3·BOOM!
    expect(state.heroes[0].cooldowns[0]).toBe(0);
    expect(state.enemy.telegraph).toBeNull();
    expect(state.enemy.staggerTimer).toBeGreaterThan(2);
    expect(state.enemy.hp).toBeLessThan(hpBefore);
  });

  test('Solo 1->2->3 Chain-Break preserves EXPOSE during BOOM and shatters armor plates', () => {
    const state = createInitialModeState('solo', 0);
    state.cadence = 'realtime';
    state.soloStyle = 'hybrid';
    state.enemy = spawnEnemy(0, 4, 0);

    // Step 1: Relic primes chain (0 -> 1) and cracks 1 plate (3 -> 2)
    expect(executeSkill(state, 0, 2, fixedRng(0.5))).toBe(true);
    expect(state.comboStep).toBe(1);
    expect(state.enemy.armorPlates).toBe(2);

    // Step 2: Companion cracks chain (1 -> 2), snaps Blade ready, cracks plate (2 -> 1)
    expect(executeSkill(state, 1, 0, fixedRng(0.5))).toBe(true);
    expect(state.comboStep).toBe(2);
    expect(state.enemy.armorPlates).toBe(1);
    expect(state.heroes[0].cooldowns[0]).toBe(0);

    // Step 3: Blade triggers MEGA BOOM with EXPOSE still active during hit!
    const hpBeforeBoom = state.enemy.hp;
    expect(executeSkill(state, 0, 0, fixedRng(0.5))).toBe(true);
    const boomDmg = hpBeforeBoom - state.enemy.hp;
    expect(boomDmg).toBeGreaterThan(state.heroes[0].atk * 8);
    expect(state.sessionStats.chainsCompleted).toBe(1);
    expect(state.comboStep).toBe(0);
    expect(state.events.some((e) => e.kind === 'megaBoom')).toBe(true);

    // Switching style resets combo & cooldowns cleanly
    setSoloStyle(state, 'momentum');
    expect(state.soloStyle).toBe('momentum');
    expect(state.heroes[0].cooldowns[0]).toBe(0);
  });

  test('Combo Detonate multiplies damage and clears primed tag', () => {
    const state = createInitialModeState('party', 0);
    state.cadence = 'realtime';
    state.heroes[1].cooldowns = [0, 0, 0];
    state.heroes[1].mp = 100;
    state.enemy.statuses.push({
      tag: 'EXPOSE',
      duration: 8,
      maxDuration: 8,
      potency: 10,
      sourceUid: 'test',
    });
    const ok = executeSkill(state, 1, 2, fixedRng(0.5));
    expect(ok).toBe(true);
    expect(state.sessionStats.combos).toBe(1);
    expect(state.enemy.statuses.some((s) => s.tag === 'EXPOSE')).toBe(false);
  });

  test('8-hour offline return clamps correctly, grants rewards, and charges Chrono Surge', () => {
    const state = createInitialModeState('party', 0);
    state.chronoSurge = 0;
    const summary = simulateOfflineReturn(state, 8 * 3600);
    expect(summary.elapsedSeconds).toBe(8 * 3600);
    expect(summary.xpEarned).toBeGreaterThan(0);
    expect(summary.goldEarned).toBeGreaterThan(0);
    expect(summary.chronoSurgeAfter).toBe(100);
    expect(state.chronoSurgeFightsLeft).toBeGreaterThanOrEqual(10);

    // Verify 30h clamps to 24h max
    const summaryClamped = simulateOfflineReturn(state, 30 * 3600);
    expect(summaryClamped.elapsedSeconds).toBe(24 * 3600);
  });

  test('Skill upgrade + Lv3 Perk + Forge purchase modify state cleanly', () => {
    const state = createInitialModeState('party', 0);
    state.skillPoints = 5;
    state.gold = 500;
    expect(upgradeSkill(state, 0, 0)).toBe(true);
    expect(upgradeSkill(state, 0, 0)).toBe(true);
    expect(state.skillPoints).toBe(3);
    expect(state.heroes[0].skills[0].level).toBe(3);
    expect(choosePerk(state, 0, 0, 'lv3', 1)).toBe(true);
    expect(state.heroes[0].skills[0].perkLv3).toBe(1);
    expect(buyForgeTier(state, 'weapon')).toBe(true);
    expect(state.forge.weapon).toBe(1);
  });

  test('Solo mode skill upgrades deduct 1 SP cleanly for hero and companion', () => {
    const solo = createInitialModeState('solo', 0);
    solo.skillPoints = 2;
    expect(upgradeSkill(solo, 0, 0)).toBe(true);
    expect(solo.skillPoints).toBe(1);
    expect(solo.heroes[0].skills[0].level).toBe(2);

    expect(upgradeSkill(solo, 1, 0)).toBe(true);
    expect(solo.skillPoints).toBe(0);
    expect(solo.heroes[1].skills[0].level).toBe(2);

    expect(upgradeSkill(solo, 0, 0)).toBe(false);
    expect(solo.heroes[0].skills[0].level).toBe(2);
  });

  test('Time Loop Prestige preserves Echoes, upgrades, Mastery, and Solo Relics', () => {
    const solo = createInitialModeState('solo', 0);
    solo.level = 10;
    solo.highestDungeonUnlocked = 1;
    solo.bossDefeatedThisLoop[0] = true;
    solo.bossKillCountThisLoop = 1;
    solo.meta.unlockedRelics.push('lantern');
    applyCompanionDraft(solo, 'umbra');

    const preview = calculateEchoPreview(solo);
    expect(preview.canRewind).toBe(true);
    expect(preview.total).toBeGreaterThan(15);

    const { echoesGained, nextState } = executeTimeLoop(solo, { companionId: 'bram' });
    expect(echoesGained).toBe(preview.total);
    expect(nextState.meta.loopCount).toBe(2);
    expect(nextState.meta.unlockedRelics).toContain('lantern');
    expect(nextState.meta.companionMastery.umbra).toBe(10);
    expect(nextState.level).toBe(1);
    expect(nextState.companionId).toBe('bram');
    expect(buyEchoUpgrade(nextState, 'might')).toBe(true);
    expect(nextState.meta.upgrades.might).toBe(1);
  });

  test('Party draft rebuilds classes and save JSON round-trips cleanly', () => {
    const root = createInitialRootSave(1234);
    applyPartyDraft(root.slots.party, ['rogue', 'rogue', 'ranger', 'wizard']);
    expect(root.slots.party.heroes.map((h) => h.classId)).toEqual([
      'rogue',
      'rogue',
      'ranger',
      'wizard',
    ]);
    const raw = exportSaveJson(root);
    const restored = importSaveJson(raw);
    expect(restored).not.toBeNull();
    expect(restored!.activeMode).toBe('solo');
    expect(restored!.slots.party.heroes[0].name).toBe('Rogue');
    expect(restored!.slots.party.heroes[3].name).toBe('Wizard');
  });
});
