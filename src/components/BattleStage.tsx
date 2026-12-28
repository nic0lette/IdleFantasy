import { useEffect, useRef } from 'react';
import { DUNGEONS } from '../engine/data/dungeons';
import type { ModeSaveState } from '../engine/types';
import { BattleCanvasRenderer } from '../render/battleCanvas';

interface BattleStageProps {
  state: ModeSaveState;
  onChallengeBoss: () => void;
}

export function BattleStage({ state, onChallengeBoss }: BattleStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<BattleCanvasRenderer | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    if (!rendererRef.current) rendererRef.current = new BattleCanvasRenderer();
    let rafId = 0;

    const loop = (ms: number) => {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          rendererRef.current!.render(ctx, stateRef.current, ms / 1000);
        }
      }
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const dungeon = DUNGEONS[state.dungeonId] || DUNGEONS[0];
  const enemy = state.enemy;
  const hpPct = Math.max(0, Math.min(100, (enemy.hp / Math.max(1, enemy.maxHp)) * 100));
  const shieldPct =
    enemy.maxShield > 0
      ? Math.max(0, Math.min(100, (enemy.shield / enemy.maxShield) * 100))
      : 0;
  const staggerPct = Math.max(0, Math.min(100, enemy.staggerMeter));

  // Trailing fighting-game style HP ghost bar so big explosions visibly drain chunks!
  const ghostRef = useRef<{ enemyId: string; pct: number; holdUntil: number }>({
    enemyId: '',
    pct: 100,
    holdUntil: 0,
  });
  const nowMs = performance.now();
  if (ghostRef.current.enemyId !== `${enemy.defId}_${enemy.roomIndex}`) {
    ghostRef.current = {
      enemyId: `${enemy.defId}_${enemy.roomIndex}`,
      pct: hpPct,
      holdUntil: 0,
    };
  } else if (hpPct > ghostRef.current.pct) {
    ghostRef.current.pct = hpPct;
    ghostRef.current.holdUntil = 0;
  } else if (hpPct < ghostRef.current.pct) {
    if (ghostRef.current.pct - hpPct > 4 && ghostRef.current.holdUntil < nowMs) {
      ghostRef.current.holdUntil = nowMs + 360;
    } else if (nowMs >= ghostRef.current.holdUntil) {
      ghostRef.current.pct = Math.max(hpPct, ghostRef.current.pct - 2.6);
    }
  }
  const ghostPct = Math.max(hpPct, ghostRef.current.pct);

  const tele = enemy.telegraph;
  const telePct = tele ? Math.min(100, (tele.elapsed / Math.max(0.1, tele.duration)) * 100) : 0;
  const canShowBossBtn = state.roomIndex === 3 && !enemy.isBoss;

  return (
    <>
      <div className="stage-meta">
        <div className="stage-title-wrap">
          <div className="stage-name">
            D{dungeon.id + 1}: {dungeon.name}
            {state.ascensionLevel > 0 ? ` +${state.ascensionLevel}` : ''}
          </div>
          <div className="room-pips" aria-label="Dungeon Room Progress">
            {[0, 1, 2, 3, 4].map((r) => {
              const isBossPip = r === 4;
              const isActive = state.roomIndex === r;
              const isDone =
                r < state.roomIndex ||
                (isBossPip && state.bossDefeatedThisLoop[state.dungeonId]);
              return (
                <div
                  key={r}
                  className={`room-pip${isBossPip ? ' boss' : ''}${isActive ? ' active' : isDone ? ' done' : ''}`}
                />
              );
            })}
            <span className="hero-hp-num" style={{ marginLeft: 4 }}>
              {enemy.isBoss ? 'BOSS' : `R${state.roomIndex + 1}/4`}
            </span>
          </div>
        </div>
        <div
          id="chrono-surge-pill"
          className={`surge-pill${state.chronoSurgeFightsLeft > 0 ? ' active' : ''}`}
          title="Rested Momentum from idle time boosts active skill damage and Echoes!"
        >
          ⏳ {state.chronoSurge}%
          {state.chronoSurgeFightsLeft > 0 ? ` (${state.chronoSurgeFightsLeft})` : ''}
        </div>
      </div>

      <div className="canvas-shell">
        <canvas
          ref={canvasRef}
          id="battle-canvas"
          className="battle-canvas"
          width={320}
          height={180}
        />

        <div className="enemy-hud">
          <div className="enemy-row">
            <span className="enemy-name">
              {enemy.isBoss ? `👑 ${enemy.name}` : enemy.name}
            </span>
            <span className="enemy-hp-text">
              {Math.max(0, Math.round(enemy.hp)).toLocaleString()} /{' '}
              {enemy.maxHp.toLocaleString()}
            </span>
          </div>
          <div className="bar-track">
            <div
              className="bar-fill enemy-ghost"
              style={{ width: `${ghostPct}%` }}
            />
            <div
              className={`bar-fill ${enemy.isBoss ? 'enemy-boss' : 'enemy-hp'}`}
              style={{ width: `${hpPct}%`, position: 'relative' }}
            />
          </div>
          {enemy.isBoss && enemy.maxArmorPlates > 0 && (
            <div className="armor-plates-row" aria-label="Boss Armor Plates">
              {enemy.staggerTimer > 0 ? (
                <span className="stagger-banner-chip">
                  ⚡ STAGGERED! {enemy.staggerTimer.toFixed(1)}s — 2.5× DMG
                </span>
              ) : (
                <>
                  {Array.from({ length: enemy.maxArmorPlates }).map((_, idx) => {
                    const intact = enemy.armorPlates > idx;
                    const cracked = intact && enemy.armorPlates < idx + 1;
                    return (
                      <span
                        key={idx}
                        className={`armor-plate-pip${intact ? (cracked ? ' cracked' : ' intact') : ' broken'}`}
                      >
                        🛡
                      </span>
                    );
                  })}
                  <span className="armor-plates-label">
                    GUARD {Math.ceil(enemy.armorPlates)}/{enemy.maxArmorPlates}
                  </span>
                </>
              )}
            </div>
          )}
          {enemy.shield > 0 && (
            <div className="bar-track thin">
              <div className="bar-fill shield" style={{ width: `${shieldPct}%` }} />
            </div>
          )}
          {enemy.isBoss && enemy.maxArmorPlates <= 0 && (
            <div className="bar-track thin">
              <div className="bar-fill stagger" style={{ width: `${staggerPct}%` }} />
            </div>
          )}
        </div>

        {tele && (
          <div
            id="telegraph-banner"
            className={`telegraph-banner${tele.inParryWindow ? ' crimson' : ''}`}
          >
            <div className="telegraph-text">
              <span>
                {tele.inParryWindow
                  ? state.mode === 'solo'
                    ? 'PARRY NOW!'
                    : 'INTERRUPT!'
                  : `CASTING: ${tele.move.name.toUpperCase()}`}
              </span>
              <span>{Math.max(0, tele.duration - tele.elapsed).toFixed(1)}s</span>
            </div>
            <div className="bar-track thin">
              <div
                className={`bar-fill ${tele.inParryWindow ? 'enemy-hp' : 'stagger'}`}
                style={{ width: `${telePct}%` }}
              />
            </div>
          </div>
        )}
      </div>

      <div className="boss-cta-row">
        <span className="farm-hint">
          {enemy.isBoss
            ? `Weak: ${dungeon.boss.weakTo.join(' · ')}`
            : state.bossRetryAvailable
              ? 'Safe farming Room 4 — ready to rematch!'
              : state.roomIndex === 3
                ? 'Room 4 farm active — Boss awaits'
                : `Clearing Room ${state.roomIndex + 1} · Lv ${state.level}`}
        </span>
        {canShowBossBtn && (
          <button
            id="btn-challenge-boss"
            type="button"
            className={`btn btn-sm ${state.bossRetryAvailable ? 'btn-gold' : 'btn-danger'}`}
            onClick={onChallengeBoss}
          >
            ⚔ {state.bossRetryAvailable ? 'REMATCH BOSS' : 'BOSS'}
          </button>
        )}
      </div>
    </>
  );
}
