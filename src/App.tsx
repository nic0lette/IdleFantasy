import { useEffect, useRef, useState } from 'react';
import { sfx } from './audio/sfx';
import { ActionDeck } from './components/ActionDeck';
import { BattleStage } from './components/BattleStage';
import { DraftModal } from './components/DraftModal';
import { DungeonsTab } from './components/DungeonsTab';
import { HeroesTab } from './components/HeroesTab';
import { HourglassTab } from './components/HourglassTab';
import { PartyStrip } from './components/PartyStrip';
import { PlaytestDrawer } from './components/PlaytestDrawer';
import { ReturnModal } from './components/ReturnModal';
import { SoloStrip } from './components/SoloStrip';
import { executeSkill, executeSyncChain, getReadyUnitIndices, stepCombat, usePotion } from './engine/combat';
import { simulateOfflineReturn } from './engine/idle';
import { buyEchoUpgrade, calculateEchoPreview, executeTimeLoop } from './engine/prestige';
import {
  applyCompanionDraft,
  applyPartyDraft,
  buyForgeTier,
  buyPotion,
  challengeBoss,
  choosePerk,
  createInitialModeState,
  cycleRelic,
  getUnitSkillDefs,
  selectDungeonRoom,
  setAutoBattle,
  setCadence,
  setSoloStyle,
  switchRelic,
  upgradeSkill,
} from './engine/state';
import { exportSaveJson, importSaveJson, loadSave, persistSave } from './engine/storage';
import { usePwaUpdater } from './pwa/updater';
import type {
  ClassId,
  CombatCadence,
  CompanionId,
  EchoUpgradeId,
  ForgeSlot,
  GameMode,
  RelicId,
  ReturnSummary,
  RootSaveData,
  SoloCombatStyle,
} from './engine/types';

type TabId = 'battle' | 'heroes' | 'dungeons' | 'hourglass';

export function App() {
  const rootRef = useRef<RootSaveData>(loadSave());
  const [, setTick] = useState(0);
  const [tab, setTab] = useState<TabId>('battle');
  const [showDrawer, setShowDrawer] = useState(false);
  const [returnSummary, setReturnSummary] = useState<ReturnSummary | null>(null);
  const [forceDraft, setForceDraft] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const lastSoundEventRef = useRef(0);

  const pwa = usePwaUpdater(() => persistSave(rootRef.current));

  const rerender = () => setTick((t) => (t + 1) % 1000000);
  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2000);
  };

  // Sync mute state + detect real offline return (> 60s) on mount
  useEffect(() => {
    sfx.muted = rootRef.current.muted;
    const elapsedSec = Math.floor((Date.now() - (rootRef.current.lastOpenedAt || Date.now())) / 1000);
    const active = rootRef.current.slots[rootRef.current.activeMode];
    if (active.hasDrafted && elapsedSec >= 60) {
      const summary = simulateOfflineReturn(active, elapsedSec);
      if (summary.xpEarned > 0 || summary.goldEarned > 0) {
        setReturnSummary(summary);
      }
      persistSave(rootRef.current);
      rerender();
    }
  }, []);

  // Fixed-timestep simulation loop (100ms logic steps, smooth 60fps Canvas in BattleStage)
  useEffect(() => {
    const interval = window.setInterval(() => {
      const root = rootRef.current;
      const state = root.slots[root.activeMode];
      if (!state.hasDrafted) return;

      stepCombat(state, 0.1);

      // In ATB Party mode, smoothly auto-focus a READY hero if current hero isn't ready
      if (state.mode === 'party' && state.cadence === 'atb') {
        const ready = getReadyUnitIndices(state);
        if (ready.length > 0 && !ready.includes(state.focusUnitIndex)) {
          state.focusUnitIndex = ready[0];
        }
      }

      // Play SFX for newest key combat events
      for (const ev of state.events) {
        if (ev.id <= lastSoundEventRef.current) continue;
        lastSoundEventRef.current = ev.id;
        if (ev.kind === 'megaBoom') sfx.boom();
        else if (ev.kind === 'plateBreak') sfx.plateBreak();
        else if (ev.kind === 'parry') sfx.parry();
        else if (ev.kind === 'interrupt' || ev.kind === 'shieldBreak') sfx.interrupt();
        else if (ev.kind === 'telegraph') sfx.telegraph();
        else if (ev.kind === 'victory' && state.roomTransitionTimer > 1) sfx.victory();
      }

      rerender();
    }, 100);

    const saveInterval = window.setInterval(() => {
      persistSave(rootRef.current);
    }, 5000);

    const onHide = () => persistSave(rootRef.current);
    window.addEventListener('beforeunload', onHide);
    return () => {
      clearInterval(interval);
      clearInterval(saveInterval);
      window.removeEventListener('beforeunload', onHide);
    };
  }, []);

  const root = rootRef.current;
  const state = root.slots[root.activeMode];
  const needsDraft = forceDraft || !state.hasDrafted;
  const rewindPreview = calculateEchoPreview(state);

  const commit = () => {
    persistSave(rootRef.current);
    rerender();
  };

  const handleCastSkill = (unitIndex: number, skillIndex: number) => {
    const ok = executeSkill(state, unitIndex, skillIndex, Math.random);
    if (ok) {
      sfx.skill();
      rerender();
    }
  };

  const handleSyncChain = () => {
    if (executeSyncChain(state, Math.random)) {
      sfx.interrupt();
      rerender();
    }
  };

  const handleUsePotion = () => {
    if (usePotion(state)) {
      sfx.heal();
      rerender();
    }
  };

  const handleSwitchMode = (mode: GameMode) => {
    sfx.click();
    rootRef.current.activeMode = mode;
    lastSoundEventRef.current = rootRef.current.slots[mode].nextEventId;
    setTab('battle');
    setForceDraft(false);
    commit();
  };

  const handleSetCadence = (cadence: CombatCadence) => {
    sfx.click();
    setCadence(state, cadence);
    showToast(`Switched to ${cadence.toUpperCase()} combat!`);
    commit();
  };

  const handleSetSoloStyle = (style: SoloCombatStyle) => {
    sfx.click();
    setSoloStyle(state, style);
    showToast(
      style === 'momentum'
        ? '⚡ Momentum: snappy flow (0% wait)!'
        : '💥 Hybrid: heavier hits (x1.8 MEGA BOOM!)',
    );
    commit();
  };

  const handleTimeWarp = (hours: number) => {
    sfx.victory();
    const summary = simulateOfflineReturn(state, hours * 3600);
    setShowDrawer(false);
    setReturnSummary(summary);
    commit();
  };

  const handleRewind = (openRedraft: boolean) => {
    sfx.prestige();
    const { echoesGained, nextState } = executeTimeLoop(state, { openDraft: openRedraft });
    rootRef.current.slots[rootRef.current.activeMode] = nextState;
    lastSoundEventRef.current = 0;
    showToast(`Time Loop! +${echoesGained} Echoes`);
    if (openRedraft) setForceDraft(true);
    else setTab('battle');
    commit();
  };

  return (
    <div className="app-shell">
      <div className="game-frame">
        {/* Top Bar */}
        <header className="top-bar">
          <div className="brand-group">
            <h1 className="brand-title">LOOPBOUND</h1>
            <span className="brand-sub">
              Solo Vow · L{state.meta.loopCount}
            </span>
          </div>
          <div className="top-stats">
            {!pwa.online && (
              <span className="stat-chip offline" title="Playing offline">
                OFFLINE
              </span>
            )}
            <span className="stat-chip gold" title="Gold">
              🪙 {state.gold.toLocaleString()}
            </span>
            <span className="stat-chip echo" title="Time Echoes">
              ⏳ {state.meta.echoes}
            </span>
            <button
              id="btn-mute-toggle"
              type="button"
              className="icon-btn"
              aria-label="Toggle Sound"
              onClick={() => {
                rootRef.current.muted = !rootRef.current.muted;
                sfx.muted = rootRef.current.muted;
                commit();
              }}
            >
              {root.muted ? '🔇' : '🔊'}
            </button>
            <button
              id="btn-settings-drawer"
              type="button"
              className="icon-btn"
              aria-label="Playtest and Settings"
              onClick={() => setShowDrawer(true)}
            >
              ⚙
            </button>
          </div>
        </header>

        {/* Update Ready Banner */}
        {pwa.status === 'update-ready' && (
          <div id="pwa-update-banner" className="update-banner" role="status">
            <div className="update-banner-text">
              <span className="update-banner-title">✨ NEW VERSION READY</span>
              <span className="update-banner-sub">
                {pwa.availableVersion
                  ? `v${pwa.availableVersion} cached — tap to reload safely`
                  : 'Your save is kept automatically'}
              </span>
            </div>
            <button
              id="btn-pwa-update-banner"
              type="button"
              className="btn btn-sm btn-gold"
              onClick={pwa.applyUpdate}
            >
              ⬆ UPDATE
            </button>
          </div>
        )}

        {/* Main Viewport */}
        <main className="main-content">
          {tab === 'battle' && (
            <div className="battle-tab">
              <BattleStage
                state={state}
                onChallengeBoss={() => {
                  sfx.telegraph();
                  challengeBoss(state);
                  commit();
                }}
              />
              {state.mode === 'party' ? (
                <PartyStrip
                  state={state}
                  onSelectHero={(idx) => {
                    state.focusUnitIndex = idx;
                    state.timeSincePlayerInput = 0;
                    sfx.click();
                    rerender();
                  }}
                />
              ) : (
                <SoloStrip state={state} />
              )}
              <ActionDeck
                state={state}
                onCastSkill={handleCastSkill}
                onSyncChain={handleSyncChain}
                onUsePotion={handleUsePotion}
                onToggleAuto={() => {
                  setAutoBattle(state, !state.autoBattle);
                  sfx.click();
                  commit();
                }}
                onCycleRelic={() => {
                  if (cycleRelic(state)) {
                    sfx.click();
                    showToast(`Relic: ${state.activeRelic.toUpperCase()}`);
                    commit();
                  }
                }}
                onToggleSoloStyle={() =>
                  handleSetSoloStyle(state.soloStyle === 'momentum' ? 'hybrid' : 'momentum')
                }
              />
            </div>
          )}

          {tab === 'heroes' && (
            <HeroesTab
              state={state}
              onUpgradeSkill={(u, s) => {
                if (upgradeSkill(state, u, s)) {
                  const unit = state.heroes[u];
                  const sk = unit ? getUnitSkillDefs(state, unit)[s] : undefined;
                  const newLv = unit?.skills[s]?.level ?? '?';
                  sfx.click();
                  showToast(`${sk?.shortName || 'Skill'} → Lv ${newLv} (-1 SP · ${state.skillPoints} left)`);
                  commit();
                }
              }}
              onChoosePerk={(u, s, tier, choice) => {
                if (choosePerk(state, u, s, tier, choice)) {
                  const unit = state.heroes[u];
                  const sk = unit ? getUnitSkillDefs(state, unit)[s] : undefined;
                  const perk = sk ? (tier === 'lv3' ? sk.perkLv3[choice] : sk.perkLv6[choice]) : undefined;
                  sfx.heal();
                  showToast(`Feat: ${perk?.name || 'Equipped'}!`);
                  commit();
                }
              }}
              onBuyForge={(slot: ForgeSlot) => {
                if (buyForgeTier(state, slot)) {
                  sfx.interrupt();
                  showToast(`Forged +1 ${slot}!`);
                  commit();
                }
              }}
              onBuyPotion={() => {
                if (buyPotion(state)) {
                  sfx.heal();
                  commit();
                }
              }}
              onSwitchRelic={(id: RelicId) => {
                if (switchRelic(state, id)) {
                  sfx.click();
                  commit();
                }
              }}
            />
          )}

          {tab === 'dungeons' && (
            <DungeonsTab
              state={state}
              onSelectRoom={(dId, rIdx) => {
                if (selectDungeonRoom(state, dId, rIdx)) {
                  sfx.click();
                  setTab('battle');
                  commit();
                }
              }}
            />
          )}

          {tab === 'hourglass' && (
            <HourglassTab
              state={state}
              onRewind={handleRewind}
              onBuyEchoUpgrade={(id: EchoUpgradeId) => {
                if (buyEchoUpgrade(state, id)) {
                  sfx.heal();
                  commit();
                }
              }}
            />
          )}
        </main>

        {/* Bottom Mobile Nav */}
        <nav className="bottom-nav" aria-label="Main Navigation">
          <button
            id="nav-battle"
            type="button"
            className={`nav-btn${tab === 'battle' ? ' active' : ''}`}
            onClick={() => setTab('battle')}
          >
            <span className="nav-icon">⚔</span>
            <span>Battle</span>
          </button>
          <button
            id="nav-heroes"
            type="button"
            className={`nav-btn${tab === 'heroes' ? ' active' : ''}`}
            onClick={() => setTab('heroes')}
          >
            {state.skillPoints > 0 && <span className="nav-badge" />}
            <span className="nav-icon">🛡</span>
            <span>{state.mode === 'party' ? 'Heroes' : 'Hero'}</span>
          </button>
          <button
            id="nav-dungeons"
            type="button"
            className={`nav-btn${tab === 'dungeons' ? ' active' : ''}`}
            onClick={() => setTab('dungeons')}
          >
            <span className="nav-icon">🏰</span>
            <span>Dungeons</span>
          </button>
          <button
            id="nav-hourglass"
            type="button"
            className={`nav-btn${tab === 'hourglass' ? ' active' : ''}`}
            onClick={() => setTab('hourglass')}
          >
            {rewindPreview.canRewind && <span className="nav-badge" />}
            <span className="nav-icon">⏳</span>
            <span>Loop</span>
          </button>
        </nav>

        {/* Modals */}
        {needsDraft && (
          <DraftModal
            mode={state.mode}
            loopCount={state.meta.loopCount}
            initialParty={state.partyClasses}
            initialCompanion={state.companionId}
            onConfirmParty={(classes: [ClassId, ClassId, ClassId, ClassId]) => {
              applyPartyDraft(state, classes);
              setForceDraft(false);
              sfx.victory();
              commit();
            }}
            onConfirmSolo={(companion: CompanionId) => {
              applyCompanionDraft(state, companion);
              setForceDraft(false);
              sfx.victory();
              commit();
            }}
          />
        )}

        {returnSummary && !needsDraft && (
          <ReturnModal
            summary={returnSummary}
            onClose={() => {
              setReturnSummary(null);
              sfx.click();
            }}
          />
        )}

        {showDrawer && (
          <PlaytestDrawer
            state={state}
            pwa={pwa}
            onClose={() => setShowDrawer(false)}
            onSetSoloStyle={handleSetSoloStyle}
            onSetCadence={handleSetCadence}
            onTimeWarp={handleTimeWarp}
            onOpenRedraft={() => {
              setShowDrawer(false);
              setForceDraft(true);
            }}
            onExportSave={() => exportSaveJson(rootRef.current)}
            onImportSave={(raw) => {
              const parsed = importSaveJson(raw);
              if (!parsed) return false;
              rootRef.current = parsed;
              lastSoundEventRef.current = 0;
              commit();
              return true;
            }}
            onResetMode={() => {
              rootRef.current.slots[rootRef.current.activeMode] = createInitialModeState(
                rootRef.current.activeMode,
              );
              lastSoundEventRef.current = 0;
              setShowDrawer(false);
              showToast('Save reset cleanly.');
              commit();
            }}
          />
        )}

        {toast && <div className="toast">{toast}</div>}
      </div>
    </div>
  );
}
