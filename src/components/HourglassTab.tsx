import { ECHO_UPGRADES, getEchoUpgradeCost } from '../engine/data/meta';
import { calculateEchoPreview } from '../engine/prestige';
import type { EchoUpgradeId, GameMode, ModeSaveState } from '../engine/types';

interface HourglassTabProps {
  state: ModeSaveState;
  activeMode: GameMode;
  onSwitchMode: (mode: GameMode) => void;
  onRewind: (openRedraft: boolean) => void;
  onBuyEchoUpgrade: (id: EchoUpgradeId) => void;
}

export function HourglassTab({
  state,
  activeMode,
  onSwitchMode,
  onRewind,
  onBuyEchoUpgrade,
}: HourglassTabProps) {
  const preview = calculateEchoPreview(state);
  const masteryEntries =
    state.mode === 'party'
      ? Object.entries(state.meta.classMastery)
      : Object.entries(state.meta.companionMastery);

  return (
    <div className="scroll-tab">
      {/* Mode Switcher */}
      <div className="rpg-panel card">
        <div className="section-head">
          <h2 className="section-title">PROTOTYPE MODE</h2>
          <span className="tag teal">SEPARATE SAVES</span>
        </div>
        <div className="mode-switch">
          <button
            id="btn-mode-party"
            type="button"
            className={`btn btn-sm${activeMode === 'party' ? ' btn-gold' : ''}`}
            onClick={() => onSwitchMode('party')}
          >
            ⚔ Fourfold Party
          </button>
          <button
            id="btn-mode-solo"
            type="button"
            className={`btn btn-sm${activeMode === 'solo' ? ' btn-gold' : ''}`}
            onClick={() => onSwitchMode('solo')}
          >
            🛡 Solo Vow
          </button>
        </div>
        <p className="muted-copy">
          {activeMode === 'party'
            ? 'FF1 & D&D-inspired 4-hero party. Best played in ATB with Sync Chains & subclass feats.'
            : 'Zelda-inspired 1 hero + Spirit Companion. Best played in Real-Time with Perfect Parries & Relics.'}
        </p>
      </div>

      {/* Time Loop Rewind Card */}
      <div className="rpg-panel card">
        <div className="section-head">
          <h2 className="section-title">⏳ SHATTER HOURGLASS</h2>
          <span className="tag gold">LOOP {state.meta.loopCount}</span>
        </div>
        <p className="muted-copy">
          Rewind time to reset levels, gold, and dungeon rooms while keeping{' '}
          <strong>Time Echoes</strong>, upgrades, <strong>Mastery</strong>, and unlocked Relics.
        </p>
        <div className="rpg-panel-inset card" style={{ padding: 8, gap: 4 }}>
          <div className="row-between">
            <span className="muted-copy">Bosses Cleared</span>
            <span className="pixel-text" style={{ fontSize: 10 }}>+{preview.fromBosses}</span>
          </div>
          <div className="row-between">
            <span className="muted-copy">Dungeon Depth</span>
            <span className="pixel-text" style={{ fontSize: 10 }}>+{preview.fromDepth}</span>
          </div>
          <div className="row-between">
            <span className="muted-copy">Hero Levels</span>
            <span className="pixel-text" style={{ fontSize: 10 }}>+{preview.fromLevels}</span>
          </div>
          {preview.fromSurge > 0 && (
            <div className="row-between">
              <span className="muted-copy">Chrono Surge Bonus</span>
              <span className="pixel-text" style={{ fontSize: 10, color: '#f5cc66' }}>
                +{preview.fromSurge}
              </span>
            </div>
          )}
          <div className="divider" />
          <div className="row-between">
            <span className="pixel-text" style={{ fontSize: 10, color: '#80e0ff' }}>
              TOTAL ECHOES
            </span>
            <span className="pixel-text" style={{ fontSize: 13, color: '#80e0ff' }}>
              +{preview.total} ⏳
            </span>
          </div>
        </div>

        {!preview.canRewind && (
          <p className="muted-copy" style={{ color: '#f0b86c' }}>
            {preview.minRequirementText}
          </p>
        )}

        <div className="row-between" style={{ gap: 6 }}>
          <button
            id="btn-rewind-keep"
            type="button"
            className="btn btn-gold"
            style={{ flex: 1 }}
            disabled={!preview.canRewind}
            onClick={() => onRewind(false)}
          >
            ⏳ REWIND (+{preview.total})
          </button>
          <button
            id="btn-rewind-redraft"
            type="button"
            className="btn btn-teal"
            style={{ flex: 1 }}
            disabled={!preview.canRewind}
            onClick={() => onRewind(true)}
          >
            ↻ & REDRAFT
          </button>
        </div>
      </div>

      {/* Permanent Time Echo Upgrades */}
      <div className="rpg-panel card">
        <div className="section-head">
          <h3 className="section-title">TIME ECHO UPGRADES</h3>
          <span className="stat-chip echo">⏳ {state.meta.echoes}</span>
        </div>

        {ECHO_UPGRADES.map((u) => {
          const rank = state.meta.upgrades[u.id] || 0;
          const cost = getEchoUpgradeCost(u.id, rank);
          const maxed = rank >= u.maxRank;
          const canBuy = !maxed && state.meta.echoes >= cost;

          return (
            <div key={u.id} className="rpg-panel-inset card" style={{ padding: 8 }}>
              <div className="row-between">
                <div style={{ minWidth: 0 }}>
                  <div className="pixel-text" style={{ fontSize: 10 }}>
                    {u.name}{' '}
                    <span style={{ color: '#80e0ff' }}>
                      {rank}/{u.maxRank}
                    </span>
                  </div>
                  <p className="muted-copy">
                    {u.desc} ({u.effectPerRankText})
                  </p>
                </div>
                <button
                  id={`btn-echo-${u.id}`}
                  type="button"
                  className={`btn btn-sm${canBuy ? ' btn-gold' : ''}`}
                  disabled={!canBuy}
                  onClick={() => onBuyEchoUpgrade(u.id)}
                >
                  {maxed ? 'MAX' : `${cost} ⏳`}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Permanent Mastery */}
      <div className="rpg-panel card">
        <h3 className="section-title">PERMANENT MASTERY</h3>
        {masteryEntries.length === 0 ? (
          <p className="muted-copy">
            Rewind a loop to bank permanent {state.mode === 'party' ? 'Class' : 'Companion'} Mastery bonuses across every future build.
          </p>
        ) : (
          <div className="tag-row">
            {masteryEntries.map(([key, lv]) => (
              <span key={key} className="tag teal">
                {key.toUpperCase()} Lv {lv} (Tier {Math.floor((lv || 0) / 10)})
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
