import { CLASS_MAP, PARTY_PRESETS } from './data/classes';
import { DUNGEONS } from './data/dungeons';
import {
  createEmptyUpgrades,
  FORGE_INFO,
  getForgeCost,
  getPotionCost,
  getXpToNext,
} from './data/meta';
import {
  COMPANION_MAP,
  RELIC_MAP,
  SOLO_BLADE_SKILL,
  SOLO_HERO_BASE,
  SOLO_PARRY_SKILL,
} from './data/solo';
import type {
  ClassId,
  CombatCadence,
  CompanionId,
  EnemyUnitState,
  ForgeSlot,
  GameMode,
  HeroUnitState,
  ModeMetaState,
  ModeSaveState,
  RelicId,
  RootSaveData,
  SkillDef,
  SkillProgress,
  SoloCombatStyle,
} from './types';

// Defaults tuned by headless sim (updated if sim recommends otherwise)
export let DEFAULT_CADENCE_PARTY: CombatCadence = 'atb';
export let DEFAULT_CADENCE_SOLO: CombatCadence = 'realtime';

export function getDefaultCadence(mode: GameMode): CombatCadence {
  return mode === 'party' ? DEFAULT_CADENCE_PARTY : DEFAULT_CADENCE_SOLO;
}

export function getAscensionScale(ascension: number): number {
  return Math.pow(1.65, ascension);
}

export function getMasteryBonus(meta: ModeMetaState, classId?: ClassId, companionId?: CompanionId): {
  atkPct: number;
  hpDefPct: number;
  spdPct: number;
} {
  let atkPct = 0;
  let hpDefPct = 0;
  let spdPct = 0;
  // Every 10 cumulative levels across loops grants global mastery!
  Object.entries(meta.classMastery).forEach(([id, lv]) => {
    const tiers = Math.floor((lv || 0) / 10);
    if (tiers <= 0) return;
    if (id === 'paladin' || id === 'cleric') hpDefPct += tiers * 0.03;
    if (id === 'fighter' || id === 'wizard') atkPct += tiers * 0.03;
    if (id === 'rogue' || id === 'ranger') spdPct += tiers * 0.025;
  });
  Object.entries(meta.companionMastery).forEach(([id, lv]) => {
    const tiers = Math.floor((lv || 0) / 10);
    if (tiers <= 0) return;
    if (id === 'lumina') hpDefPct += tiers * 0.04;
    if (id === 'umbra') atkPct += tiers * 0.04;
    if (id === 'bram') spdPct += tiers * 0.035;
  });
  if (classId && meta.classMastery[classId]) {
    atkPct += Math.floor((meta.classMastery[classId] || 0) / 20) * 0.02;
  }
  if (companionId && meta.companionMastery[companionId]) {
    atkPct += Math.floor((meta.companionMastery[companionId] || 0) / 20) * 0.03;
  }
  return { atkPct, hpDefPct, spdPct };
}

export function getUnitSkillDefs(state: ModeSaveState, unit: HeroUnitState): SkillDef[] {
  if (state.mode === 'party' && unit.classId) {
    return CLASS_MAP[unit.classId].skills;
  }
  if (unit.isSoloHero) {
    const relicSkill = RELIC_MAP[state.activeRelic].skill;
    return [SOLO_BLADE_SKILL, SOLO_PARRY_SKILL, relicSkill];
  }
  if (unit.isCompanion && unit.companionId) {
    return [COMPANION_MAP[unit.companionId].skill];
  }
  return [];
}

export function getSkillSkillProgress(unit: HeroUnitState, skillIndex: number): SkillProgress {
  if (!unit.skills[skillIndex]) {
    unit.skills[skillIndex] = { level: 1 };
  }
  return unit.skills[skillIndex];
}

export function spawnEnemy(
  dungeonId: number,
  roomIndex: number,
  ascensionLevel = 0,
): EnemyUnitState {
  const safeDungeon = Math.max(0, Math.min(DUNGEONS.length - 1, dungeonId));
  const dungeon = DUNGEONS[safeDungeon];
  const isBoss = roomIndex >= 4;
  const def = isBoss ? dungeon.boss : dungeon.rooms[Math.max(0, Math.min(3, roomIndex))];
  const scale = getAscensionScale(ascensionLevel);
  const maxHp = Math.round(def.hp * scale);

  return {
    defId: def.id,
    spriteKey: def.spriteKey,
    name: ascensionLevel > 0 ? `${def.name} +${ascensionLevel}` : def.name,
    isBoss: def.isBoss,
    dungeonId: safeDungeon,
    roomIndex: isBoss ? 4 : Math.max(0, Math.min(3, roomIndex)),
    hp: maxHp,
    maxHp,
    shield: 0,
    maxShield: 0,
    atk: Math.round(def.atk * scale),
    def: Math.round(def.def * Math.pow(1.25, ascensionLevel)),
    spd: def.spd * (1 + ascensionLevel * 0.08),
    atb: 0,
    attackTimer: isBoss ? 1.4 : 1.1,
    bossMoveCooldown: isBoss ? 2.8 : 999,
    bossMoveIndex: 0,
    phase: 1,
    staggerMeter: 0,
    staggerTimer: 0,
    armorPlates: isBoss ? 3 : 0,
    maxArmorPlates: isBoss ? 3 : 0,
    telegraph: null,
    statuses: [],
    xpReward: Math.round(def.xpReward * Math.pow(1.45, ascensionLevel)),
    goldReward: Math.round(def.goldReward * Math.pow(1.5, ascensionLevel)),
    echoReward: Math.round((def.echoReward || 0) * (1 + ascensionLevel * 0.65)),
    alive: true,
    phase2Triggered: false,
    phase3Triggered: false,
  };
}

function createHeroUnitFromClass(
  classId: ClassId,
  slotIndex: number,
  existing?: HeroUnitState,
): HeroUnitState {
  const def = CLASS_MAP[classId];
  return {
    uid: `party_${slotIndex}_${classId}`,
    slotIndex,
    name: def.name,
    classId,
    hp: existing ? existing.hp : def.baseHp,
    maxHp: def.baseHp,
    mp: existing ? existing.mp : def.baseMp,
    maxMp: def.baseMp,
    shield: 0,
    atk: def.baseAtk,
    def: def.baseDef,
    spd: def.baseSpd,
    crit: def.baseCrit,
    atb: existing ? existing.atb : slotIndex * 18,
    autoTimer: 0.4 + slotIndex * 0.12,
    idleWaitTimer: 0,
    cooldowns: [0, 0, 0],
    attackCounter: 0,
    buffAtkTimer: 0,
    buffAtkPct: 0,
    evadeTimer: 0,
    guaranteedCrit: false,
    parryStanceTimer: 0,
    parryPerfectTimer: 0,
    riposteTimer: 0,
    burnTimer: 0,
    slowTimer: 0,
    hexTimer: 0,
    alive: true,
    skills: existing?.skills?.length === 3
      ? existing.skills.map((s) => ({ ...s }))
      : [{ level: 1 }, { level: 1 }, { level: 1 }],
  };
}

function createSoloUnits(
  companionId: CompanionId,
  existingHero?: HeroUnitState,
  existingComp?: HeroUnitState,
): HeroUnitState[] {
  const compDef = COMPANION_MAP[companionId];
  const hero: HeroUnitState = {
    uid: 'solo_hero',
    slotIndex: 0,
    name: SOLO_HERO_BASE.name,
    isSoloHero: true,
    hp: existingHero ? existingHero.hp : SOLO_HERO_BASE.baseHearts * SOLO_HERO_BASE.hpPerHeart,
    maxHp: SOLO_HERO_BASE.baseHearts * SOLO_HERO_BASE.hpPerHeart,
    mp: 100,
    maxMp: 100,
    shield: 0,
    atk: SOLO_HERO_BASE.baseAtk,
    def: SOLO_HERO_BASE.baseDef,
    spd: SOLO_HERO_BASE.baseSpd,
    crit: SOLO_HERO_BASE.baseCrit,
    atb: existingHero ? existingHero.atb : 50,
    autoTimer: 0.35,
    idleWaitTimer: 0,
    cooldowns: [0, 0, 0],
    attackCounter: 0,
    buffAtkTimer: 0,
    buffAtkPct: 0,
    evadeTimer: 0,
    guaranteedCrit: false,
    parryStanceTimer: 0,
    parryPerfectTimer: 0,
    riposteTimer: 0,
    burnTimer: 0,
    slowTimer: 0,
    hexTimer: 0,
    alive: true,
    skills: existingHero?.skills?.length === 3
      ? existingHero.skills.map((s) => ({ ...s }))
      : [{ level: 1 }, { level: 1 }, { level: 1 }],
  };
  const comp: HeroUnitState = {
    uid: `solo_comp_${companionId}`,
    slotIndex: 1,
    name: compDef.name,
    companionId,
    isCompanion: true,
    hp: 100,
    maxHp: 100,
    mp: 100,
    maxMp: 100,
    shield: 0,
    atk: 44,
    def: 10,
    spd: compDef.baseSpd,
    crit: 0.18,
    atb: existingComp ? existingComp.atb : 30,
    autoTimer: 0.7,
    idleWaitTimer: 0,
    cooldowns: [0],
    attackCounter: 0,
    buffAtkTimer: 0,
    buffAtkPct: 0,
    evadeTimer: 0,
    guaranteedCrit: false,
    parryStanceTimer: 0,
    parryPerfectTimer: 0,
    riposteTimer: 0,
    burnTimer: 0,
    slowTimer: 0,
    hexTimer: 0,
    alive: true,
    skills: existingComp?.skills?.length === 1
      ? existingComp.skills.map((s) => ({ ...s }))
      : [{ level: 1 }],
  };
  return [hero, comp];
}

export function recomputeHeroStats(state: ModeSaveState, fullHeal = false): void {
  const lvScale = 1 + (state.level - 1) * 0.18;
  const hpLvScale = 1 + (state.level - 1) * 0.16;
  const echoMight = 1 + state.meta.upgrades.might * 0.22;
  const echoBulwark = 1 + state.meta.upgrades.bulwark * 0.22;
  const echoHaste = 1 + state.meta.upgrades.haste * 0.09;
  const forgeAtk = 1 + state.forge.weapon * 0.16;
  const forgeDef = 1 + state.forge.armor * 0.16;
  const forgeFocusMp = 1 + state.forge.focus * 0.12;

  const hasRanger = state.mode === 'party' && state.partyClasses.includes('ranger');
  const hasUmbra = state.mode === 'solo' && state.companionId === 'umbra';

  for (const unit of state.heroes) {
    const prevMaxHp = unit.maxHp || 1;
    const prevRatio = unit.alive ? unit.hp / prevMaxHp : 0;
    const mastery = getMasteryBonus(state.meta, unit.classId, unit.companionId);

    if (state.mode === 'party' && unit.classId) {
      const def = CLASS_MAP[unit.classId];
      unit.maxHp = Math.round(
        def.baseHp * hpLvScale * forgeDef * echoBulwark * (1 + mastery.hpDefPct),
      );
      unit.maxMp = Math.round(def.baseMp * (1 + (state.level - 1) * 0.08) * forgeFocusMp);
      unit.atk = Math.round(
        def.baseAtk * lvScale * forgeAtk * echoMight * (1 + mastery.atkPct),
      );
      unit.def = Math.round(
        def.baseDef * (1 + (state.level - 1) * 0.11) * forgeDef * echoBulwark * (1 + mastery.hpDefPct),
      );
      unit.spd = def.baseSpd * echoHaste * (1 + mastery.spdPct);
      unit.crit = Math.min(0.85, def.baseCrit + (hasRanger ? 0.08 : 0));
    } else if (unit.isSoloHero) {
      const bonusContainers = Math.floor(state.meta.heartPiecesPermanent / 4);
      const totalHearts = state.heartContainers + bonusContainers;
      unit.maxHp = Math.round(
        totalHearts * SOLO_HERO_BASE.hpPerHeart * hpLvScale * forgeDef * echoBulwark * (1 + mastery.hpDefPct),
      );
      unit.maxMp = 100;
      unit.atk = Math.round(
        SOLO_HERO_BASE.baseAtk * lvScale * forgeAtk * echoMight * (1 + mastery.atkPct),
      );
      unit.def = Math.round(
        SOLO_HERO_BASE.baseDef * (1 + (state.level - 1) * 0.12) * forgeDef * echoBulwark * (1 + mastery.hpDefPct),
      );
      unit.spd = SOLO_HERO_BASE.baseSpd * echoHaste * (1 + mastery.spdPct);
      unit.crit = Math.min(0.85, SOLO_HERO_BASE.baseCrit + (hasUmbra ? 0.15 : 0));
    } else if (unit.isCompanion && unit.companionId) {
      const compDef = COMPANION_MAP[unit.companionId];
      unit.maxHp = state.heroes[0]?.maxHp || 500;
      unit.maxMp = 100;
      unit.atk = Math.round(
        42 * lvScale * forgeAtk * echoMight * (1 + mastery.atkPct),
      );
      unit.def = 15;
      unit.spd = compDef.baseSpd * echoHaste * (1 + mastery.spdPct);
      unit.crit = Math.min(0.85, 0.18 + (hasUmbra ? 0.15 : 0));
    }

    if (fullHeal) {
      unit.hp = unit.maxHp;
      unit.mp = unit.maxMp;
      unit.shield = 0;
      unit.alive = true;
    } else {
      unit.hp = Math.min(unit.maxHp, Math.max(unit.alive ? 1 : 0, Math.round(prevRatio * unit.maxHp)));
      unit.mp = Math.min(unit.maxMp, unit.mp);
    }
  }
}

export function createEmptyMeta(mode: GameMode): ModeMetaState {
  return {
    loopCount: 1,
    echoes: 0,
    totalEchoesEarned: 0,
    bestDungeonCleared: -1,
    bestAscension: 0,
    upgrades: createEmptyUpgrades(),
    classMastery: {},
    companionMastery: {},
    unlockedRelics: mode === 'solo' ? ['boomerang'] : [],
    heartPiecesPermanent: 0,
  };
}

export function createInitialModeState(
  mode: GameMode,
  now = Date.now(),
  metaOverride?: ModeMetaState,
): ModeSaveState {
  const meta = metaOverride ? structuredClone(metaOverride) : createEmptyMeta(mode);
  const partyClasses: [ClassId, ClassId, ClassId, ClassId] = [...PARTY_PRESETS[0].members];
  const companionId: CompanionId = 'lumina';

  const startLevel = 1 + meta.upgrades.memory * 2;
  const startSp = 1 + meta.upgrades.memory * 2; // Start with 1 SP so players can experiment fast!
  const waystoneDungeon = Math.min(
    Math.max(0, meta.bestDungeonCleared + 1),
    meta.upgrades.waystone,
    DUNGEONS.length - 1,
  );

  const heroes =
    mode === 'party'
      ? partyClasses.map((cls, i) => createHeroUnitFromClass(cls, i))
      : createSoloUnits(companionId);

  const state: ModeSaveState = {
    mode,
    cadence: getDefaultCadence(mode),
    soloStyle: 'momentum',
    comboStep: 0,
    comboTimer: 0,
    gcdTimer: 0,
    hasDrafted: false,
    partyClasses,
    companionId,
    activeRelic: 'boomerang',
    dungeonId: waystoneDungeon,
    roomIndex: 0,
    highestDungeonUnlocked: Math.max(0, Math.min(DUNGEONS.length - 1, meta.bestDungeonCleared + 1)),
    highestRoomInDungeon: [0, 0, 0, 0],
    ascensionLevel: 0,
    level: startLevel,
    xp: 0,
    xpToNext: getXpToNext(startLevel),
    gold: 60,
    skillPoints: startSp,
    potionsRemaining: 3,
    courage: 30,
    heartContainers: SOLO_HERO_BASE.baseHearts,
    heartPieces: 0,
    bossDefeatedThisLoop: [false, false, false, false],
    bossKillCountThisLoop: 0,
    totalKillsThisLoop: 0,
    autoBattle: false,
    focusUnitIndex: 0,
    chronoSurge: 25,
    chronoSurgeFightsLeft: 4,
    forge: {
      weapon: 0,
      armor: 0,
      focus: 0,
      potions: 3,
      maxPotions: 5,
    },
    heroes,
    enemy: spawnEnemy(waystoneDungeon, 0, 0),
    meta,
    combatClock: 0,
    timeSincePlayerInput: 0,
    focusSlowTimer: 0,
    roomTransitionTimer: 0,
    lastOutcome: 'none',
    bossRetryAvailable: false,
    nextEventId: 1,
    events: [],
    lastSavedAt: now,
    totalIdleSeconds: 0,
    sessionStats: {
      interrupts: 0,
      parries: 0,
      combos: 0,
      syncChains: 0,
      skillsCast: 0,
      bossAttempts: 0,
      bossWins: 0,
      chainsCompleted: 0,
    },
  };

  recomputeHeroStats(state, true);
  return state;
}

export function createInitialRootSave(now = Date.now()): RootSaveData {
  return {
    version: 1,
    activeMode: 'solo',
    muted: false,
    slots: {
      party: createInitialModeState('party', now),
      solo: createInitialModeState('solo', now),
    },
    lastOpenedAt: now,
  };
}

export function applyPartyDraft(
  state: ModeSaveState,
  classes: [ClassId, ClassId, ClassId, ClassId],
): void {
  if (state.mode !== 'party') return;
  state.partyClasses = [...classes];
  state.heroes = classes.map((cls, i) => createHeroUnitFromClass(cls, i));
  state.focusUnitIndex = 0;
  state.hasDrafted = true;
  recomputeHeroStats(state, true);
}

export function applyCompanionDraft(
  state: ModeSaveState,
  companionId: CompanionId,
): void {
  if (state.mode !== 'solo') return;
  state.companionId = companionId;
  state.heroes = createSoloUnits(companionId, state.heroes[0]);
  state.focusUnitIndex = 0;
  state.hasDrafted = true;
  recomputeHeroStats(state, true);
}

export function upgradeSkill(
  state: ModeSaveState,
  unitIndex: number,
  skillIndex: number,
): boolean {
  const unit = state.heroes[unitIndex];
  if (!unit) return false;
  const prog = getSkillSkillProgress(unit, skillIndex);
  if (prog.level >= 10) return false;
  if (state.skillPoints < 1) return false;
  state.skillPoints -= 1;
  prog.level += 1;
  return true;
}

export function choosePerk(
  state: ModeSaveState,
  unitIndex: number,
  skillIndex: number,
  tier: 'lv3' | 'lv6',
  choice: 0 | 1,
): boolean {
  const unit = state.heroes[unitIndex];
  if (!unit) return false;
  const prog = getSkillSkillProgress(unit, skillIndex);
  if (tier === 'lv3' && prog.level < 3) return false;
  if (tier === 'lv6' && prog.level < 6) return false;
  if (tier === 'lv3') prog.perkLv3 = choice;
  else prog.perkLv6 = choice;
  return true;
}

export function buyForgeTier(state: ModeSaveState, slot: ForgeSlot): boolean {
  const current = state.forge[slot];
  const cost = getForgeCost(slot, current, state.meta.upgrades.forge);
  if (state.gold < cost) return false;
  state.gold -= cost;
  state.forge[slot] = current + 1;
  recomputeHeroStats(state, false);
  return true;
}

export function getNextForgeInfo(state: ModeSaveState, slot: ForgeSlot) {
  const current = state.forge[slot];
  const cost = getForgeCost(slot, current, state.meta.upgrades.forge);
  return { ...FORGE_INFO[slot], tier: current, cost };
}

export function buyPotion(state: ModeSaveState): boolean {
  if (state.potionsRemaining >= state.forge.maxPotions) return false;
  const cost = getPotionCost(state.level, state.meta.upgrades.forge);
  if (state.gold < cost) return false;
  state.gold -= cost;
  state.potionsRemaining += 1;
  state.forge.potions = state.potionsRemaining;
  return true;
}

export function switchRelic(state: ModeSaveState, relicId: RelicId): boolean {
  if (state.mode !== 'solo') return false;
  if (!state.meta.unlockedRelics.includes(relicId)) return false;
  state.activeRelic = relicId;
  return true;
}

export function cycleRelic(state: ModeSaveState): boolean {
  if (state.mode !== 'solo') return false;
  const unlocked = state.meta.unlockedRelics;
  if (unlocked.length <= 1) return false;
  const idx = unlocked.indexOf(state.activeRelic);
  state.activeRelic = unlocked[(idx + 1) % unlocked.length];
  return true;
}

export function resetPartyForBattle(state: ModeSaveState): void {
  recomputeHeroStats(state, true);
  for (const h of state.heroes) {
    h.burnTimer = 0;
    h.slowTimer = 0;
    h.hexTimer = 0;
    h.evadeTimer = 0;
    h.parryStanceTimer = 0;
    h.parryPerfectTimer = 0;
    h.buffAtkTimer = 0;
    h.buffAtkPct = 0;
    h.guaranteedCrit = false;
    h.atb = Math.max(45, h.slotIndex * 22);
    h.cooldowns = h.cooldowns.map(() => 0);
  }
  state.potionsRemaining = Math.max(state.potionsRemaining, Math.min(2, state.forge.maxPotions));
  state.roomTransitionTimer = 0;
  state.lastOutcome = 'none';
  state.comboStep = 0;
  state.comboTimer = 0;
  state.gcdTimer = 0;
}

export function selectDungeonRoom(
  state: ModeSaveState,
  dungeonId: number,
  roomIndex: number,
): boolean {
  if (dungeonId < 0 || dungeonId >= DUNGEONS.length) return false;
  if (dungeonId > state.highestDungeonUnlocked) return false;
  const clampedRoom = Math.max(0, Math.min(4, roomIndex));
  state.dungeonId = dungeonId;
  state.roomIndex = clampedRoom;
  state.bossRetryAvailable = false;
  state.enemy = spawnEnemy(dungeonId, clampedRoom, state.ascensionLevel);
  resetPartyForBattle(state);
  if (clampedRoom === 4) {
    state.sessionStats.bossAttempts += 1;
  }
  return true;
}

export function challengeBoss(state: ModeSaveState): boolean {
  return selectDungeonRoom(state, state.dungeonId, 4);
}

export function setCadence(state: ModeSaveState, cadence: CombatCadence): void {
  state.cadence = cadence;
  state.focusSlowTimer = 0;
  state.timeSincePlayerInput = 0;
}

export function setSoloStyle(state: ModeSaveState, style: SoloCombatStyle): void {
  state.soloStyle = style;
  state.comboStep = 0;
  state.comboTimer = 0;
  state.gcdTimer = 0;
  state.heroes.forEach((h) => {
    h.cooldowns = h.cooldowns.map(() => 0);
  });
}

export function hydrateModeState(state: ModeSaveState): void {
  if (!state.soloStyle) state.soloStyle = 'momentum';
  if (state.comboStep === undefined) state.comboStep = 0;
  if (state.comboTimer === undefined) state.comboTimer = 0;
  if (state.gcdTimer === undefined) state.gcdTimer = 0;
  if (state.enemy) {
    if (state.enemy.maxArmorPlates === undefined) {
      state.enemy.maxArmorPlates = state.enemy.isBoss ? 3 : 0;
    }
    if (state.enemy.armorPlates === undefined) {
      state.enemy.armorPlates = state.enemy.isBoss ? 3 : 0;
    }
  }
  if (state.sessionStats && state.sessionStats.chainsCompleted === undefined) {
    state.sessionStats.chainsCompleted = 0;
  }
}

export function setAutoBattle(state: ModeSaveState, auto: boolean): void {
  state.autoBattle = auto;
}

export function grantXpAndGold(
  state: ModeSaveState,
  xpGain: number,
  goldGain: number,
): { levelsGained: number; spGained: number } {
  const hasRanger = state.mode === 'party' && state.partyClasses.includes('ranger');
  const hasBram = state.mode === 'solo' && state.companionId === 'bram';
  const surgeMult = state.chronoSurgeFightsLeft > 0
    ? 1 + 0.25 + state.meta.upgrades.reservoir * 0.05
    : 1;

  const finalXp = Math.round(xpGain * surgeMult * (hasBram ? 1.2 : 1));
  const finalGold = Math.round(
    goldGain * surgeMult * (hasRanger ? 1.2 : 1) * (hasBram ? 1.2 : 1),
  );

  state.xp += finalXp;
  state.gold += finalGold;

  let levelsGained = 0;
  let spGained = 0;
  while (state.xp >= state.xpToNext) {
    state.xp -= state.xpToNext;
    state.level += 1;
    state.xpToNext = getXpToNext(state.level);
    levelsGained += 1;
    // Grant 1 SP every level + extra 1 every 3 levels
    const sp = state.level % 3 === 0 ? 2 : 1;
    state.skillPoints += sp;
    spGained += sp;
  }

  if (levelsGained > 0) {
    recomputeHeroStats(state, false);
    // Heal 35% HP on level up for great mobile pacing
    for (const h of state.heroes) {
      if (h.alive) {
        h.hp = Math.min(h.maxHp, h.hp + Math.round(h.maxHp * 0.35));
        h.mp = Math.min(h.maxMp, h.mp + Math.round(h.maxMp * 0.45));
      }
    }
  }
  return { levelsGained, spGained };
}
