import type { ModeSaveState } from '../engine/types';
import { getSpriteDataUrl } from '../render/sprites';

interface PartyStripProps {
  state: ModeSaveState;
  onSelectHero: (index: number) => void;
}

export function PartyStrip({ state, onSelectHero }: PartyStripProps) {
  return (
    <div className="party-strip" role="group" aria-label="Party Members">
      {state.heroes.map((h, i) => {
        const hpPct = Math.max(0, Math.min(100, (h.hp / Math.max(1, h.maxHp)) * 100));
        const mpPct = Math.max(0, Math.min(100, (h.mp / Math.max(1, h.maxMp)) * 100));
        const atbPct = Math.max(0, Math.min(100, Math.min(100, h.atb)));
        const isReady = state.cadence === 'atb' && h.alive && h.atb >= 100;
        const isSelected = state.focusUnitIndex === i;
        const portrait = getSpriteDataUrl(h.classId || 'paladin', 2);

        return (
          <button
            key={h.uid}
            id={`party-hero-${i}`}
            type="button"
            className={`hero-plate${isSelected ? ' selected' : ''}${isReady ? ' ready' : ''}${!h.alive ? ' dead' : ''}`}
            onClick={() => onSelectHero(i)}
          >
            <div className="hero-plate-top">
              <img src={portrait} alt={h.name} className="pixel-portrait" />
              <div className="hero-plate-meta">
                <span className="hero-plate-name">{h.name}</span>
                <span className="hero-ready-tag">
                  {!h.alive
                    ? 'KO'
                    : isReady
                      ? h.atb >= 200
                        ? 'RDY x2'
                        : 'READY!'
                      : `Lv ${state.level}`}
                </span>
              </div>
            </div>
            <div className="bar-track thin">
              <div
                className={`bar-fill ${hpPct < 32 ? 'hp-low' : 'hp'}`}
                style={{ width: `${hpPct}%` }}
              />
            </div>
            <div className="bar-track thin">
              <div className="bar-fill mp" style={{ width: `${mpPct}%` }} />
            </div>
            <div className="bar-track thin">
              <div
                className={`bar-fill ${isReady ? 'atb-full' : 'atb'}`}
                style={{ width: `${atbPct}%` }}
              />
            </div>
          </button>
        );
      })}
    </div>
  );
}
