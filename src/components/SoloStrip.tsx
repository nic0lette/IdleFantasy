import { COMPANION_MAP } from '../engine/data/solo';
import type { ModeSaveState } from '../engine/types';
import { getSpriteDataUrl } from '../render/sprites';

interface SoloStripProps {
  state: ModeSaveState;
}

export function SoloStrip({ state }: SoloStripProps) {
  const hero = state.heroes[0];
  const compDef = COMPANION_MAP[state.companionId];
  const bonusContainers = Math.floor(state.meta.heartPiecesPermanent / 4);
  const totalHearts = Math.min(10, state.heartContainers + bonusContainers);
  const hpRatio = hero ? hero.hp / Math.max(1, hero.maxHp) : 1;
  const filledValue = hpRatio * totalHearts;
  const compImg = getSpriteDataUrl(state.companionId, 2);

  return (
    <div className="rpg-panel solo-strip">
      <div className="hearts-block">
        <div className="hearts-row" aria-label="Heart Containers">
          {Array.from({ length: totalHearts }).map((_, idx) => {
            const fill = filledValue - idx;
            const cls = fill >= 0.75 ? 'full' : fill >= 0.25 ? 'half' : 'empty';
            return (
              <span key={idx} className={`pixel-heart ${cls}`}>
                ♥
              </span>
            );
          })}
        </div>
        <div className="solo-hp-label">
          <span>
            HP {Math.round(hero?.hp || 0)}/{hero?.maxHp || 500}
            {hero && hero.shield > 0 ? ` (+${hero.shield})` : ''}
          </span>
          <span>COURAGE {Math.round(state.courage)}%</span>
        </div>
        <div className="bar-track thin">
          <div className="bar-fill courage" style={{ width: `${state.courage}%` }} />
        </div>
      </div>
      <div className="companion-badge">
        <img src={compImg} alt={compDef.name} className="pixel-portrait" />
        <div className="hero-plate-meta">
          <span className="hero-plate-name">{compDef.name}</span>
          <span className="hero-hp-num">{state.heartPieces}/4 ♥ pc</span>
        </div>
      </div>
    </div>
  );
}
