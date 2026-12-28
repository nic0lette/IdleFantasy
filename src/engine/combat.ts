import { DUNGEONS } from './data/dungeons';
import { RELIC_LIST } from './data/solo';
import {
  getSkillSkillProgress,
  getUnitSkillDefs,
  grantXpAndGold,
  resetPartyForBattle,
  spawnEnemy,
} from './state';
import type {
  CombatEventKind,
  EnemyUnitState,
  HeroUnitState,
  ModeSaveState,
  PerkDef,
  PlayerAction,
  SkillDef,
  StatusTag,
} from './types';

function pushEvent(
  state: ModeSaveState,
  kind: CombatEventKind,
  target: 'enemy' | 'hero' | 'party',
  extra: {
    heroIndex?: number;
    actorName?: string;
    amount?: number;
    label?: string;
    color?: string;
    skillIcon?: string;
  } = {},
): void {
  state.events.push({
    id: state.nextEventId++,
    kind,
    target,
    time: state.combatClock,
    ...extra,
  });
  if (state.events.length > 36) {
    state.events.splice(0, state.events.length - 36);
  }
}

export function getActivePerks(skill: SkillDef, prog: { level: number; perkLv3?: 0 | 1; perkLv6?: 0 | 1 }): PerkDef[] {
  const perks: PerkDef[] = [];
  if (prog.level >= 3 && prog.perkLv3 !== undefined) {
    perks.push(skill.perkLv3[prog.perkLv3]);
  }
  if (prog.level >= 6 && prog.perkLv6 !== undefined) {
    perks.push(skill.perkLv6[prog.perkLv6]);
  }
  return perks;
}

export function getSkillCooldown(
  state: ModeSaveState,
  unit: HeroUnitState,
  skillIndex: number,
): number {
  const def = getUnitSkillDefs(state, unit)[skillIndex];
  if (!def) return 5;
  const prog = getSkillSkillProgress(unit, skillIndex);
  const perks = getActivePerks(def, prog);
  let cd = def.cooldown;

  // Solo combat styles override base cooldowns for crisp feel comparison
  if (state.mode === 'solo') {
    const isMomentum = (state.soloStyle || 'momentum') === 'momentum';
    if (unit.isSoloHero) {
      if (skillIndex === 0) cd = isMomentum ? 1.8 : 2.9; // Blade
      else if (skillIndex === 1) cd = isMomentum ? 2.8 : 3.0; // Parry
      else if (skillIndex === 2) cd = isMomentum ? 2.5 : 4.0; // Relic
    } else if (unit.isCompanion) {
      cd = isMomentum ? 2.7 : 4.2; // Companion
    }
  }

  for (const p of perks) {
    if (p.effect.cdMult) cd *= p.effect.cdMult;
  }
  const hasteMult = 1 + state.meta.upgrades.haste * 0.09;
  return Math.max(1.2, cd / hasteMult);
}

export function canCastSkill(
  state: ModeSaveState,
  unitIndex: number,
  skillIndex: number,
): boolean {
  const unit = state.heroes[unitIndex];
  if (!unit || !unit.alive || !state.enemy.alive) return false;
  const skill = getUnitSkillDefs(state, unit)[skillIndex];
  if (!skill) return false;
  if (state.mode === 'party' && unit.mp < skill.mpCost) return false;

  const isParry = state.mode === 'solo' && skill.roles.includes('parry');
  // In Momentum mode, non-Parry skills respect a crisp 0.55s tap rhythm GCD (Parry is always instant!)
  if (state.mode === 'solo' && state.soloStyle === 'momentum' && !isParry && state.gcdTimer > 0) {
    return false;
  }

  // Parry in Solo can always be reacted immediately (if off cooldown in RT, or always ready in ATB except lock)
  if (state.cadence === 'atb') {
    if (skill.atbCost > 0 && unit.atb < skill.atbCost) return false;
    if (skill.atbCost === 0 && (unit.cooldowns[skillIndex] || 0) > 0) return false;
    return true;
  }
  return (unit.cooldowns[skillIndex] || 0) <= 0;
}

export function getReadyUnitIndices(state: ModeSaveState): number[] {
  const ready: number[] = [];
  state.heroes.forEach((h, i) => {
    if (h.alive && h.atb >= 100) ready.push(i);
  });
  return ready;
}

function getSurgeSkillMult(state: ModeSaveState): number {
  if (state.chronoSurgeFightsLeft <= 0) return 1;
  return 1 + 0.3 + state.meta.upgrades.reservoir * 0.1;
}

function getEffectiveEnemyDmgMult(enemy: EnemyUnitState): number {
  let mult = 1;
  if (enemy.staggerTimer > 0) mult *= 1.75;
  for (const s of enemy.statuses) {
    if (s.tag === 'EXPOSE') mult *= 1.45;
    if (s.tag === 'MARK') mult *= 1.25;
  }
  return mult;
}

function hasStatus(enemy: EnemyUnitState, tag: StatusTag): boolean {
  return enemy.statuses.some((s) => s.tag === tag);
}

function applyEnemyStatus(
  enemy: EnemyUnitState,
  tag: StatusTag,
  duration: number,
  potency: number,
  sourceUid: string,
): void {
  const existing = enemy.statuses.find((s) => s.tag === tag);
  if (existing) {
    existing.duration = Math.max(existing.duration, duration);
    existing.maxDuration = Math.max(existing.maxDuration, duration);
    existing.potency = Math.max(existing.potency, potency);
  } else {
    enemy.statuses.push({
      tag,
      duration,
      maxDuration: duration,
      potency,
      sourceUid,
    });
  }
}

function dealDamageToEnemy(
  state: ModeSaveState,
  rawDamage: number,
  sourceName: string,
  options: {
    isBasic: boolean;
    isCrit: boolean;
    heroIndex?: number;
    label?: string;
    skillIcon?: string;
    color?: string;
    ignoreBossDr?: boolean;
  },
): number {
  const enemy = state.enemy;
  if (!enemy.alive) return 0;

  let dmg = rawDamage;
  // Armor mitigation
  const mitigation = 100 / (100 + enemy.def * 1.4);
  dmg *= mitigation;

  // Boss armor plates & stagger heavily reward breaking plates + 1->2->3 combo chains!
  if (enemy.isBoss && state.mode === 'solo' && enemy.maxArmorPlates > 0) {
    if (enemy.staggerTimer > 0) {
      dmg *= 1.45; // stacks with getEffectiveEnemyDmgMult's 1.75 => ~2.5x stagger beatdown!
    } else if (enemy.armorPlates > 0 && !options.label?.includes('BOOM') && !options.label?.includes('COUNTER') && !options.label?.includes('BREAK')) {
      dmg *= options.isBasic ? 0.28 : 0.62;
    }
  } else if (enemy.isBoss && !options.ignoreBossDr) {
    if (options.isBasic) {
      dmg *= enemy.shield > 0 ? 0.2 : enemy.staggerTimer <= 0 ? 0.3 : 0.85;
    }
  } else if (enemy.isBoss && enemy.staggerTimer <= 0 && !options.label?.includes('BOOM') && !options.label?.includes('COUNTER') && !options.label?.includes('BREAK')) {
    dmg *= enemy.shield > 0 ? 0.32 : 0.44;
  }

  dmg *= getEffectiveEnemyDmgMult(enemy);
  const finalDmg = Math.max(1, Math.round(dmg));

  let remaining = finalDmg;
  if (enemy.shield > 0) {
    const absorbed = Math.min(enemy.shield, remaining);
    enemy.shield -= absorbed;
    remaining -= absorbed;
    if (enemy.shield <= 0) {
      enemy.shield = 0;
      enemy.staggerTimer = Math.max(enemy.staggerTimer, 3.0);
      pushEvent(state, 'shieldBreak', 'enemy', {
        label: 'SHIELD BREAK!',
        color: '#f7c948',
      });
    }
  }

  enemy.hp = Math.max(0, enemy.hp - remaining);

  pushEvent(state, options.isCrit ? 'crit' : 'damage', 'enemy', {
    heroIndex: options.heroIndex,
    actorName: sourceName,
    amount: finalDmg,
    label: options.label,
    skillIcon: options.skillIcon,
    color: options.color,
  });

  // Check boss phase transitions
  if (enemy.isBoss && enemy.hp > 0) {
    const dungeon = DUNGEONS[enemy.dungeonId];
    const hpPct = enemy.hp / enemy.maxHp;
    if (
      !enemy.phase2Triggered &&
      dungeon.boss.phase2AtPct &&
      hpPct <= dungeon.boss.phase2AtPct
    ) {
      enemy.phase2Triggered = true;
      enemy.phase = 2;
      enemy.shield = Math.round(enemy.maxHp * 0.2);
      enemy.maxShield = enemy.shield;
      pushEvent(state, 'bossPhase', 'enemy', {
        label: 'PHASE 2! SHIELD UP',
        color: '#f29a3f',
      });
    }
    if (
      !enemy.phase3Triggered &&
      dungeon.boss.phase3AtPct &&
      hpPct <= dungeon.boss.phase3AtPct
    ) {
      enemy.phase3Triggered = true;
      enemy.phase = 3;
      enemy.shield = Math.round(enemy.maxHp * 0.22);
      enemy.maxShield = enemy.shield;
      pushEvent(state, 'bossPhase', 'enemy', {
        label: 'FINAL PHASE!',
        color: '#e84a5f',
      });
    }
  }

  if (enemy.hp <= 0) {
    enemy.alive = false;
    handleEnemyDefeated(state);
  }
  return finalDmg;
}

function addStagger(state: ModeSaveState, amount: number): void {
  const enemy = state.enemy;
  if (!enemy.alive || amount <= 0 || enemy.staggerTimer > 0) return;
  enemy.staggerMeter = Math.min(100, enemy.staggerMeter + amount);
  if (enemy.staggerMeter >= 100) {
    enemy.staggerMeter = 0;
    enemy.staggerTimer = enemy.isBoss ? 3.8 : 2.8;
    // Cancel active interruptable telegraph
    if (enemy.telegraph && enemy.telegraph.move.interruptable) {
      enemy.telegraph = null;
      state.sessionStats.interrupts += 1;
      pushEvent(state, 'interrupt', 'enemy', {
        label: 'STAGGER BREAK!',
        color: '#56c2a8',
      });
    } else {
      pushEvent(state, 'shieldBreak', 'enemy', {
        label: 'STAGGERED! x1.75',
        color: '#f7c948',
      });
    }
  }
}

function crackArmorPlates(state: ModeSaveState, amount: number): boolean {
  const enemy = state.enemy;
  if (!enemy.alive || !enemy.isBoss || enemy.maxArmorPlates <= 0 || enemy.staggerTimer > 0) {
    return false;
  }
  if (enemy.armorPlates <= 0) return false;
  const prev = enemy.armorPlates;
  enemy.armorPlates = Math.max(0, Number((enemy.armorPlates - amount).toFixed(2)));
  if (enemy.armorPlates <= 0 && prev > 0) {
    enemy.armorPlates = 0;
    enemy.staggerMeter = 0;
    enemy.staggerTimer = 4.6;
    enemy.bossMoveCooldown = Math.max(enemy.bossMoveCooldown, 5.8);
    if (enemy.telegraph && enemy.telegraph.move.interruptable) {
      enemy.telegraph = null;
      state.sessionStats.interrupts += 1;
    }
    // Slash all cooldowns for a joyous 4.6s rushdown & prime FREE 3·BOOM!
    for (const h of state.heroes) {
      h.cooldowns = h.cooldowns.map((c) => c * 0.25);
    }
    if (state.mode === 'solo') {
      state.comboStep = 2;
      state.comboTimer = 7.0;
      if (state.heroes[0]) state.heroes[0].cooldowns[0] = 0;
    }
    pushEvent(state, 'plateBreak', 'enemy', {
      label: 'ARMOR SHATTERED!',
      color: '#ffe07d',
    });
    return true;
  }
  return false;
}

function triggerInterrupt(
  state: ModeSaveState,
  unit: HeroUnitState,
  healPctBonus: number,
  extraDmg?: number,
): boolean {
  const enemy = state.enemy;
  if (!enemy.telegraph || !enemy.telegraph.move.interruptable) return false;
  const moveName = enemy.telegraph.move.name;
  enemy.telegraph = null;
  enemy.staggerTimer = Math.max(enemy.staggerTimer, 3.0);
  enemy.bossMoveCooldown = Math.max(enemy.bossMoveCooldown, 5.2);
  state.sessionStats.interrupts += 1;
  pushEvent(state, 'interrupt', 'enemy', {
    actorName: unit.name,
    label: `INTERRUPTED ${moveName.toUpperCase()}!`,
    color: '#4fc28f',
  });
  if (healPctBonus > 0) {
    for (const ally of state.heroes) {
      if (ally.alive && !ally.isCompanion) {
        const heal = Math.round(ally.maxHp * healPctBonus);
        ally.hp = Math.min(ally.maxHp, ally.hp + heal);
        pushEvent(state, 'heal', 'hero', { heroIndex: ally.slotIndex, amount: heal });
      }
    }
  }
  if (extraDmg && extraDmg > 0) {
    dealDamageToEnemy(state, extraDmg, unit.name, {
      isBasic: false,
      isCrit: true,
      heroIndex: unit.slotIndex,
      label: 'BREAK!',
      ignoreBossDr: true,
    });
  }
  return true;
}

function triggerPerfectParry(state: ModeSaveState, hero: HeroUnitState, rng: () => number): void {
  const enemy = state.enemy;
  const moveName = enemy.telegraph?.move.name || 'ATTACK';
  enemy.telegraph = null;
  enemy.bossMoveCooldown = Math.max(enemy.bossMoveCooldown, 5.4);
  hero.parryPerfectTimer = 0;
  hero.parryStanceTimer = 0;
  state.courage = Math.min(100, state.courage + 35);
  state.sessionStats.parries += 1;

  // Lumina companion passive: heals on Perfect Parry!
  const parrySkill = getUnitSkillDefs(state, hero)[1];
  const parryProg = getSkillSkillProgress(hero, 1);
  const perks = parrySkill ? getActivePerks(parrySkill, parryProg) : [];
  let reflectBonus = 0;
  let healPct = state.companionId === 'lumina' ? 0.12 : 0;
  let bonusTag: StatusTag | undefined;
  for (const p of perks) {
    reflectBonus += p.effect.reflectBonus || 0;
    healPct += p.effect.healOnInterruptPct || 0;
    if (p.effect.bonusTag) bonusTag = p.effect.bonusTag;
  }

  pushEvent(state, 'parry', 'enemy', {
    actorName: hero.name,
    label: `PERFECT PARRY! ${moveName.toUpperCase()}`,
    color: '#f7c948',
  });

  if (healPct > 0) {
    const heal = Math.round(hero.maxHp * healPct);
    hero.hp = Math.min(hero.maxHp, hero.hp + heal);
    pushEvent(state, 'heal', 'hero', { heroIndex: hero.slotIndex, amount: heal });
  }
  if (bonusTag) {
    applyEnemyStatus(enemy, bonusTag, 9, 1, hero.uid);
  }
  applyEnemyStatus(enemy, 'EXPOSE', 8, 1, hero.uid);

  // Crack 2 armor plates & skip straight to Step 3: BOOM! with Blade ready immediately!
  const shattered = crackArmorPlates(state, 2);
  if (!shattered) {
    enemy.staggerTimer = Math.max(enemy.staggerTimer, 2.2);
  }
  state.comboStep = 2;
  state.comboTimer = 7.0;
  hero.cooldowns[0] = 0;

  const counterMult = 3.2 + reflectBonus + (parryProg.level - 1) * 0.28;
  const counterDmg = hero.atk * counterMult * getSurgeSkillMult(state) * (0.94 + rng() * 0.14);
  dealDamageToEnemy(state, counterDmg, hero.name, {
    isBasic: false,
    isCrit: true,
    heroIndex: hero.slotIndex,
    label: 'COUNTER!',
    color: '#f7c948',
    ignoreBossDr: true,
  });
}

function executeBasicStrike(state: ModeSaveState, unit: HeroUnitState, rng: () => number): void {
  if (!unit.alive || !state.enemy.alive) return;
  unit.attackCounter += 1;

  // Fighter passive: every 4th strike boosts ATB or shaves cooldowns
  if (unit.classId === 'fighter' && unit.attackCounter % 4 === 0) {
    unit.atb = Math.min(200, unit.atb + 35);
    unit.cooldowns = unit.cooldowns.map((c) => Math.max(0, c - 1.5));
  }

  let atkMult = unit.buffAtkTimer > 0 ? 1 + unit.buffAtkPct : 1;
  // Solo Hero Beam Sword basic bonus at full hearts (>= 95% HP)
  const isBeam = unit.isSoloHero && unit.hp >= unit.maxHp * 0.95;
  if (isBeam) atkMult *= 1.35;

  const hasMark = hasStatus(state.enemy, 'MARK');
  const critChance = unit.crit + (hasMark ? 0.25 : 0);
  const isCrit = unit.guaranteedCrit || rng() < critChance;
  unit.guaranteedCrit = false;

  const hasDebuff = state.enemy.statuses.length > 0;
  let critMult = 1.6;
  if (unit.classId === 'rogue' && hasDebuff) critMult += 0.6;
  if (state.mode === 'solo' && state.companionId === 'umbra') critMult += 0.25;

  const raw = unit.atk * atkMult * (isCrit ? critMult : 1) * (0.92 + rng() * 0.16);
  dealDamageToEnemy(state, raw, unit.name, {
    isBasic: true,
    isCrit,
    heroIndex: unit.slotIndex,
    label: isBeam ? 'BEAM' : undefined,
    color: isBeam ? '#f7c948' : undefined,
  });

  if (state.mode === 'party') {
    unit.mp = Math.min(unit.maxMp, unit.mp + 5);
  } else if (unit.isSoloHero) {
    state.courage = Math.min(100, state.courage + 10);
  }
  addStagger(state, 1.5);
}

export function executeSkill(
  state: ModeSaveState,
  unitIndex: number,
  skillIndex: number,
  rng: () => number,
  bonusMult = 1,
): boolean {
  if (!canCastSkill(state, unitIndex, skillIndex)) return false;
  const unit = state.heroes[unitIndex];
  const skill = getUnitSkillDefs(state, unit)[skillIndex];
  const prog = getSkillSkillProgress(unit, skillIndex);
  const perks = getActivePerks(skill, prog);

  // Spend resource
  let mpRefundRatio = 0;
  let atbRefund = 0;
  let powerMult = 1 + (prog.level - 1) * 0.16;
  let shieldBonus = 0;
  let critBonus = 0;
  let staggerBonus = 0;
  let detonateBonus = 0;
  let healOnInterruptPct = 0;
  let bonusTag: StatusTag | undefined;

  for (const p of perks) {
    if (p.effect.mpRefund) mpRefundRatio += p.effect.mpRefund;
    if (p.effect.atbRefund) atbRefund += p.effect.atbRefund;
    if (p.effect.powerMult) powerMult *= p.effect.powerMult;
    if (p.effect.shieldBonus) shieldBonus += p.effect.shieldBonus;
    if (p.effect.critBonus) critBonus += p.effect.critBonus;
    if (p.effect.staggerBonus) staggerBonus += p.effect.staggerBonus;
    if (p.effect.detonateBonus) detonateBonus += p.effect.detonateBonus;
    if (p.effect.healOnInterruptPct) healOnInterruptPct += p.effect.healOnInterruptPct;
    if (p.effect.bonusTag) bonusTag = p.effect.bonusTag;
  }

  if (state.mode === 'party') {
    const netMp = Math.round(skill.mpCost * (1 - Math.min(0.75, mpRefundRatio)));
    unit.mp = Math.max(0, unit.mp - netMp);
  }
  if (state.cadence === 'atb') {
    if (skill.atbCost > 0) {
      unit.atb = Math.max(0, unit.atb - skill.atbCost + atbRefund);
    } else {
      unit.cooldowns[skillIndex] = 2.6;
    }
  } else {
    unit.cooldowns[skillIndex] = getSkillCooldown(state, unit, skillIndex);
  }

  if (skill.courageGain && state.mode === 'solo') {
    state.courage = Math.min(100, state.courage + skill.courageGain);
  }

  state.sessionStats.skillsCast += 1;
  state.timeSincePlayerInput = 0;

  // Special handling for Solo Parry / Aegis Buckler
  if (skill.roles.includes('parry') && unit.isSoloHero) {
    unit.parryStanceTimer = 2.0;
    unit.parryPerfectTimer = state.enemy.telegraph?.inParryWindow ? 1.1 : 0.45;
    if (state.enemy.telegraph?.inParryWindow) {
      triggerPerfectParry(state, unit, rng);
      return true;
    }
    const shieldAmt = Math.round(unit.maxHp * (skill.shieldPct || 0.22) * (1 + shieldBonus));
    unit.shield = Math.min(unit.maxHp, unit.shield + shieldAmt);
    pushEvent(state, 'shield', 'hero', {
      heroIndex: 0,
      amount: shieldAmt,
      label: 'GUARD READY',
      color: '#56a8f5',
    });
    if (bonusTag) applyEnemyStatus(state.enemy, bonusTag, 8, 1, unit.uid);
    return true;
  }

  // Buffs, Evade, Guaranteed Crit
  if (skill.buffAtkPct && skill.buffAtkDuration) {
    if (skill.roles.includes('heal') || skill.roles.includes('ward')) {
      for (const ally of state.heroes) {
        if (ally.alive && !ally.isCompanion) {
          ally.buffAtkPct = Math.max(ally.buffAtkPct, skill.buffAtkPct);
          ally.buffAtkTimer = Math.max(ally.buffAtkTimer, skill.buffAtkDuration);
        }
      }
    } else {
      unit.buffAtkPct = Math.max(unit.buffAtkPct, skill.buffAtkPct);
      unit.buffAtkTimer = Math.max(unit.buffAtkTimer, skill.buffAtkDuration);
    }
  }
  if (skill.buffEvadeDuration) {
    unit.evadeTimer = Math.max(unit.evadeTimer, skill.buffEvadeDuration);
  }
  if (skill.grantsGuaranteedCrit) {
    unit.guaranteedCrit = true;
  }

  // Healing & Cleanse
  if (skill.healPct) {
    const focusBoost = 1 + state.forge.focus * 0.14;
    for (const ally of state.heroes) {
      if (!ally.alive || ally.isCompanion) continue;
      const healAmt = Math.round(ally.maxHp * skill.healPct * (1 + (prog.level - 1) * 0.08) * focusBoost);
      ally.hp = Math.min(ally.maxHp, ally.hp + healAmt);
      if (skill.cleanse) {
        ally.burnTimer = 0;
        ally.slowTimer = 0;
        ally.hexTimer = 0;
      }
      pushEvent(state, 'heal', 'hero', { heroIndex: ally.slotIndex, amount: healAmt });
    }
  }

  // Shields
  if (skill.shieldPct) {
    const focusBoost = 1 + state.forge.focus * 0.14;
    for (const ally of state.heroes) {
      if (!ally.alive || ally.isCompanion) continue;
      const amt = Math.round(
        ally.maxHp * skill.shieldPct * (1 + shieldBonus) * (1 + (prog.level - 1) * 0.06) * focusBoost,
      );
      ally.shield = Math.min(ally.maxHp, ally.shield + amt);
      pushEvent(state, 'shield', 'hero', {
        heroIndex: ally.slotIndex,
        amount: amt,
        label: skill.shortName,
      });
    }
  }

  // MP / ATB Boosts
  if (skill.mpBoost || skill.atbBoost) {
    for (const ally of state.heroes) {
      if (!ally.alive || ally.isCompanion) continue;
      if (skill.mpBoost) ally.mp = Math.min(ally.maxMp, ally.mp + skill.mpBoost);
      if (skill.atbBoost) ally.atb = Math.min(200, ally.atb + skill.atbBoost);
    }
  }

  // Interrupt check
  let didInterrupt = false;
  if (skill.interrupt) {
    didInterrupt = triggerInterrupt(state, unit, healOnInterruptPct);
  }

  // Set rhythmic GCD in Solo Momentum mode (Parry already returned early above!)
  if (state.mode === 'solo' && state.soloStyle === 'momentum') {
    state.gcdTimer = 0.55;
  }

  // Solo 1->2->3 guided combo chain state BEFORE resolving hit!
  let soloChainMult = 1;
  let isMegaBoom = false;
  if (state.mode === 'solo') {
    const isBlade = unit.isSoloHero && skillIndex === 0;
    const isRelic = unit.isSoloHero && skillIndex === 2;
    const isComp = Boolean(unit.isCompanion);
    const isMomentum = (state.soloStyle || 'momentum') === 'momentum';

    if (isBlade) {
      if (state.comboStep === 2) {
        isMegaBoom = true;
        soloChainMult = isMomentum ? 1.4 : 1.75;
      } else if (state.enemy.staggerTimer > 0) {
        soloChainMult = 1.25; // Stagger rushdown hits hard without consuming chain
      } else {
        soloChainMult = 1.0;
        crackArmorPlates(state, 0.4);
      }
    } else if (isRelic) {
      // Relic is Step 1 (PRIME)
      crackArmorPlates(state, didInterrupt ? 1.5 : 1);
      if (state.comboStep === 0) {
        state.comboStep = 1;
        state.comboTimer = 7.0;
        if (state.heroes[1]) {
          state.heroes[1].cooldowns[0] = Math.max(0, (state.heroes[1].cooldowns[0] || 0) - 1.2);
        }
      } else if (state.comboStep === 1) {
        state.comboStep = 2;
        state.comboTimer = 7.0;
        if (state.heroes[0]) state.heroes[0].cooldowns[0] = 0;
      }
    } else if (isComp) {
      // Companion is Step 2 (CRACK)
      crackArmorPlates(state, 1);
      if (state.comboStep === 1) {
        state.comboStep = 2;
        state.comboTimer = 7.0;
        if (state.heroes[0]) state.heroes[0].cooldowns[0] = 0; // SNAP Blade ready!
        applyEnemyStatus(state.enemy, 'EXPOSE', 7.5, Math.max(1, unit.atk * 0.4), unit.uid);
      } else if (state.comboStep === 0) {
        // Forgiving off-order: still opens Step 1 if Relic is on CD
        state.comboStep = 1;
        state.comboTimer = 5.5;
      }
    }
  }

  // Detonate combo check — IMPORTANT: keep the primed tag active *during* damage calculation!
  let detMult = 1;
  let detonatedIdx = -1;
  let detonatedTag: StatusTag | undefined;
  if (skill.detonatesTags && state.enemy.alive) {
    detonatedIdx = state.enemy.statuses.findIndex((s) => skill.detonatesTags!.includes(s.tag));
    if (detonatedIdx >= 0) {
      detonatedTag = state.enemy.statuses[detonatedIdx].tag;
      detMult = (skill.detonateMult || 1.7) + detonateBonus;
      state.sessionStats.combos += 1;
    }
  }

  // Damage resolution
  let dealtAmount = 0;
  if (skill.power > 0 && state.enemy.alive) {
    const forgeFocus = 1 + state.forge.focus * 0.18;
    const isBeam =
      unit.isSoloHero && skill.id === 'spin_slash' && unit.hp >= unit.maxHp * 0.92;
    const courageMult =
      unit.isSoloHero && skill.id === 'spin_slash' && state.courage >= 60 ? 1.35 : 1;
    if (courageMult > 1) {
      state.courage = Math.max(0, state.courage - 50);
    }
    const atkBuff = unit.buffAtkTimer > 0 ? 1 + unit.buffAtkPct : 1;
    const hasMark = hasStatus(state.enemy, 'MARK');
    const critChance = isMegaBoom
      ? 0.92 // Chain Finishers nearly always crit for maximal satisfaction!
      : Math.min(0.95, unit.crit + critBonus + (hasMark ? 0.25 : 0));
    const isCrit = unit.guaranteedCrit || rng() < critChance;
    unit.guaranteedCrit = false;

    const hasDebuff = state.enemy.statuses.length > 0 || !!detonatedTag;
    let critMult = 1.65;
    if (unit.classId === 'rogue' && hasDebuff) critMult += 0.6;
    if (state.mode === 'solo' && state.companionId === 'umbra') critMult += 0.25;

    const interruptBonus = didInterrupt ? 1.35 : 1;
    const cadenceSkillMult = state.cadence === 'atb' ? 1.28 : 1;
    const raw =
      unit.atk *
      skill.power *
      powerMult *
      forgeFocus *
      getSurgeSkillMult(state) *
      atkBuff *
      detMult *
      soloChainMult *
      courageMult *
      interruptBonus *
      cadenceSkillMult *
      bonusMult *
      (isBeam ? 1.22 : 1) *
      (isCrit ? critMult : 1) *
      (0.93 + rng() * 0.14);

    dealtAmount = dealDamageToEnemy(state, raw, unit.name, {
      isBasic: false,
      isCrit,
      heroIndex: unit.slotIndex,
      label: isMegaBoom
        ? 'BOOM!'
        : isBeam
          ? 'BEAM!'
          : detonatedTag
            ? 'DETONATE!'
            : skill.shortName.toUpperCase(),
      skillIcon: skill.icon,
      color: isMegaBoom || isBeam ? '#ffea80' : undefined,
      ignoreBossDr: true,
    });
  }

  // Consume detonated tag AFTER damage resolved so EXPOSE/MARK boosted the explosion!
  if (detonatedIdx >= 0 && state.enemy.statuses[detonatedIdx]?.tag === detonatedTag) {
    state.enemy.statuses.splice(detonatedIdx, 1);
  }

  // Emit big explosion visual event & advance Solo chain state
  if (isMegaBoom) {
    state.sessionStats.chainsCompleted = (state.sessionStats.chainsCompleted || 0) + 1;
    state.comboStep = 0;
    state.comboTimer = 0;
    // Flow refund into next Relic -> Companion chain!
    if (state.heroes[0]) state.heroes[0].cooldowns[2] = Math.max(0, (state.heroes[0].cooldowns[2] || 0) - 1.15);
    if (state.heroes[1]) state.heroes[1].cooldowns[0] = Math.max(0, (state.heroes[1].cooldowns[0] || 0) - 1.15);
    pushEvent(state, 'megaBoom', 'enemy', {
      amount: dealtAmount,
      label: `CHAIN BOOM! ${dealtAmount.toLocaleString()}`,
      color: '#ffe07d',
    });
  } else if (detonatedTag) {
    pushEvent(state, 'combo', 'enemy', {
      label: `DETONATE ${detonatedTag}! x${detMult.toFixed(1)}`,
      color: '#f7c948',
    });
  } else if (state.mode === 'solo' && unit.isSoloHero && skillIndex === 0 && state.enemy.staggerTimer <= 0) {
    // Off-order Blade gently resets combo back to 0
    state.comboStep = 0;
    state.comboTimer = 0;
  }

  // Apply debuff tags AFTER detonate so setup skills prime the next hit cleanly
  if (state.enemy.alive) {
    if (skill.applyTag) {
      applyEnemyStatus(
        state.enemy,
        skill.applyTag,
        skill.tagDuration || 8,
        Math.max(1, unit.atk * 0.45),
        unit.uid,
      );
    }
    if (bonusTag) {
      applyEnemyStatus(state.enemy, bonusTag, 8, Math.max(1, unit.atk * 0.35), unit.uid);
    }
    // Stagger pressure (Party & non-plated encounters)
    addStagger(state, (skill.staggerPower || 0) + staggerBonus);
  }

  // Give Focus Slow breathing window in ATB boss fights when player takes an action
  if (state.cadence === 'atb' && state.enemy.isBoss) {
    state.focusSlowTimer = Math.max(state.focusSlowTimer, 1.5);
  }

  return true;
}

export function executeSyncChain(state: ModeSaveState, rng: () => number): boolean {
  if (state.cadence !== 'atb') return false;
  const ready = getReadyUnitIndices(state);
  if (ready.length < 2 || !state.enemy.alive) return false;

  state.sessionStats.syncChains += 1;
  state.timeSincePlayerInput = 0;

  pushEvent(state, 'sync', 'enemy', {
    label: `SYNC CHAIN x${ready.length}!`,
    color: '#f7c948',
  });

  // Sort: interrupts first, then setup tags, then detonators/damage
  const sorted = [...ready].sort((a, b) => {
    const sa = getUnitSkillDefs(state, state.heroes[a]);
    const sb = getUnitSkillDefs(state, state.heroes[b]);
    const rank = (defs: SkillDef[]) => {
      if (state.enemy.telegraph && defs.some((d) => d.interrupt)) return 0;
      if (defs.some((d) => d.applyTag)) return 1;
      return 2;
    };
    return rank(sa) - rank(sb);
  });

  const chainBonus = 1.35 + (ready.length - 2) * 0.14;
  for (const unitIdx of sorted) {
    if (!state.enemy.alive) break;
    const unit = state.heroes[unitIdx];
    const defs = getUnitSkillDefs(state, unit);
    // Pick best skill automatically for the sync chain
    let chosenSkill = 0;
    if (state.enemy.telegraph) {
      const intrIdx = defs.findIndex((d) => d.interrupt);
      if (intrIdx >= 0) chosenSkill = intrIdx;
    } else if (state.enemy.statuses.length === 0) {
      const setupIdx = defs.findIndex((d) => d.applyTag);
      if (setupIdx >= 0) chosenSkill = setupIdx;
    } else {
      const detIdx = defs.findIndex((d) => d.detonatesTags && d.detonatesTags.length > 0);
      if (detIdx >= 0) chosenSkill = detIdx;
    }

    if (canCastSkill(state, unitIdx, chosenSkill)) {
      executeSkill(state, unitIdx, chosenSkill, rng, chainBonus);
    } else {
      unit.atb = Math.max(0, unit.atb - 100);
      executeBasicStrike(state, unit, rng);
    }
    addStagger(state, 16);
  }
  return true;
}

export function usePotion(state: ModeSaveState): boolean {
  if (state.potionsRemaining <= 0) return false;
  const injured = state.heroes.some((h) => h.alive && !h.isCompanion && h.hp < h.maxHp * 0.95);
  if (!injured) return false;

  state.potionsRemaining -= 1;
  state.forge.potions = state.potionsRemaining;
  for (const h of state.heroes) {
    if (h.alive && !h.isCompanion) {
      const heal = Math.round(h.maxHp * 0.48);
      h.hp = Math.min(h.maxHp, h.hp + heal);
      h.burnTimer = 0;
      pushEvent(state, 'potion', 'hero', {
        heroIndex: h.slotIndex,
        amount: heal,
        label: 'POTION',
        color: '#4fc28f',
      });
    }
  }
  return true;
}

function applyDamageToHero(
  state: ModeSaveState,
  hero: HeroUnitState,
  rawDamage: number,
  sourceName: string,
  fromBossMove = false,
): void {
  if (!hero.alive || hero.isCompanion) return;

  // Evade check
  if (hero.evadeTimer > 0) {
    pushEvent(state, 'miss', 'hero', { heroIndex: hero.slotIndex, label: 'EVADE!' });
    return;
  }

  let dmg = rawDamage;
  // Paladin passive aura: -15% dmg taken per Paladin up to -30%
  if (state.mode === 'party') {
    const paladinCount = state.heroes.filter((h) => h.alive && h.classId === 'paladin').length;
    if (paladinCount > 0) dmg *= Math.max(0.7, 1 - paladinCount * 0.15);
  }
  // HEX debuff weakens enemy attacks
  if (hasStatus(state.enemy, 'HEX')) dmg *= 0.75;

  // Solo guard stance mitigates 60%
  if (hero.parryStanceTimer > 0) {
    dmg *= 0.4;
    pushEvent(state, 'block', 'hero', {
      heroIndex: hero.slotIndex,
      label: 'GUARD -60%',
      color: '#56a8f5',
    });
  }

  if (!fromBossMove) {
    dmg *= 100 / (100 + hero.def * 2.2);
  }
  const finalDmg = Math.max(1, Math.round(dmg));
  let rem = finalDmg;

  if (hero.shield > 0) {
    const abs = Math.min(hero.shield, rem);
    hero.shield -= abs;
    rem -= abs;
  }

  hero.hp = Math.max(0, hero.hp - rem);
  pushEvent(state, 'enemyAttack', 'hero', {
    heroIndex: hero.slotIndex,
    actorName: sourceName,
    amount: finalDmg,
  });

  if (hero.hp <= 0) {
    hero.alive = false;
  }
}

function handleEnemyDefeated(state: ModeSaveState): void {
  const enemy = state.enemy;
  state.totalKillsThisLoop += 1;
  const wasBoss = enemy.isBoss;
  const surgeActive = state.chronoSurgeFightsLeft > 0;
  if (surgeActive && state.timeSincePlayerInput < 15) {
    state.chronoSurgeFightsLeft = Math.max(0, state.chronoSurgeFightsLeft - 1);
    state.chronoSurge = Math.round((state.chronoSurgeFightsLeft / 15) * 100);
  }

  const reward = grantXpAndGold(state, enemy.xpReward, enemy.goldReward);

  if (reward.levelsGained > 0) {
    pushEvent(state, 'levelUp', 'party', {
      label: `LEVEL ${state.level}!`,
      color: '#f7c948',
    });
  }

  if (wasBoss) {
    state.bossKillCountThisLoop += 1;
    state.sessionStats.bossWins += 1;
    const firstClearThisLoop = !state.bossDefeatedThisLoop[enemy.dungeonId];
    state.bossDefeatedThisLoop[enemy.dungeonId] = true;

    const echoBonus = surgeActive ? 1.4 + state.meta.upgrades.reservoir * 0.08 : 1;
    const echoGain = Math.round(
      enemy.echoReward * (firstClearThisLoop ? 1 : 0.35) * echoBonus,
    );
    if (echoGain > 0) {
      state.meta.echoes += echoGain;
      state.meta.totalEchoesEarned += echoGain;
    }

    if (enemy.dungeonId > state.meta.bestDungeonCleared) {
      state.meta.bestDungeonCleared = enemy.dungeonId;
    }
    if (enemy.dungeonId + 1 < DUNGEONS.length) {
      state.highestDungeonUnlocked = Math.max(state.highestDungeonUnlocked, enemy.dungeonId + 1);
    }

    // Unlock Solo Dungeon Relic permanently!
    if (state.mode === 'solo') {
      const unlock = RELIC_LIST.find((r) => r.unlockDungeon === enemy.dungeonId + 1);
      if (unlock && !state.meta.unlockedRelics.includes(unlock.id)) {
        state.meta.unlockedRelics.push(unlock.id);
        pushEvent(state, 'heartPiece', 'party', {
          label: `RELIC: ${unlock.name.toUpperCase()}!`,
          color: '#f7c948',
        });
      }
      // Every boss awards a Heart Piece!
      state.heartPieces += 1;
      if (state.heartPieces >= 4) {
        state.heartPieces -= 4;
        state.heartContainers += 1;
        pushEvent(state, 'heartPiece', 'party', {
          label: '+1 HEART CONTAINER!',
          color: '#e84a5f',
        });
      }
    }

    state.lastOutcome = 'victory';
    pushEvent(state, 'victory', 'enemy', {
      label: `BOSS SLAIN! +${echoGain} ECHO`,
      color: '#f7c948',
    });

    // Advance smoothly to next dungeon or Ascension!
    if (enemy.dungeonId + 1 < DUNGEONS.length) {
      state.dungeonId = enemy.dungeonId + 1;
      state.roomIndex = 0;
    } else {
      state.ascensionLevel += 1;
      state.meta.bestAscension = Math.max(state.meta.bestAscension, state.ascensionLevel);
      state.dungeonId = 0;
      state.roomIndex = 0;
    }
    state.roomTransitionTimer = 1.45;
    return;
  }

  // Non-boss room cleared!
  const prevHighest = state.highestRoomInDungeon[enemy.dungeonId] || 0;
  if (enemy.roomIndex + 1 > prevHighest) {
    state.highestRoomInDungeon[enemy.dungeonId] = Math.min(4, enemy.roomIndex + 1);
  }

  // Solo occasional Heart Piece chance on Room 4 elite
  if (state.mode === 'solo' && enemy.roomIndex === 3 && state.heartContainers < 10 && state.totalKillsThisLoop % 18 === 0) {
    state.heartPieces += 1;
    if (state.heartPieces >= 4) {
      state.heartPieces -= 4;
      state.heartContainers += 1;
    }
    pushEvent(state, 'heartPiece', 'party', {
      label: '+1 HEART PIECE',
      color: '#e84a5f',
    });
  }

  pushEvent(state, 'victory', 'enemy', {
    label: `+${enemy.goldReward}g +${enemy.xpReward}xp`,
    color: '#e8b949',
  });

  // Auto-advance Rooms 0->1->2->3; at Room 3 keep farming Room 3 (safe!) unless player challenges Boss
  if (enemy.roomIndex < 3) {
    state.roomIndex = enemy.roomIndex + 1;
  }
  state.roomTransitionTimer = 0.65;
}

function handlePartyDefeated(state: ModeSaveState): void {
  const wasBoss = state.enemy.isBoss;
  state.lastOutcome = wasBoss ? 'bossDefeat' : 'defeat';
  pushEvent(state, 'defeat', 'party', {
    label: wasBoss ? 'FALL BACK TO ROOM 4' : 'REGROUPING...',
    color: '#e84a5f',
  });

  // Drop back safely one room (boss drops to Room 4 = index 3)
  if (wasBoss) {
    state.roomIndex = 3;
    state.bossRetryAvailable = true;
  } else if (state.roomIndex > 0) {
    state.roomIndex = state.roomIndex - 1;
  }
  state.enemy = spawnEnemy(state.dungeonId, state.roomIndex, state.ascensionLevel);
  resetPartyForBattle(state);
  state.roomTransitionTimer = 0.9;
}

export function stepCombat(
  state: ModeSaveState,
  rawDt: number,
  actions: PlayerAction[] = [],
  rng: () => number = Math.random,
): void {
  const dt = Math.min(0.15, Math.max(0, rawDt));
  state.combatClock += dt;
  state.timeSincePlayerInput += dt;

  // Apply queued player actions
  for (const act of actions) {
    if (act.type === 'selectUnit') {
      state.focusUnitIndex = Math.max(0, Math.min(state.heroes.length - 1, act.unitIndex));
      state.timeSincePlayerInput = 0;
    } else if (act.type === 'castSkill') {
      executeSkill(state, act.unitIndex, act.skillIndex, rng);
    } else if (act.type === 'syncChain') {
      executeSyncChain(state, rng);
    } else if (act.type === 'usePotion') {
      usePotion(state);
    } else if (act.type === 'basicStrike') {
      const unit = state.heroes[act.unitIndex];
      if (unit && unit.alive && state.enemy.alive) {
        if (state.cadence === 'atb' && unit.atb >= 100) {
          unit.atb -= 100;
        }
        executeBasicStrike(state, unit, rng);
        state.timeSincePlayerInput = 0;
      }
    }
  }

  // Handle transition delay between kills
  if (state.roomTransitionTimer > 0) {
    state.roomTransitionTimer = Math.max(0, state.roomTransitionTimer - dt);
    if (state.roomTransitionTimer === 0 && !state.enemy.alive) {
      state.enemy = spawnEnemy(state.dungeonId, state.roomIndex, state.ascensionLevel);
      state.lastOutcome = 'none';
      // Gently restore 18% HP/MP between farm rooms
      for (const h of state.heroes) {
        if (h.alive) {
          h.hp = Math.min(h.maxHp, h.hp + Math.round(h.maxHp * 0.22));
          h.mp = Math.min(h.maxMp, h.mp + Math.round(h.maxMp * 0.3));
        } else {
          h.alive = true;
          h.hp = Math.round(h.maxHp * 0.45);
        }
      }
    }
    return;
  }

  const enemy = state.enemy;
  if (!enemy.alive) return;

  // Tick Focus Slow (ATB active decision buffer on bosses)
  if (state.focusSlowTimer > 0) {
    state.focusSlowTimer = Math.max(0, state.focusSlowTimer - dt);
  }
  const hasReadyUnit = getReadyUnitIndices(state).length > 0;
  const focusSlowMult =
    state.cadence === 'atb' &&
    enemy.isBoss &&
    !state.autoBattle &&
    hasReadyUnit &&
    state.focusSlowTimer > 0
      ? 0.36
      : 1;
  const enemySlowMult = hasStatus(enemy, 'SLOW') ? 0.68 : 1;
  const bramTelegraphSlow = state.mode === 'solo' && state.companionId === 'bram' ? 0.78 : 1;
  const enemyDt = dt * focusSlowMult * enemySlowMult;

  // Tick enemy statuses (Poisons & Burns)
  for (let i = enemy.statuses.length - 1; i >= 0; i--) {
    const s = enemy.statuses[i];
    s.duration -= dt;
    if ((s.tag === 'POISON' || s.tag === 'BURN') && Math.floor((s.duration + dt) * 1) !== Math.floor(s.duration * 1)) {
      dealDamageToEnemy(state, s.potency * 0.9, s.tag, {
        isBasic: false,
        isCrit: false,
        label: s.tag,
        ignoreBossDr: true,
      });
      if (!enemy.alive) return;
    }
    if (s.duration <= 0) {
      enemy.statuses.splice(i, 1);
    }
  }

  if (state.gcdTimer > 0) {
    state.gcdTimer = Math.max(0, state.gcdTimer - dt);
  }
  if (state.comboTimer > 0) {
    state.comboTimer = Math.max(0, state.comboTimer - dt);
    if (state.comboTimer === 0) state.comboStep = 0;
  }

  if (enemy.staggerTimer > 0) {
    enemy.staggerTimer = Math.max(0, enemy.staggerTimer - dt);
    if (enemy.staggerTimer === 0 && enemy.isBoss && enemy.maxArmorPlates > 0 && enemy.armorPlates <= 0) {
      enemy.armorPlates = enemy.maxArmorPlates;
    }
  }

  // Tick hero timers, ATB / CDs, and auto-battle/idle safety
  for (let i = 0; i < state.heroes.length; i++) {
    const h = state.heroes[i];
    if (!h.alive) continue;

    h.buffAtkTimer = Math.max(0, h.buffAtkTimer - dt);
    h.evadeTimer = Math.max(0, h.evadeTimer - dt);
    h.parryStanceTimer = Math.max(0, h.parryStanceTimer - dt);
    h.parryPerfectTimer = Math.max(0, h.parryPerfectTimer - dt);
    h.slowTimer = Math.max(0, h.slowTimer - dt);
    h.hexTimer = Math.max(0, h.hexTimer - dt);

    if (h.burnTimer > 0) {
      const prevSec = Math.floor(h.burnTimer);
      h.burnTimer = Math.max(0, h.burnTimer - dt);
      if (Math.floor(h.burnTimer) !== prevSec && !h.isCompanion) {
        const burnDmg = Math.max(1, Math.round(h.maxHp * 0.035));
        h.hp = Math.max(1, h.hp - burnDmg);
      }
    }

    // Cooldowns tick in realtime (and for Solo parry lock in ATB)
    for (let s = 0; s < h.cooldowns.length; s++) {
      h.cooldowns[s] = Math.max(0, (h.cooldowns[s] || 0) - dt);
    }

    // Auto potion safety when HP < 28% and auto-battle or idle
    if (!h.isCompanion && h.hp / h.maxHp < 0.28 && (state.autoBattle || state.timeSincePlayerInput > 4)) {
      usePotion(state);
    }

    const slowFactor = h.slowTimer > 0 ? 0.72 : 1;

    if (state.cadence === 'atb') {
      h.atb = Math.min(200, h.atb + h.spd * 42 * slowFactor * dt);
      if (h.atb >= 100) {
        // Trigger Focus Slow briefly when a unit becomes READY on a boss
        if (enemy.isBoss && !state.autoBattle && h.idleWaitTimer === 0) {
          state.focusSlowTimer = Math.max(state.focusSlowTimer, 2.2);
        }
        h.idleWaitTimer += dt;
        // CRITICAL IDLE SAFETY: On Rooms 1-4 (or AUTO mode), auto-strike after 0.4s if idle!
        const shouldAutoStrike =
          state.autoBattle || (!enemy.isBoss && state.timeSincePlayerInput >= 2.8);
        if (shouldAutoStrike && h.idleWaitTimer >= 0.4) {
          h.atb -= 100;
          h.idleWaitTimer = 0;
          executeBasicStrike(state, h, rng);
          if (!enemy.alive) return;
        }
      } else {
        h.idleWaitTimer = 0;
      }
    } else {
      // REAL-TIME: continuous auto-attacks
      h.autoTimer -= dt * h.spd * slowFactor;
      if (h.autoTimer <= 0) {
        h.autoTimer = 1.32;
        executeBasicStrike(state, h, rng);
        if (!enemy.alive) return;
      }
      // Subtle visual ATB mirror so hero strip bar feels alive
      h.atb = Math.min(100, Math.round((1 - Math.max(0, h.autoTimer) / 1.32) * 100));
    }
  }

  // Boss Telegraph & Enemy Attacks
  if (enemy.staggerTimer <= 0) {
    if (enemy.telegraph) {
      const tele = enemy.telegraph;
      tele.elapsed += enemyDt * bramTelegraphSlow;
      tele.inParryWindow = tele.elapsed >= tele.duration - tele.parryWindow;

      if (tele.elapsed >= tele.duration) {
        // Check if Solo Hero pre-buffered a Perfect Parry
        const soloHero = state.heroes[0];
        if (state.mode === 'solo' && soloHero && soloHero.parryPerfectTimer > 0) {
          triggerPerfectParry(state, soloHero, rng);
        } else {
          const move = tele.move;
          enemy.telegraph = null;
          enemy.bossMoveCooldown = Math.max(4.4, 6.2 - enemy.phase * 0.5);

          if (move.kind === 'shield' && move.shieldPct) {
            const shieldAmt = Math.round(enemy.maxHp * move.shieldPct);
            enemy.shield = Math.max(enemy.shield, shieldAmt);
            enemy.maxShield = Math.max(enemy.maxShield, shieldAmt);
            pushEvent(state, 'shield', 'enemy', {
              amount: shieldAmt,
              label: move.name.toUpperCase(),
              color: '#f29a3f',
            });
          } else if (move.kind === 'heal' && move.healPct) {
            const healAmt = Math.round(enemy.maxHp * move.healPct);
            enemy.hp = Math.min(enemy.maxHp, enemy.hp + healAmt);
            pushEvent(state, 'heal', 'enemy', {
              amount: healAmt,
              label: move.name.toUpperCase(),
              color: '#e84a5f',
            });
          }

          // Deal boss move damage
          const aliveTargets = state.heroes.filter((h) => h.alive && !h.isCompanion);
          if (move.kind === 'multi' || move.kind === 'ultimate') {
            for (const target of aliveTargets) {
              const dmg = target.maxHp * move.damagePct * (move.kind === 'multi' ? 0.96 : 0.88);
              applyDamageToHero(state, target, dmg, move.name, true);
              if (move.appliesTag === 'BURN') target.burnTimer = 5;
              if (move.appliesTag === 'SLOW') target.slowTimer = 5;
              if (move.appliesTag === 'HEX') target.hexTimer = 5;
            }
          } else if (aliveTargets.length > 0) {
            const target = aliveTargets[0];
            applyDamageToHero(state, target, target.maxHp * move.damagePct, move.name, true);
          }
        }
      }
    } else {
      // Trigger next boss telegraph
      if (enemy.isBoss) {
        enemy.bossMoveCooldown -= enemyDt;
        const bossDef = DUNGEONS[enemy.dungeonId].boss;
        if (enemy.bossMoveCooldown <= 0 && bossDef.bossMoves && bossDef.bossMoves.length > 0) {
          const move = bossDef.bossMoves[enemy.bossMoveIndex % bossDef.bossMoves.length];
          enemy.bossMoveIndex += 1;
          enemy.telegraph = {
            move,
            elapsed: 0,
            duration: move.windupDuration,
            parryWindow: move.parryWindow,
            inParryWindow: false,
            resolved: false,
          };
          pushEvent(state, 'telegraph', 'enemy', {
            label: `${move.name.toUpperCase()}!`,
            color: '#e84a5f',
          });
        }
      }

      // Normal enemy auto-attack
      enemy.attackTimer -= enemyDt * enemy.spd;
      if (enemy.attackTimer <= 0) {
        enemy.attackTimer = enemy.isBoss ? 2.15 : 2.05;
        const aliveTargets = state.heroes.filter((h) => h.alive && !h.isCompanion);
        if (aliveTargets.length > 0) {
          const targetIdx =
            rng() < 0.55 ? 0 : Math.floor(rng() * aliveTargets.length);
          const target = aliveTargets[targetIdx];
          const raw = enemy.atk * (0.9 + rng() * 0.2);
          applyDamageToHero(state, target, raw, enemy.name, false);
        }
      }
    }
  }

  // Defeat check
  const anyAlive = state.heroes.some((h) => h.alive && !h.isCompanion);
  if (!anyAlive) {
    handlePartyDefeated(state);
  }
}
