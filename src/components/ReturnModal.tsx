import type { ReturnSummary } from '../engine/types';

interface ReturnModalProps {
  summary: ReturnSummary;
  onClose: () => void;
}

function formatDuration(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${Math.max(1, m)}m`;
}

export function ReturnModal({ summary, onClose }: ReturnModalProps) {
  return (
    <div className="modal-backdrop">
      <div className="rpg-panel modal-card">
        <h2 className="modal-title">⏳ CHRONICLE RETURN</h2>
        <p className="muted-copy" style={{ textAlign: 'center' }}>
          Your heroes auto-farmed <strong>{summary.dungeonName} (Room {summary.roomNumber})</strong> for{' '}
          <strong>{formatDuration(summary.elapsedSeconds)}</strong>!
        </p>

        <div className="rpg-panel-inset card" style={{ padding: 10, gap: 6 }}>
          <div className="row-between">
            <span className="muted-copy">Foes Defeated</span>
            <span className="pixel-text" style={{ fontSize: 11 }}>
              {summary.killsEstimated.toLocaleString()}
            </span>
          </div>
          <div className="row-between">
            <span className="muted-copy">XP Earned</span>
            <span className="pixel-text" style={{ fontSize: 11, color: '#7ee3cf' }}>
              +{summary.xpEarned.toLocaleString()}
            </span>
          </div>
          <div className="row-between">
            <span className="muted-copy">Gold Looted</span>
            <span className="pixel-text" style={{ fontSize: 11, color: '#f5cc66' }}>
              +{summary.goldEarned.toLocaleString()}g
            </span>
          </div>
          <div className="row-between">
            <span className="muted-copy">Levels / SP Gained</span>
            <span className="pixel-text" style={{ fontSize: 11, color: '#fae08c' }}>
              +{summary.levelsGained} Lv (+{summary.spGained} SP)
            </span>
          </div>
          <div className="row-between">
            <span className="muted-copy">Chrono Surge Charged</span>
            <span className="pixel-text" style={{ fontSize: 11, color: '#80e0ff' }}>
              {summary.chronoSurgeBefore}% → {summary.chronoSurgeAfter}%
            </span>
          </div>
          {summary.heartPiecesFound > 0 && (
            <div className="row-between">
              <span className="muted-copy">Relic Discovery</span>
              <span className="pixel-text" style={{ fontSize: 11, color: '#eb5e6b' }}>
                +{summary.heartPiecesFound} Heart Piece!
              </span>
            </div>
          )}
        </div>

        <p className="muted-copy" style={{ textAlign: 'center', fontSize: 10 }}>
          Rested Momentum is active! Your next active boss fights gain bonus Skill Damage & Echoes.
        </p>

        <button
          id="btn-claim-return"
          type="button"
          className="btn btn-gold"
          onClick={onClose}
        >
          CLAIM & CONTINUE
        </button>
      </div>
    </div>
  );
}
