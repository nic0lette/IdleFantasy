export type GameMode = 'party' | 'solo';
export type CombatCadence = 'realtime' | 'atb';
export type SoloCombatStyle = 'momentum' | 'hybrid';

export type ClassId = 'paladin' | 'fighter' | 'rogue' | 'wizard' | 'cleric' | 'ranger';
export type CompanionId = 'lumina' | 'umbra' | 'bram';
export type RelicId = 'boomerang' | 'lantern' | 'chain' | 'prism';

export type StatusTag =
  | 'EXPOSE'
  | 'MARK'
  | 'POISON'
  | 'BURN'
  | 'HEX'
  | 'STAGGER'
  | 'SLOW';

export type SkillRole =
  | 'damage'
  | 'interrupt'
  | 'expose'
  | 'mark'
  | 'poison'
  | 'burn'
  | 'hex'
  | 'detonate'
  | 'heal'
  | 'ward'
  | 'evade'
  | 'parry'
  | 'counter';

export interface PerkDef {
  id: string;
  name: string;
  desc: string;
  effect: {
    powerMult?: number;
    cdMult?: number;
    staggerBonus?: number;
    healOnInterruptPct?: number;
    bonusTag?: StatusTag;
    critBonus?: number;
    shieldBonus?: number;
    atbRefund?: number;
    mpRefund?: number;
    detonateBonus?: number;
    reflectBonus?: number;
  };
}

export interface SkillDef {
  id: string;
  name: string;
  shortName: string;
  desc: string;
  icon: string;
  roles: SkillRole[];
  power: number; // multiplier of ATK
  hits?: number;
  mpCost: number;
  courageCost?: number;
  courageGain?: number;
  cooldown: number; // seconds in realtime mode
  atbCost: number; // 0-100 normally 100
  applyTag?: StatusTag;
  tagDuration?: number;
  detonatesTags?: StatusTag[];
  detonateMult?: number; // extra bonus damage multiplier when detonating
  healPct?: number; // % max HP healed (party or self)
  shieldPct?: number; // % max HP party/self shield
  staggerPower?: number; // stagger meter fill 0-100
  interrupt?: boolean;
  cleanse?: boolean;
  buffAtkPct?: number;
  buffAtkDuration?: number;
  buffEvadeDuration?: number;
  grantsGuaranteedCrit?: boolean;
  mpBoost?: number;
  atbBoost?: number;
  perkLv3: [PerkDef, PerkDef];
  perkLv6: [PerkDef, PerkDef];
}

export interface ClassDef {
  id: ClassId;
  name: string;
  roleTitle: string;
  accentColor: string;
  passiveDesc: string;
  baseHp: number;
  baseMp: number;
  baseAtk: number;
  baseDef: number;
  baseSpd: number; // governs ATB fill rate & auto-attack speed
  baseCrit: number;
  skills: [SkillDef, SkillDef, SkillDef];
}

export interface CompanionDef {
  id: CompanionId;
  name: string;
  title: string;
  accentColor: string;
  passiveDesc: string;
  baseSpd: number;
  skill: SkillDef;
}

export interface RelicDef {
  id: RelicId;
  name: string;
  shortName: string;
  unlockDungeon: number; // 0 = start, 1 = D1 boss, 2 = D2 boss, 3 = D3 boss
  accentColor: string;
  desc: string;
  skill: SkillDef;
}

export interface PartyPreset {
  id: string;
  name: string;
  desc: string;
  members: [ClassId, ClassId, ClassId, ClassId];
}

export interface BossMoveDef {
  id: string;
  name: string;
  kind: 'ultimate' | 'shield' | 'heal' | 'multi';
  damagePct: number; // % of hero max HP
  windupDuration: number; // total amber + crimson telegraph seconds
  parryWindow: number; // final seconds marked crimson "PARRY NOW!"
  shieldPct?: number; // % of boss max HP if kind === 'shield'
  healPct?: number; // % of boss max HP if kind === 'heal'
  appliesTag?: 'BURN' | 'SLOW' | 'HEX';
  interruptable: boolean;
}

export interface EnemyDef {
  id: string;
  name: string;
  isBoss: boolean;
  spriteKey: string;
  hp: number;
  atk: number;
  def: number;
  spd: number;
  xpReward: number;
  goldReward: number;
  echoReward?: number;
  weakTo: string[];
  bossMoves?: BossMoveDef[];
  phase2AtPct?: number;
  phase3AtPct?: number;
}

export interface DungeonDef {
  id: number; // 0..3
  name: string;
  theme: 'shrine' | 'foundry' | 'spire' | 'sanctum';
  recommendedLoop: number;
  intel: string;
  rooms: [EnemyDef, EnemyDef, EnemyDef, EnemyDef];
  boss: EnemyDef;
}

export interface EchoUpgradeDef {
  id: EchoUpgradeId;
  name: string;
  desc: string;
  maxRank: number;
  baseCost: number;
  costMult: number;
  effectPerRankText: string;
}

export type EchoUpgradeId =
  | 'might'
  | 'haste'
  | 'memory'
  | 'reservoir'
  | 'forge'
  | 'bulwark'
  | 'waystone';

export type ForgeSlot = 'weapon' | 'armor' | 'focus';

export interface SkillProgress {
  level: number; // 1..10
  perkLv3?: 0 | 1;
  perkLv6?: 0 | 1;
}

export interface HeroUnitState {
  uid: string;
  slotIndex: number;
  name: string;
  classId?: ClassId;
  companionId?: CompanionId;
  isSoloHero?: boolean;
  isCompanion?: boolean;
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  shield: number;
  atk: number;
  def: number;
  spd: number;
  crit: number;
  atb: number; // 0..200 (2 charges!)
  autoTimer: number;
  idleWaitTimer: number;
  cooldowns: number[];
  attackCounter: number;
  buffAtkTimer: number;
  buffAtkPct: number;
  evadeTimer: number;
  guaranteedCrit: boolean;
  parryStanceTimer: number;
  parryPerfectTimer: number;
  riposteTimer: number;
  burnTimer: number;
  slowTimer: number;
  hexTimer: number;
  alive: boolean;
  skills: SkillProgress[];
}

export interface ActiveStatus {
  tag: StatusTag;
  duration: number;
  maxDuration: number;
  potency: number;
  sourceUid: string;
}

export interface TelegraphState {
  move: BossMoveDef;
  elapsed: number;
  duration: number;
  parryWindow: number;
  inParryWindow: boolean;
  resolved: boolean;
}

export interface EnemyUnitState {
  defId: string;
  spriteKey: string;
  name: string;
  isBoss: boolean;
  dungeonId: number;
  roomIndex: number; // 0..4 (4 = boss)
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  atk: number;
  def: number;
  spd: number;
  atb: number; // 0..100
  attackTimer: number;
  bossMoveCooldown: number;
  bossMoveIndex: number;
  phase: 1 | 2 | 3;
  staggerMeter: number; // 0..100
  staggerTimer: number; // seconds remaining staggered
  armorPlates: number; // remaining boss guard plates (0..3)
  maxArmorPlates: number;
  telegraph: TelegraphState | null;
  statuses: ActiveStatus[];
  xpReward: number;
  goldReward: number;
  echoReward: number;
  alive: boolean;
  phase2Triggered: boolean;
  phase3Triggered: boolean;
}

export type CombatEventKind =
  | 'damage'
  | 'crit'
  | 'heal'
  | 'shield'
  | 'interrupt'
  | 'parry'
  | 'block'
  | 'combo'
  | 'megaBoom'
  | 'plateBreak'
  | 'sync'
  | 'telegraph'
  | 'shieldBreak'
  | 'bossPhase'
  | 'enemyAttack'
  | 'miss'
  | 'victory'
  | 'defeat'
  | 'levelUp'
  | 'heartPiece'
  | 'potion'
  | 'beam';

export interface CombatVisualEvent {
  id: number;
  kind: CombatEventKind;
  target: 'enemy' | 'hero' | 'party';
  heroIndex?: number;
  actorName?: string;
  amount?: number;
  label?: string;
  color?: string;
  skillIcon?: string;
  time: number;
}

export interface ForgeState {
  weapon: number;
  armor: number;
  focus: number;
  potions: number;
  maxPotions: number;
}

export interface ModeMetaState {
  loopCount: number;
  echoes: number;
  totalEchoesEarned: number;
  bestDungeonCleared: number; // -1 none, 0..3
  bestAscension: number;
  upgrades: Record<EchoUpgradeId, number>;
  classMastery: Partial<Record<ClassId, number>>; // cumulative levels earned
  companionMastery: Partial<Record<CompanionId, number>>;
  unlockedRelics: RelicId[];
  heartPiecesPermanent: number; // solo persistent bonus pieces earned from milestones
}

export interface ModeSaveState {
  mode: GameMode;
  cadence: CombatCadence;
  soloStyle: SoloCombatStyle;
  comboStep: 0 | 1 | 2; // 0 = PRIME (Relic), 1 = CRACK (Companion), 2 = BOOM (Blade)
  comboTimer: number; // seconds left before chain fades
  gcdTimer: number; // snappy rhythm lockout in momentum mode
  hasDrafted: boolean;
  // Draft selection
  partyClasses: [ClassId, ClassId, ClassId, ClassId];
  companionId: CompanionId;
  activeRelic: RelicId;
  // Run progression
  dungeonId: number;
  roomIndex: number; // 0..4 (4 = boss)
  highestDungeonUnlocked: number;
  highestRoomInDungeon: number[]; // per dungeon 0..4
  ascensionLevel: number;
  level: number;
  xp: number;
  xpToNext: number;
  gold: number;
  skillPoints: number;
  potionsRemaining: number;
  courage: number; // 0..100 for Solo Hero
  heartContainers: number; // Solo Hero base hearts
  heartPieces: number; // 0..3 (4 = +1 heart container)
  bossDefeatedThisLoop: boolean[]; // per dungeon
  bossKillCountThisLoop: number;
  totalKillsThisLoop: number;
  autoBattle: boolean;
  focusUnitIndex: number;
  // Rested momentum (6-8h idle -> 15m active boost)
  chronoSurge: number; // 0..100
  chronoSurgeFightsLeft: number; // bonus active fights buffed
  // Build & Economy
  forge: ForgeState;
  heroes: HeroUnitState[];
  enemy: EnemyUnitState;
  // Meta (persists across Time Loops)
  meta: ModeMetaState;
  // Combat runtime flags
  combatClock: number;
  timeSincePlayerInput: number;
  focusSlowTimer: number;
  roomTransitionTimer: number;
  lastOutcome: 'none' | 'victory' | 'defeat' | 'bossDefeat';
  bossRetryAvailable: boolean;
  nextEventId: number;
  events: CombatVisualEvent[];
  // Timestamps
  lastSavedAt: number;
  totalIdleSeconds: number;
  // Playtest/sim metrics
  sessionStats: {
    interrupts: number;
    parries: number;
    combos: number;
    syncChains: number;
    skillsCast: number;
    bossAttempts: number;
    bossWins: number;
    chainsCompleted?: number;
  };
}

export interface RootSaveData {
  version: 1;
  activeMode: GameMode;
  muted: boolean;
  slots: {
    party: ModeSaveState;
    solo: ModeSaveState;
  };
  lastOpenedAt: number;
}

export type PlayerAction =
  | { type: 'castSkill'; unitIndex: number; skillIndex: number }
  | { type: 'syncChain' }
  | { type: 'usePotion' }
  | { type: 'basicStrike'; unitIndex: number }
  | { type: 'selectUnit'; unitIndex: number };

export interface ReturnSummary {
  mode: GameMode;
  elapsedSeconds: number;
  effectiveSeconds: number;
  xpEarned: number;
  levelsGained: number;
  spGained: number;
  goldEarned: number;
  killsEstimated: number;
  chronoSurgeBefore: number;
  chronoSurgeAfter: number;
  heartPiecesFound: number;
  dungeonName: string;
  roomNumber: number;
}

export interface EchoPreview {
  total: number;
  fromBosses: number;
  fromDepth: number;
  fromLevels: number;
  fromSurge: number;
  canRewind: boolean;
  minRequirementText: string;
}

export interface SimCadenceResult {
  mode: GameMode;
  cadence: CombatCadence;
  bossIndex: number;
  bossName: string;
  bot: 'idle' | 'masher' | 'tactical';
  winRate: number;
  avgKillTimeSec: number;
  avgEffectiveDps: number;
  apm: number;
  interruptsPerFight: number;
  parriesPerFight: number;
  combosPerFight: number;
  syncsPerFight: number;
  avgHpLeftPct: number;
  decisionsPerAction: number;
}

export interface SimLoopMilestone {
  loop: number;
  startLevel: number;
  endLevel: number;
  echoesEarned: number;
  echoesTotal: number;
  bossesBeaten: number[];
  walledAt: string;
  idleLevelsGained: number;
  idleGoldGained: number;
}

export interface SimReport {
  generatedAt: string;
  matrix: SimCadenceResult[];
  summary: {
    partyRecommended: CombatCadence;
    soloRecommended: CombatCadence;
    partyAtbTacticalGainPct: number;
    partyRtTacticalGainPct: number;
    soloAtbTacticalGainPct: number;
    soloRtTacticalGainPct: number;
    partyActiveVsIdleRatio: number;
    soloActiveVsIdleRatio: number;
  };
  campaigns: {
    party: SimLoopMilestone[];
    solo: SimLoopMilestone[];
  };
}
