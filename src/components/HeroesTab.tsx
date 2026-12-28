import { useState } from 'react';
import { getPotionCost } from '../engine/data/meta';
import { RELIC_LIST } from '../engine/data/solo';
import { getNextForgeInfo, getSkillSkillProgress, getUnitSkillDefs } from '../engine/state';
import type { ForgeSlot, ModeSaveState, RelicId } from '../engine/types';
import { getSpriteDataUrl } from '../render/sprites';

interface HeroesTabProps {
  state: ModeSaveState;
  onUpgradeSkill: (unitIndex: number, skillIndex: number) => void;
  onChoosePerk: (unitIndex: number, skillIndex: number, tier: 'lv3' | 'lv6', choice: 0 | 1) => void;
  onBuyForge: (slot: ForgeSlot) => void;
  onBuyPotion: () => void;
  onSwitchRelic: (relicId: RelicId) => void;
}

export function HeroesTab({
  state,
  onUpgradeSkill,
  onChoosePerk,
  onBuyForge,
  onBuyPotion,
  onSwitchRelic,
}: HeroesTabProps) {
  const [selectedUnitIdx, setSelectedUnitIdx] = useState(0);
  const safeIdx = Math.min(state.heroes.length - 1, Math.max(0, selectedUnitIdx));
  const unit = state.heroes[safeIdx];
  const skills = getUnitSkillDefs(state, unit);
  const potionCost = getPotionCost(state.level, state.meta.upgrades.forge);

  return (
    <div className="scroll-tab">
      <div className="section-head">
        <h2 className="section-title">
          {state.mode === 'party' ? 'PARTY & SKILLS' : 'HERO & RELICS'}
        </h2>
        <span className="stat-chip gold">SP: {state.skillPoints}</span>
      </div>

      {/* Hero / Companion Selector */}
      <div className="hero-tabs">
        {state.heroes.map((h, i) => {
          const spriteKey = h.isSoloHero
            ? 'solo_hero'
            : h.isCompanion && h.companionId
              ? h.companionId
              : h.classId || 'paladin';
          return (
            <button
              key={h.uid}
              id={`heroes-tab-unit-${i}`}
              type="button"
              className={`hero-tab-btn${safeIdx === i ? ' active' : ''}`}
              onClick={() => setSelectedUnitIdx(i)}
            >
              <img
                src={getSpriteDataUrl(spriteKey, 2)}
                alt={h.name}
                className="pixel-portrait"
                style={{ width: 22, height: 22 }}
              />
              {h.name}
            </button>
          );
        })}
      </div>

      {/* Skills + Perks */}
      <div className="rpg-panel card">
        <div className="row-between">
          <div>
            <div className="pixel-text" style={{ fontSize: 11, color: '#fff3d1' }}>
              {unit.name} · Lv {state.level}
            </div>
            <div className="muted-copy">
              ATK {unit.atk} · DEF {unit.def} · HP {unit.maxHp}
            </div>
          </div>
          <span className="tag gold">SPD {unit.spd.toFixed(2)}</span>
        </div>

        {/* Live XP bar so background level-ups granting +1 SP are immediately visible */}
        <div>
          <div className="row-between" style={{ marginBottom: 3 }}>
            <span className="muted-copy" style={{ fontSize: 10 }}>
              XP {Math.floor(state.xp).toLocaleString()} / {state.xpToNext.toLocaleString()}
            </span>
            <span className="muted-copy" style={{ fontSize: 10, color: '#f2cf78' }}>
              Next Lv: +{(state.level + 1) % 3 === 0 ? 2 : 1} SP
            </span>
          </div>
          <div className="bar-track thin">
            <div
              className="bar-fill atb"
              style={{ width: `${Math.min(100, (state.xp / Math.max(1, state.xpToNext)) * 100)}%` }}
            />
          </div>
        </div>

        <div className="divider" />

        {skills.map((sk, sIdx) => {
          const prog = getSkillSkillProgress(unit, sIdx);
          const canLv = state.skillPoints > 0 && prog.level < 10;
          const curPct = Math.round((prog.level - 1) * 16);
          const nextPct = Math.round(prog.level * 16);
          const nextMilestone =
            prog.level === 2
              ? 'Next: Lv 3 Feat!'
              : prog.level === 5
                ? 'Next: Lv 6 Feat!'
                : null;
          const pendingLv3 = prog.level >= 3 && prog.perkLv3 === undefined;
          const pendingLv6 = prog.level >= 6 && prog.perkLv6 === undefined;

          return (
            <div key={sk.id} className="rpg-panel-inset card" style={{ padding: 8 }}>
              <div className="row-between">
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="pixel-text" style={{ fontSize: 10 }}>
                    {sk.icon} {sk.name}{' '}
                    <span style={{ color: '#f2cf78' }}>Lv {prog.level}/10</span>
                  </div>
                  <p className="muted-copy">{sk.desc}</p>
                  <div className="muted-copy" style={{ fontSize: 10, marginTop: 2, color: '#8ee3d1' }}>
                    {prog.level >= 10
                      ? `Power bonus: +${curPct}% (MAX)`
                      : `Power: +${curPct}% → +${nextPct}%`}
                    {nextMilestone ? ` · ${nextMilestone}` : ''}
                    {state.mode === 'solo' && unit.isSoloHero && sIdx === 2
                      ? ' (shared Relic rank)'
                      : ''}
                  </div>
                </div>
                <button
                  id={`btn-upgrade-skill-${safeIdx}-${sIdx}`}
                  type="button"
                  className={`btn btn-sm${canLv ? ' btn-gold' : ''}`}
                  style={{
                    flexDirection: 'column',
                    gap: 1,
                    minWidth: 74,
                    minHeight: 40,
                    padding: '4px 8px',
                  }}
                  disabled={!canLv}
                  onClick={() => onUpgradeSkill(safeIdx, sIdx)}
                >
                  {prog.level >= 10 ? (
                    <span>MAX</span>
                  ) : (
                    <>
                      <span>LV {prog.level + 1}</span>
                      <span style={{ fontSize: 8, opacity: 0.9 }}>Cost: 1 SP</span>
                    </>
                  )}
                </button>
              </div>

              {/* Lv 3 Subclass Perk */}
              {prog.level >= 3 && (
                <>
                  <div className="pixel-text" style={{ fontSize: 8, color: pendingLv3 ? '#ffd766' : '#80d8ff' }}>
                    LV 3 FEAT ({pendingLv3 ? 'PICK 1!' : 'ACTIVE'}):
                  </div>
                  <div className="perk-row">
                    {sk.perkLv3.map((perk, pIdx) => (
                      <button
                        key={perk.id}
                        id={`btn-perk-${safeIdx}-${sIdx}-lv3-${pIdx}`}
                        type="button"
                        className={`perk-btn${prog.perkLv3 === pIdx ? ' active' : ''}`}
                        onClick={() => onChoosePerk(safeIdx, sIdx, 'lv3', pIdx as 0 | 1)}
                      >
                        <strong>{perk.name}</strong>
                        <span>{perk.desc}</span>
                      </button>
                    ))}
                  </div>
                </>
              )}

              {/* Lv 6 Subclass Perk */}
              {prog.level >= 6 && (
                <>
                  <div className="pixel-text" style={{ fontSize: 8, color: pendingLv6 ? '#ffd766' : '#fae08c' }}>
                    LV 6 FEAT ({pendingLv6 ? 'PICK 1!' : 'ACTIVE'}):
                  </div>
                  <div className="perk-row">
                    {sk.perkLv6.map((perk, pIdx) => (
                      <button
                        key={perk.id}
                        id={`btn-perk-${safeIdx}-${sIdx}-lv6-${pIdx}`}
                        type="button"
                        className={`perk-btn${prog.perkLv6 === pIdx ? ' active' : ''}`}
                        onClick={() => onChoosePerk(safeIdx, sIdx, 'lv6', pIdx as 0 | 1)}
                      >
                        <strong>{perk.name}</strong>
                        <span>{perk.desc}</span>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>

      {/* Solo Relic Loadout */}
      {state.mode === 'solo' && (
        <div className="rpg-panel card">
          <h3 className="section-title">DUNGEON RELICS (KEPT ACROSS LOOPS)</h3>
          <div className="forge-grid">
            {RELIC_LIST.map((r) => {
              const unlocked = state.meta.unlockedRelics.includes(r.id);
              const active = state.activeRelic === r.id;
              return (
                <button
                  key={r.id}
                  id={`btn-relic-${r.id}`}
                  type="button"
                  className={`perk-btn${active ? ' active' : ''}`}
                  disabled={!unlocked}
                  onClick={() => onSwitchRelic(r.id)}
                >
                  <strong>
                    {r.skill.icon} {r.name}
                  </strong>
                  <span>
                    {unlocked
                      ? active
                        ? 'EQUIPPED'
                        : r.desc
                      : `Clear Boss ${r.unlockDungeon} to unlock`}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Camp Forge (Gold Sink per Loop) */}
      <div className="rpg-panel card">
        <div className="section-head">
          <h3 className="section-title">CAMP FORGE</h3>
          <span className="stat-chip gold">🪙 {state.gold.toLocaleString()}</span>
        </div>
        <div className="forge-grid">
          {(['weapon', 'armor', 'focus'] as ForgeSlot[]).map((slot) => {
            const info = getNextForgeInfo(state, slot);
            const canBuy = state.gold >= info.cost;
            return (
              <button
                key={slot}
                id={`btn-forge-${slot}`}
                type="button"
                className="btn"
                style={{ flexDirection: 'column', gap: 2, minHeight: 58 }}
                disabled={!canBuy}
                onClick={() => onBuyForge(slot)}
              >
                <span>
                  {info.icon} {info.name} +{info.tier}
                </span>
                <span style={{ fontSize: 8, color: '#a6e3c2' }}>{info.statLabel}</span>
                <span style={{ fontSize: 9, color: '#f5cc66' }}>
                  🪙 {info.cost.toLocaleString()}
                </span>
              </button>
            );
          })}
          <button
            id="btn-buy-potion"
            type="button"
            className="btn"
            style={{ flexDirection: 'column', gap: 2, minHeight: 58 }}
            disabled={
              state.gold < potionCost || state.potionsRemaining >= state.forge.maxPotions
            }
            onClick={onBuyPotion}
          >
            <span>
              🧪 Potions {state.potionsRemaining}/{state.forge.maxPotions}
            </span>
            <span style={{ fontSize: 8, color: '#8ee3d1' }}>Heals 48% HP</span>
            <span style={{ fontSize: 9, color: '#f5cc66' }}>
              {state.potionsRemaining >= state.forge.maxPotions
                ? 'FULL'
                : `🪙 ${potionCost}`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
