import type { EchoUpgradeDef, EchoUpgradeId, ForgeSlot } from '../types';

export const ECHO_UPGRADES: EchoUpgradeDef[] = [
  {
    id: 'might',
    name: 'Echo of Might',
    desc: 'Permanently empowers all party/hero attacks.',
    maxRank: 20,
    baseCost: 12,
    costMult: 1.48,
    effectPerRankText: '+22% ATK',
  },
  {
    id: 'bulwark',
    name: 'Echo of Resolve',
    desc: 'Increases max HP and DEF across every loop.',
    maxRank: 20,
    baseCost: 12,
    costMult: 1.45,
    effectPerRankText: '+22% HP & DEF',
  },
  {
    id: 'haste',
    name: 'Temporal Haste',
    desc: 'Accelerates ATB charging and skill cooldowns.',
    maxRank: 12,
    baseCost: 18,
    costMult: 1.55,
    effectPerRankText: '+9% Speed',
  },
  {
    id: 'memory',
    name: 'Muscle Memory',
    desc: 'Start each new loop at a higher level with bonus SP.',
    maxRank: 12,
    baseCost: 22,
    costMult: 1.55,
    effectPerRankText: '+2 Start Lv & +2 SP',
  },
  {
    id: 'reservoir',
    name: 'Chrono Reservoir',
    desc: 'Amplifies offline idle rewards and Chrono Surge potency.',
    maxRank: 12,
    baseCost: 16,
    costMult: 1.5,
    effectPerRankText: '+22% Idle / +10% Surge',
  },
  {
    id: 'forge',
    name: 'Forge Attunement',
    desc: 'Reduces Camp Forge gold prices permanently.',
    maxRank: 8,
    baseCost: 15,
    costMult: 1.55,
    effectPerRankText: '-10% Forge Costs',
  },
  {
    id: 'waystone',
    name: 'Waystone Memory',
    desc: 'Unlocks higher dungeon entry shortcuts after rewinding.',
    maxRank: 3,
    baseCost: 35,
    costMult: 2.2,
    effectPerRankText: 'Skip +1 Conquered Dungeon',
  },
];

export const ECHO_UPGRADE_MAP: Record<EchoUpgradeId, EchoUpgradeDef> = ECHO_UPGRADES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<EchoUpgradeId, EchoUpgradeDef>,
);

export function getEchoUpgradeCost(id: EchoUpgradeId, currentRank: number): number {
  const def = ECHO_UPGRADE_MAP[id];
  return Math.round(def.baseCost * Math.pow(def.costMult, currentRank));
}

export const FORGE_INFO: Record<
  ForgeSlot,
  { name: string; statLabel: string; baseCost: number; costMult: number; icon: string }
> = {
  weapon: {
    name: 'Tempered Blade',
    statLabel: '+16% ATK',
    baseCost: 75,
    costMult: 1.52,
    icon: '⚔',
  },
  armor: {
    name: 'Runed Mail',
    statLabel: '+16% HP & DEF',
    baseCost: 75,
    costMult: 1.52,
    icon: '🛡',
  },
  focus: {
    name: 'Arcane Relic',
    statLabel: '+18% Skill DMG & MP',
    baseCost: 90,
    costMult: 1.55,
    icon: '🔮',
  },
};

export function getForgeCost(
  slot: ForgeSlot,
  currentTier: number,
  discountRank: number,
): number {
  const info = FORGE_INFO[slot];
  const discount = Math.max(0.28, 1 - discountRank * 0.1);
  return Math.round(info.baseCost * Math.pow(info.costMult, currentTier) * discount);
}

export const POTION_BASE_COST = 45;

export function getPotionCost(level: number, discountRank: number): number {
  const discount = Math.max(0.3, 1 - discountRank * 0.1);
  return Math.round((POTION_BASE_COST + level * 14) * discount);
}

export function getXpToNext(level: number): number {
  return Math.round(95 * Math.pow(1.48, level - 1));
}

export function createEmptyUpgrades(): Record<EchoUpgradeId, number> {
  return {
    might: 0,
    haste: 0,
    memory: 0,
    reservoir: 0,
    forge: 0,
    bulwark: 0,
    waystone: 0,
  };
}
