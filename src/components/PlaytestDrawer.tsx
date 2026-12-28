import { useState } from 'react';
import type { CombatCadence, GameMode, ModeSaveState, SimReport } from '../engine/types';
import type { PwaUpdaterState } from '../pwa/updater';
import simReportData from '../sim/report.json';

const report = simReportData as SimReport;

interface PlaytestDrawerProps {
  state: ModeSaveState;
  activeMode: GameMode;
  pwa: PwaUpdaterState;
  onClose: () => void;
  onSwitchMode: (mode: GameMode) => void;
  onSetCadence: (cadence: CombatCadence) => void;
  onTimeWarp: (hours: number) => void;
  onOpenRedraft: () => void;
  onExportSave: () => string;
  onImportSave: (raw: string) => boolean;
  onResetMode: () => void;
}

export function PlaytestDrawer({
  state,
  activeMode,
  pwa,
  onClose,
  onSwitchMode,
  onSetCadence,
  onTimeWarp,
  onOpenRedraft,
  onExportSave,
  onImportSave,
  onResetMode,
}: PlaytestDrawerProps) {
  const [jsonText, setJsonText] = useState('');
  const [importMsg, setImportMsg] = useState('');

  const boss1Rows = report.matrix.filter((m) => m.bossIndex === 0 && m.mode === activeMode);

  const updateLabel =
    pwa.status === 'update-ready'
      ? '⬆ UPDATE TO NEW VERSION'
      : pwa.status === 'updating'
        ? 'UPDATING...'
        : pwa.status === 'checking'
          ? 'CHECKING...'
          : '↻ CHECK FOR UPDATE';

  const statusText =
    pwa.status === 'update-ready'
      ? `Update ready${pwa.availableVersion ? ` (v${pwa.availableVersion})` : ''}`
      : pwa.status === 'updating'
        ? 'Switching to latest version...'
        : pwa.status === 'checking'
          ? 'Checking for updates...'
          : pwa.status === 'up-to-date'
            ? 'Up to date!'
            : pwa.status === 'offline' || !pwa.online
              ? 'Offline — cached version active'
              : pwa.swReady
                ? 'Offline cache ready'
                : 'Live preview mode';

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="rpg-panel modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="row-between">
          <h2 className="modal-title" style={{ textAlign: 'left' }}>
            ⚙ PLAYTEST & SETTINGS
          </h2>
          <button id="btn-close-drawer" type="button" className="btn btn-sm" onClick={onClose}>
            ✕
          </button>
        </div>

        {/* App & Offline PWA Update Controls */}
        <div className="rpg-panel-inset card" style={{ padding: 8 }}>
          <div className="row-between">
            <span className="pixel-text" style={{ fontSize: 10, color: '#80e0ff' }}>
              APP & OFFLINE PWA
            </span>
            <span className={`tag ${pwa.online ? 'teal' : 'gold'}`}>
              {pwa.online ? 'ONLINE' : 'OFFLINE'}
            </span>
          </div>
          <div className="row-between" style={{ gap: 6 }}>
            <span className="muted-copy" style={{ fontSize: 10 }}>
              v{pwa.currentVersion}
            </span>
            <span id="pwa-status-text" className="muted-copy" style={{ fontSize: 10, color: pwa.status === 'update-ready' ? '#f5cc66' : undefined }}>
              {statusText}
            </span>
          </div>
          <div className="row-between" style={{ gap: 6 }}>
            <button
              id="btn-pwa-update"
              type="button"
              className={`btn btn-sm${pwa.status === 'update-ready' ? ' btn-gold' : ''}`}
              style={{ flex: 1 }}
              disabled={pwa.status === 'checking' || pwa.status === 'updating'}
              onClick={() => {
                if (pwa.status === 'update-ready') {
                  pwa.applyUpdate();
                } else {
                  pwa.checkForUpdate();
                }
              }}
            >
              {updateLabel}
            </button>
            {pwa.canInstall && (
              <button
                id="btn-pwa-install"
                type="button"
                className="btn btn-sm btn-teal"
                onClick={() => pwa.promptInstall()}
              >
                📲 INSTALL
              </button>
            )}
          </div>
        </div>

        {/* Time Warp Playtest Controls */}
        <div className="rpg-panel-inset card" style={{ padding: 8 }}>
          <div className="pixel-text" style={{ fontSize: 10, color: '#f2cf78' }}>
            ⏳ TIME WARP (TEST 6-8H IDLE PAYOFF)
          </div>
          <div className="row-between" style={{ gap: 6 }}>
            <button
              id="btn-warp-1h"
              type="button"
              className="btn btn-sm"
              style={{ flex: 1 }}
              onClick={() => onTimeWarp(1)}
            >
              +1h Idle
            </button>
            <button
              id="btn-warp-4h"
              type="button"
              className="btn btn-sm"
              style={{ flex: 1 }}
              onClick={() => onTimeWarp(4)}
            >
              +4h Idle
            </button>
            <button
              id="btn-warp-8h"
              type="button"
              className="btn btn-sm btn-gold"
              style={{ flex: 1 }}
              onClick={() => onTimeWarp(8)}
            >
              +8h Idle
            </button>
          </div>
        </div>

        {/* Mode & Cadence Switcher */}
        <div className="rpg-panel-inset card" style={{ padding: 8 }}>
          <div className="pixel-text" style={{ fontSize: 10, color: '#f2cf78' }}>
            COMBAT CADENCE (COMPARE LIVE)
          </div>
          <div className="mode-switch">
            <button
              id="btn-cadence-atb"
              type="button"
              className={`btn btn-sm${state.cadence === 'atb' ? ' btn-gold' : ''}`}
              onClick={() => onSetCadence('atb')}
            >
              ATB {activeMode === 'party' ? '★ REC' : ''}
            </button>
            <button
              id="btn-cadence-realtime"
              type="button"
              className={`btn btn-sm${state.cadence === 'realtime' ? ' btn-gold' : ''}`}
              onClick={() => onSetCadence('realtime')}
            >
              Real-Time {activeMode === 'solo' ? '★ REC' : ''}
            </button>
          </div>
          <div className="mode-switch" style={{ marginTop: 4 }}>
            <button
              id="btn-drawer-party"
              type="button"
              className={`btn btn-sm${activeMode === 'party' ? ' btn-teal' : ''}`}
              onClick={() => onSwitchMode('party')}
            >
              Fourfold Party
            </button>
            <button
              id="btn-drawer-solo"
              type="button"
              className={`btn btn-sm${activeMode === 'solo' ? ' btn-teal' : ''}`}
              onClick={() => onSwitchMode('solo')}
            >
              Solo Vow
            </button>
          </div>
          <button
            id="btn-open-redraft"
            type="button"
            className="btn btn-sm"
            onClick={onOpenRedraft}
          >
            ↻ Re-pick {activeMode === 'party' ? 'Party Classes' : 'Companion'}
          </button>
        </div>

        {/* Live Simulation Report */}
        <div className="rpg-panel-inset card" style={{ padding: 8 }}>
          <div className="pixel-text" style={{ fontSize: 10, color: '#80e0ff' }}>
            SIM BENCHMARK · {activeMode.toUpperCase()} (BOSS 1)
          </div>
          <p className="muted-copy" style={{ fontSize: 10 }}>
            Party Rec: <strong>{report.summary.partyRecommended.toUpperCase()}</strong> (+
            {report.summary.partyAtbTacticalGainPct}% Tact-vs-Mash) · Solo Rec:{' '}
            <strong>{report.summary.soloRecommended.toUpperCase()}</strong> (
            {report.summary.soloActiveVsIdleRatio}x Active-vs-Idle)
          </p>
          <table className="sim-table">
            <thead>
              <tr>
                <th>Mode</th>
                <th>Bot</th>
                <th>Win</th>
                <th>DPS</th>
                <th>APM</th>
                <th>Key</th>
              </tr>
            </thead>
            <tbody>
              {boss1Rows.map((r) => (
                <tr key={`${r.cadence}_${r.bot}`}>
                  <td>{r.cadence === 'atb' ? 'ATB' : 'RT'}</td>
                  <td>{r.bot}</td>
                  <td>{r.winRate}%</td>
                  <td>{Math.round(r.avgEffectiveDps)}</td>
                  <td>{Math.round(r.apm)}</td>
                  <td>
                    {activeMode === 'party'
                      ? `${r.combosPerFight}C/${r.syncsPerFight}S`
                      : `${r.parriesPerFight}P`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Save Export / Import */}
        <div className="rpg-panel-inset card" style={{ padding: 8 }}>
          <div className="pixel-text" style={{ fontSize: 10, color: '#f2cf78' }}>
            LOCAL SAVE TOOLS
          </div>
          <div className="row-between" style={{ gap: 6 }}>
            <button
              id="btn-export-save"
              type="button"
              className="btn btn-sm"
              style={{ flex: 1 }}
              onClick={() => {
                setJsonText(onExportSave());
                setImportMsg('Save exported below!');
              }}
            >
              Export JSON
            </button>
            <button
              id="btn-import-save"
              type="button"
              className="btn btn-sm btn-teal"
              style={{ flex: 1 }}
              onClick={() => {
                const ok = onImportSave(jsonText);
                setImportMsg(ok ? 'Save imported!' : 'Invalid save JSON.');
              }}
            >
              Import JSON
            </button>
          </div>
          <textarea
            id="save-json-textarea"
            className="json-textarea"
            value={jsonText}
            placeholder="Paste exported save JSON here..."
            onChange={(e) => setJsonText(e.target.value)}
          />
          {importMsg && <span className="muted-copy" style={{ color: '#7ee3cf' }}>{importMsg}</span>}
          <button
            id="btn-reset-mode"
            type="button"
            className="btn btn-sm btn-danger"
            onClick={onResetMode}
          >
            Reset Current Mode Save
          </button>
        </div>
      </div>
    </div>
  );
}
