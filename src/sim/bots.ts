import { canCastSkill, getReadyUnitIndices } from '../engine/combat';
import { getUnitSkillDefs } from '../engine/state';
import type { ModeSaveState, PlayerAction } from '../engine/types';

export type BotKind = 'idle' | 'masher' | 'tactical';

export function getBotActions(state: ModeSaveState, bot: BotKind): PlayerAction[] {
  if (bot === 'idle' || !state.enemy.alive) return [];

  const actions: PlayerAction[] = [];

  if (bot === 'masher') {
    // Blindly spams raw attack skill (index 2/0) with zero interrupt timing, parry timing, or setup->detonate sequencing
    for (let u = 0; u < state.heroes.length; u++) {
      const unit = state.heroes[u];
      if (!unit.alive) continue;
      const skills = getUnitSkillDefs(state, unit);
      // Prefer raw finisher/damage skill first, skipping setup/parry/interrupt strategy
      const naiveOrder = [2, 0, 1].filter((idx) => idx < skills.length);
      for (const s of naiveOrder) {
        if (skills[s].roles.includes('parry')) continue;
        if (skills[s].interrupt) continue;
        if (skills[s].applyTag && !skills[s].detonatesTags?.length) continue;
        if (canCastSkill(state, u, s)) {
          actions.push({ type: 'castSkill', unitIndex: u, skillIndex: s });
          break;
        }
      }
      // Fallback: if nothing else available and ATB unit is full, hit skill 0
      if (actions.every((a) => !('unitIndex' in a) || a.unitIndex !== u)) {
        if (skills[0] && !skills[0].roles.includes('parry') && canCastSkill(state, u, 0)) {
          actions.push({ type: 'castSkill', unitIndex: u, skillIndex: 0 });
        }
      }
    }
    return actions;
  }

  // Tactical Bot: reads telegraphs, sequences EXPOSE/MARK -> DETONATE, parries crimson window, uses Sync Chains & Potions!
  const enemy = state.enemy;
  const tele = enemy.telegraph;
  const injuredRatio = state.heroes
    .filter((h) => h.alive && !h.isCompanion)
    .reduce((min, h) => Math.min(min, h.hp / h.maxHp), 1);

  if (injuredRatio < 0.42 && state.potionsRemaining > 0) {
    actions.push({ type: 'usePotion' });
  }

  // 1. Solo Perfect Parry reaction during crimson telegraph window!
  // During amber windup, ONLY hold Parry (slot 1) — keep executing 1->2->3 Chain-Break!
  if (state.mode === 'solo') {
    if (tele?.inParryWindow && canCastSkill(state, 0, 1)) {
      actions.push({ type: 'castSkill', unitIndex: 0, skillIndex: 1 });
      return actions;
    }
    const step = state.comboStep ?? 0;
    if (step === 2 && canCastSkill(state, 0, 0)) {
      actions.push({ type: 'castSkill', unitIndex: 0, skillIndex: 0 });
      return actions;
    }
    if (step === 1 && canCastSkill(state, 1, 0)) {
      actions.push({ type: 'castSkill', unitIndex: 1, skillIndex: 0 });
      return actions;
    }
    if (step === 0 && canCastSkill(state, 0, 2)) {
      actions.push({ type: 'castSkill', unitIndex: 0, skillIndex: 2 });
      return actions;
    }
    if (state.enemy.staggerTimer > 0 && canCastSkill(state, 0, 0)) {
      actions.push({ type: 'castSkill', unitIndex: 0, skillIndex: 0 });
      return actions;
    }
    return actions;
  }

  // 2. Interrupt active telegraph immediately if available (Party mode or Parry on CD)
  if (tele && tele.move.interruptable && state.mode === 'party') {
    for (let u = 0; u < state.heroes.length; u++) {
      const unit = state.heroes[u];
      if (!unit.alive) continue;
      const skills = getUnitSkillDefs(state, unit);
      const intrIdx = skills.findIndex((sk) => sk.interrupt);
      if (intrIdx >= 0 && canCastSkill(state, u, intrIdx)) {
        actions.push({ type: 'castSkill', unitIndex: u, skillIndex: intrIdx });
        return actions;
      }
    }
    // If no interrupt ready, ward/shield before nuke lands!
    if (tele.elapsed >= tele.duration * 0.55) {
      for (let u = 0; u < state.heroes.length; u++) {
        const unit = state.heroes[u];
        if (!unit.alive) continue;
        const skills = getUnitSkillDefs(state, unit);
        const wardIdx = skills.findIndex((sk) => sk.roles.includes('ward') || sk.roles.includes('parry'));
        if (wardIdx >= 0 && canCastSkill(state, u, wardIdx)) {
          actions.push({ type: 'castSkill', unitIndex: u, skillIndex: wardIdx });
          return actions;
        }
      }
    }
  }

  // 3. ATB Sync Chain when 2+ party heroes are ready and no urgent interrupt wait
  if (state.mode === 'party' && state.cadence === 'atb') {
    const ready = getReadyUnitIndices(state);
    if (ready.length >= 2 && (!tele || enemy.staggerTimer > 0)) {
      actions.push({ type: 'syncChain' });
      return actions;
    }
  }

  const hasSetupTag = enemy.statuses.some((s) =>
    ['EXPOSE', 'MARK', 'POISON', 'BURN', 'HEX'].includes(s.tag),
  );

  // 4. Heal if someone dropped below 62%
  if (injuredRatio < 0.62) {
    for (let u = 0; u < state.heroes.length; u++) {
      const unit = state.heroes[u];
      if (!unit.alive) continue;
      const skills = getUnitSkillDefs(state, unit);
      const healIdx = skills.findIndex((sk) => sk.roles.includes('heal'));
      if (healIdx >= 0 && canCastSkill(state, u, healIdx)) {
        actions.push({ type: 'castSkill', unitIndex: u, skillIndex: healIdx });
        return actions;
      }
    }
  }

  // 5. Setup -> Detonate rotation (hold interrupt skills if enemy is healthy & no telegraph)
  for (let u = 0; u < state.heroes.length; u++) {
    const unit = state.heroes[u];
    if (!unit.alive) continue;
    const skills = getUnitSkillDefs(state, unit);

    if (!hasSetupTag) {
      const setupIdx = skills.findIndex((sk) => sk.applyTag && !sk.interrupt);
      if (setupIdx >= 0 && canCastSkill(state, u, setupIdx)) {
        actions.push({ type: 'castSkill', unitIndex: u, skillIndex: setupIdx });
        continue;
      }
    } else {
      const detIdx = skills.findIndex((sk) => sk.detonatesTags && sk.detonatesTags.length > 0);
      if (detIdx >= 0 && canCastSkill(state, u, detIdx)) {
        actions.push({ type: 'castSkill', unitIndex: u, skillIndex: detIdx });
        continue;
      }
    }

    // Hold interrupt skills only when boss telegraph is imminent; otherwise chain damage & combos!
    const telegraphImminent = enemy.isBoss && !tele && enemy.bossMoveCooldown <= 1.8;
    for (let s = 0; s < skills.length; s++) {
      const sk = skills[s];
      if (sk.roles.includes('parry') || sk.roles.includes('heal')) continue;
      if (sk.interrupt && telegraphImminent) continue;
      if (canCastSkill(state, u, s)) {
        actions.push({ type: 'castSkill', unitIndex: u, skillIndex: s });
        break;
      }
    }
  }

  return actions;
}
