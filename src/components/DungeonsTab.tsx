import { DUNGEONS } from '../engine/data/dungeons';
import type { ModeSaveState } from '../engine/types';
import { getSpriteDataUrl } from '../render/sprites';

interface DungeonsTabProps {
  state: ModeSaveState;
  onSelectRoom: (dungeonId: number, roomIndex: number) => void;
}

export function DungeonsTab({ state, onSelectRoom }: DungeonsTabProps) {
  return (
    <div className="scroll-tab">
      <div className="section-head">
        <h2 className="section-title">DUNGEONS & BOSSES</h2>
        <span className="tag gold">
          {state.ascensionLevel > 0 ? `ASC +${state.ascensionLevel}` : `LOOP ${state.meta.loopCount}`}
        </span>
      </div>
      <p className="muted-copy">
        Rooms 1–4 are safe auto-farm floors. Challenge the Room 5 Boss once ready—defeat never loses progress.
      </p>

      {DUNGEONS.map((d) => {
        const unlocked = d.id <= state.highestDungeonUnlocked;
        const cleared = state.bossDefeatedThisLoop[d.id];
        const isCurrent = state.dungeonId === d.id;
        const bossImg = getSpriteDataUrl(d.boss.spriteKey, 2);

        return (
          <div
            key={d.id}
            className={`rpg-panel dungeon-card${unlocked ? '' : ' locked'}`}
          >
            <div className="dungeon-top">
              <img
                src={bossImg}
                alt={d.boss.name}
                className="pixel-portrait lg"
                style={{
                  borderColor: cleared ? '#48b873' : isCurrent ? '#f2cf78' : '#354c70',
                }}
              />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="row-between">
                  <span className="pixel-text" style={{ fontSize: 11, color: '#fff3d1' }}>
                    D{d.id + 1}: {d.name}
                  </span>
                  <span className={`tag ${cleared ? 'teal' : unlocked ? 'gold' : ''}`}>
                    {cleared ? 'CLEARED' : unlocked ? `REC L${d.recommendedLoop}` : 'LOCKED'}
                  </span>
                </div>
                <div className="muted-copy" style={{ fontWeight: 700, color: '#f0b86c' }}>
                  Boss: {d.boss.name}
                </div>
                <p className="muted-copy">{d.intel}</p>
              </div>
            </div>

            <div className="tag-row">
              {d.boss.weakTo.map((w) => (
                <span key={w} className="tag danger">
                  Weak: {w}
                </span>
              ))}
              <span className="tag gold">+{d.boss.echoReward} Echo</span>
            </div>

            {unlocked && (
              <div className="row-between" style={{ gap: 6 }}>
                <button
                  id={`btn-farm-d${d.id}-r1`}
                  type="button"
                  className="btn btn-sm"
                  style={{ flex: 1 }}
                  onClick={() => onSelectRoom(d.id, 0)}
                >
                  Room 1
                </button>
                <button
                  id={`btn-farm-d${d.id}-r4`}
                  type="button"
                  className="btn btn-sm"
                  style={{ flex: 1 }}
                  onClick={() => onSelectRoom(d.id, 3)}
                >
                  Farm R4
                </button>
                <button
                  id={`btn-boss-d${d.id}`}
                  type="button"
                  className="btn btn-sm btn-danger"
                  style={{ flex: 1 }}
                  onClick={() => onSelectRoom(d.id, 4)}
                >
                  👑 Boss
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
