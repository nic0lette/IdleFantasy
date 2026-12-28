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
  onToggleSoloStyle: () => void;
}

export function ActionDeck({
  state,
  onCastSkill,
  onSyncChain,
  onUsePotion,
  onToggleAuto,
  onCycleRelic,
  onToggleSoloStyle,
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
    const step = state.comboStep ?? 0;
    const style = state.soloStyle || 'momentum';

    const buttons = [
      {
        id: 'btn-solo-blade',
        unitIndex: 0,
        skillIndex: 0,
        skill: heroSkills[0],
        alert: false,
        nextStep: false,
        megaReady: step === 2,
        combo: step === 2 || hasSetupTag,
        label:
          step === 2
            ? '3 · BOOM!!'
            : state.enemy.staggerTimer > 0
              ? 'STAGGER HIT!'
              : hero.hp >= hero.maxHp * 0.92
                ? 'BEAM READY'
                : `${heroSkills[0].shortName}`,
      },
      {
        id: 'btn-solo-parry',
        unitIndex: 0,
        skillIndex: 1,
        skill: heroSkills[1],
        alert: Boolean(tele?.inParryWindow),
        nextStep: false,
        megaReady: false,
        combo: false,
        label: tele?.inParryWindow ? 'PARRY NOW!' : 'Skip → BOOM!',
      },
      {
        id: 'btn-solo-relic',
        unitIndex: 0,
        skillIndex: 2,
        skill: heroSkills[2],
        alert: Boolean(tele && heroSkills[2].interrupt && !tele.inParryWindow),
        nextStep: step === 0 && !tele?.inParryWindow,
        megaReady: false,
        combo: false,
        label: step === 0 ? '1 · PRIME' : relicDef.shortName,
        canSwapRelic: state.meta.unlockedRelics.length > 1,
      },
      {
        id: 'btn-solo-companion',
        unitIndex: 1,
        skillIndex: 0,
        skill: compSkill,
        alert: Boolean(tele && compSkill.interrupt && !tele.inParryWindow),
        nextStep: step === 1 && !tele?.inParryWindow,
        megaReady: false,
        combo: step === 1,
        label: step === 1 ? '2 · CRACK' : comp.name,
      },
    ];

    return (
      <div className="rpg-panel action-deck">
        <div className="deck-header">
          <div className="chain-pips" aria-label="Combo Chain">
            <span className={`chain-pip${step > 0 ? ' done' : step === 0 ? ' active' : ''}`}>
              1 PRIME
            </span>
            <span className="chain-arrow">›</span>
            <span className={`chain-pip${step > 1 ? ' done' : step === 1 ? ' active' : ''}`}>
              2 CRACK
            </span>
            <span className="chain-arrow">›</span>
            <span className={`chain-pip${step === 2 ? ' boom' : ''}`}>
              3 BOOM
            </span>
          </div>
          <div className="deck-controls">
            <button
              id="btn-solo-style-pill"
              type="button"
              className={`style-pill-btn ${style}`}
              title="Tap to compare Momentum (0% wait) vs Hybrid (bigger peaks)"
              onClick={onToggleSoloStyle}
            >
              {style === 'momentum' ? '⚡ MOM' : '💥 HYB'}
            </button>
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
            const totalCd =
              b.unitIndex === 0 && b.skillIndex === 0
                ? style === 'momentum'
                  ? 1.8
                  : 2.9
                : b.unitIndex === 0 && b.skillIndex === 1
                  ? style === 'momentum'
                    ? 2.8
                    : 3.0
                  : b.unitIndex === 0 && b.skillIndex === 2
                    ? style === 'momentum'
                      ? 2.5
                      : 4.0
                    : style === 'momentum'
                      ? 2.7
                      : 4.2;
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
                className={`skill-btn${b.alert ? ' parry-alert' : b.megaReady ? ' mega-ready' : b.nextStep ? ' next-step' : b.combo ? ' combo-ready' : ''}`}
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
                <span
                  className="skill-sub"
                  style={{
                    color: b.megaReady ? '#fff7c2' : b.nextStep ? '#ffe082' : undefined,
                  }}
                >
                  {b.alert ? 'TAP TO PARRY!' : b.label}
                </span>
                <span className="skill-role-badge">
                  {b.megaReady
                    ? style === 'hybrid'
                      ? 'x1.8 MEGA BOOM!'
                      : 'x1.4 MEGA BOOM!'
                    : b.skill.roles.slice(0, 2).join(' · ').toUpperCase()}
                </span>
                {showCd && (
                  <>
                    <span className="skill-cd-overlay">{cd.toFixed(1)}s</span>
                    <span
                      className="skill-cd-fill"
                      style={{
                        width: `${Math.max(0, Math.min(100, (1 - cd / Math.max(1, totalCd)) * 100))}%`,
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
