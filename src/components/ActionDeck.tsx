import { canCastSkill, getReadyUnitIndices } from '../engine/combat';
import { RELIC_MAP } from '../engine/data/solo';
import { getUnitSkillDefs } from '../engine/state';
import type { ModeSaveState } from '../engine/types';

interface ActionDeckProps {
  state: ModeSaveState;
  onCastSkill: (unitIndex: number, skillIndex: number) => void;
  onSyncChain: () => void;
  onUsePotion: () => void;
  onToggleAuto: () => void;
  onCycleRelic: () => void;
}

export function ActionDeck({
  state,
  onCastSkill,
  onSyncChain,
  onUsePotion,
  onToggleAuto,
  onCycleRelic,
}: ActionDeckProps) {
  const tele = state.enemy.telegraph;
  const hasSetupTag = state.enemy.statuses.some((s) =>
    ['EXPOSE', 'MARK', 'POISON', 'BURN', 'HEX'].includes(s.tag),
  );

  if (state.mode === 'solo') {
    const hero = state.heroes[0];
    const comp = state.heroes[1];
    const heroSkills = getUnitSkillDefs(state, hero);
    const compSkill = getUnitSkillDefs(state, comp)[0];
    const relicDef = RELIC_MAP[state.activeRelic];

    const buttons = [
      {
        id: 'btn-solo-blade',
        unitIndex: 0,
        skillIndex: 0,
        skill: heroSkills[0],
        alert: false,
        combo: hasSetupTag,
        label: hero.hp >= hero.maxHp * 0.92 ? 'BEAM READY' : `${heroSkills[0].shortName}`,
      },
      {
        id: 'btn-solo-parry',
        unitIndex: 0,
        skillIndex: 1,
        skill: heroSkills[1],
        alert: Boolean(tele?.inParryWindow),
        combo: false,
        label: tele?.inParryWindow ? 'PARRY NOW!' : 'Guard / Parry',
      },
      {
        id: 'btn-solo-relic',
        unitIndex: 0,
        skillIndex: 2,
        skill: heroSkills[2],
        alert: Boolean(tele && heroSkills[2].interrupt && !tele.inParryWindow),
        combo: false,
        label: relicDef.shortName,
        canSwapRelic: state.meta.unlockedRelics.length > 1,
      },
      {
        id: 'btn-solo-companion',
        unitIndex: 1,
        skillIndex: 0,
        skill: compSkill,
        alert: Boolean(tele && compSkill.interrupt && !tele.inParryWindow),
        combo: hasSetupTag && Boolean(compSkill.detonatesTags?.length),
        label: comp.name,
      },
    ];

    return (
      <div className="rpg-panel action-deck">
        <div className="deck-header">
          <span className="deck-label">
            SOLO · {state.cadence.toUpperCase()}
          </span>
          <div className="deck-controls">
            <button
              id="btn-potion"
              type="button"
              className="btn btn-sm btn-teal"
              disabled={state.potionsRemaining <= 0}
              onClick={onUsePotion}
            >
              🧪 {state.potionsRemaining}
            </button>
            <button
              id="btn-auto-toggle"
              type="button"
              className={`btn btn-sm${state.autoBattle ? ' btn-gold' : ''}`}
              onClick={onToggleAuto}
            >
              {state.autoBattle ? 'AUTO ON' : 'AUTO'}
            </button>
          </div>
        </div>
        <div className="skills-grid-2x2">
          {buttons.map((b) => {
            const unit = state.heroes[b.unitIndex];
            const ready = canCastSkill(state, b.unitIndex, b.skillIndex);
            const cd = unit.cooldowns[b.skillIndex] || 0;
            const showAtbWait =
              state.cadence === 'atb' && b.skill.atbCost > 0 && unit.atb < b.skill.atbCost;
            const showCd =
              (state.cadence === 'realtime' && cd > 0.05) ||
              (state.cadence === 'atb' && b.skill.atbCost === 0 && cd > 0.05);

            return (
              <button
                key={b.id}
                id={b.id}
                type="button"
                className={`skill-btn${b.alert ? ' parry-alert' : ''}${b.combo ? ' combo-ready' : ''}`}
                disabled={!ready}
                onClick={() => onCastSkill(b.unitIndex, b.skillIndex)}
              >
                {b.canSwapRelic && (
                  <span
                    className="relic-swap-mini"
                    onClick={(e) => {
                      e.stopPropagation();
                      onCycleRelic();
                    }}
                  >
                    ↻
                  </span>
                )}
                <span className="skill-icon">{b.skill.icon}</span>
                <span className="skill-name">{b.skill.name}</span>
                <span className="skill-sub">
                  {b.alert
                    ? 'TAP TO PARRY!'
                    : b.combo
                      ? 'DETONATE x1.9'
                      : b.label}
                </span>
                <span className="skill-role-badge">
                  {b.skill.roles.slice(0, 2).join(' · ').toUpperCase()}
                </span>
                {showCd && (
                  <>
                    <span className="skill-cd-overlay">{cd.toFixed(1)}s</span>
                    <span
                      className="skill-cd-fill"
                      style={{
                        width: `${Math.max(0, Math.min(100, (1 - cd / Math.max(1, b.skill.cooldown)) * 100))}%`,
                      }}
                    />
                  </>
                )}
                {showAtbWait && (
                  <>
                    <span className="skill-cd-overlay">
                      {Math.round(unit.atb)}%
                    </span>
                    <span
                      className="skill-cd-fill"
                      style={{ width: `${Math.min(100, unit.atb)}%` }}
                    />
                  </>
                )}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // PARTY MODE
  const readyUnits = getReadyUnitIndices(state);
  const focusIdx = Math.min(state.heroes.length - 1, Math.max(0, state.focusUnitIndex));
  const focusUnit = state.heroes[focusIdx];
  const skills = getUnitSkillDefs(state, focusUnit);

  return (
    <div className="rpg-panel action-deck">
      <div className="deck-header">
        <span className="deck-label">
          {focusUnit.name.toUpperCase()} · {state.cadence.toUpperCase()}
          {state.cadence === 'atb' && readyUnits.length > 0 ? ` (${readyUnits.length} RDY)` : ''}
        </span>
        <div className="deck-controls">
          {state.cadence === 'atb' && readyUnits.length >= 2 && (
            <button
              id="btn-sync-chain"
              type="button"
              className="btn btn-sm btn-gold"
              onClick={onSyncChain}
            >
              ⚡ SYNC x{readyUnits.length}
            </button>
          )}
          <button
            id="btn-potion"
            type="button"
            className="btn btn-sm btn-teal"
            disabled={state.potionsRemaining <= 0}
            onClick={onUsePotion}
          >
            🧪 {state.potionsRemaining}
          </button>
          <button
            id="btn-auto-toggle"
            type="button"
            className={`btn btn-sm${state.autoBattle ? ' btn-gold' : ''}`}
            onClick={onToggleAuto}
          >
            {state.autoBattle ? 'AUTO' : 'MANUAL'}
          </button>
        </div>
      </div>

      <div className="skills-grid-3">
        {skills.map((sk, sIdx) => {
          const ready = canCastSkill(state, focusIdx, sIdx);
          const cd = focusUnit.cooldowns[sIdx] || 0;
          const isIntrAlert = Boolean(tele && sk.interrupt);
          const isCombo = Boolean(hasSetupTag && sk.detonatesTags?.length);
          const waitingAtb = state.cadence === 'atb' && focusUnit.atb < sk.atbCost;
          const waitingCd = state.cadence === 'realtime' && cd > 0.05;

          return (
            <button
              key={sk.id}
              id={`btn-party-skill-${sIdx}`}
              type="button"
              className={`skill-btn${isIntrAlert ? ' interrupt-alert' : ''}${isCombo ? ' combo-ready' : ''}`}
              disabled={!ready}
              onClick={() => onCastSkill(focusIdx, sIdx)}
            >
              <span className="skill-icon">{sk.icon}</span>
              <span className="skill-name">{sk.shortName}</span>
              <span className="skill-sub">
                {isIntrAlert
                  ? 'BREAK!'
                  : isCombo
                    ? 'COMBO!'
                    : sk.mpCost > 0
                      ? `${sk.mpCost} MP`
                      : 'FREE'}
              </span>
              <span className="skill-role-badge">
                {sk.roles[0]?.toUpperCase()}
              </span>
              {waitingCd && (
                <>
                  <span className="skill-cd-overlay">{cd.toFixed(1)}s</span>
                  <span
                    className="skill-cd-fill"
                    style={{
                      width: `${Math.max(0, Math.min(100, (1 - cd / Math.max(1, sk.cooldown)) * 100))}%`,
                    }}
                  />
                </>
              )}
              {waitingAtb && !waitingCd && (
                <>
                  <span className="skill-cd-overlay">
                    {Math.round(focusUnit.atb)}%
                  </span>
                  <span
                    className="skill-cd-fill"
                    style={{ width: `${Math.min(100, focusUnit.atb)}%` }}
                  />
                </>
              )}
            </button>
          );
        })}
      </div>

      <div className="farm-hint" style={{ fontSize: 10, textAlign: 'center' }}>
        {state.cadence === 'atb'
          ? readyUnits.length >= 2
            ? '2+ ready! Tap SYNC CHAIN for a +35% burst!'
            : 'Tap any READY hero plate above to cast skills.'
          : 'Tap hero plates above to rotate skills · Break red telegraphs!'}
      </div>
    </div>
  );
}
