import { useState } from 'react';
import { CLASS_LIST, PARTY_PRESETS } from '../engine/data/classes';
import { COMPANION_LIST } from '../engine/data/solo';
import type { ClassId, CompanionId, GameMode } from '../engine/types';
import { getSpriteDataUrl } from '../render/sprites';

interface DraftModalProps {
  mode: GameMode;
  loopCount: number;
  initialParty: [ClassId, ClassId, ClassId, ClassId];
  initialCompanion: CompanionId;
  onConfirmParty: (classes: [ClassId, ClassId, ClassId, ClassId]) => void;
  onConfirmSolo: (companion: CompanionId) => void;
}

export function DraftModal({
  mode,
  loopCount,
  initialParty,
  initialCompanion,
  onConfirmParty,
  onConfirmSolo,
}: DraftModalProps) {
  const [slots, setSlots] = useState<[ClassId, ClassId, ClassId, ClassId]>([...initialParty]);
  const [activeSlot, setActiveSlot] = useState(0);
  const [companion, setCompanion] = useState<CompanionId>(initialCompanion);

  if (mode === 'solo') {
    return (
      <div className="modal-backdrop">
        <div className="rpg-panel modal-card">
          <h2 className="modal-title">SOLO VOW · LOOP {loopCount}</h2>
          <p className="muted-copy" style={{ textAlign: 'center' }}>
            Choose a Spirit Companion to fight alongside Vael. Timing Aegis Buckler on crimson flashes triggers a devastating <strong>Perfect Parry</strong>.
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {COMPANION_LIST.map((c) => {
              const selected = companion === c.id;
              return (
                <button
                  key={c.id}
                  id={`draft-companion-${c.id}`}
                  type="button"
                  className={`class-choice${selected ? ' active' : ''}`}
                  onClick={() => setCompanion(c.id)}
                >
                  <img
                    src={getSpriteDataUrl(c.id, 3)}
                    alt={c.name}
                    className="pixel-portrait lg"
                  />
                  <div style={{ flex: 1 }}>
                    <div className="pixel-text" style={{ fontSize: 11, color: '#fff3d1' }}>
                      {c.name} · <span style={{ color: c.accentColor }}>{c.title}</span>
                    </div>
                    <div className="muted-copy">{c.passiveDesc}</div>
                    <div className="muted-copy" style={{ color: '#9ed9c8' }}>
                      {c.skill.icon} {c.skill.name}: {c.skill.desc}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <button
            id="btn-confirm-draft"
            type="button"
            className="btn btn-gold"
            onClick={() => onConfirmSolo(companion)}
          >
            ⚔ BEGIN LOOP {loopCount}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="modal-backdrop">
      <div className="rpg-panel modal-card">
        <h2 className="modal-title">FOURFOLD PARTY · LOOP {loopCount}</h2>
        <p className="muted-copy" style={{ textAlign: 'center' }}>
          Build your 4-hero party (duplicates allowed) or pick a preset. You can redraft whenever you rewind the Hourglass!
        </p>

        {/* Presets */}
        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', justifyContent: 'center' }}>
          {PARTY_PRESETS.map((p) => (
            <button
              key={p.id}
              id={`draft-preset-${p.id}`}
              type="button"
              className="btn btn-sm"
              onClick={() => setSlots([...p.members])}
            >
              {p.name}
            </button>
          ))}
        </div>

        {/* Selected 4 slots */}
        <div className="draft-slots">
          {slots.map((cls, idx) => (
            <button
              key={idx}
              id={`draft-slot-${idx}`}
              type="button"
              className={`hero-plate${activeSlot === idx ? ' ready' : ''}`}
              style={{ alignItems: 'center', textAlign: 'center' }}
              onClick={() => setActiveSlot(idx)}
            >
              <img
                src={getSpriteDataUrl(cls, 2)}
                alt={cls}
                className="pixel-portrait"
                style={{ width: 32, height: 32 }}
              />
              <span className="hero-plate-name">{cls.toUpperCase()}</span>
            </button>
          ))}
        </div>

        {/* Class Catalog */}
        <div className="class-grid">
          {CLASS_LIST.map((c) => {
            const isPicked = slots[activeSlot] === c.id;
            return (
              <button
                key={c.id}
                id={`draft-class-${c.id}`}
                type="button"
                className={`class-choice${isPicked ? ' active' : ''}`}
                onClick={() => {
                  const next = [...slots] as [ClassId, ClassId, ClassId, ClassId];
                  next[activeSlot] = c.id;
                  setSlots(next);
                  setActiveSlot((prev) => (prev + 1) % 4);
                }}
              >
                <img
                  src={getSpriteDataUrl(c.id, 2)}
                  alt={c.name}
                  className="pixel-portrait"
                  style={{ width: 34, height: 34 }}
                />
                <div style={{ minWidth: 0 }}>
                  <div className="pixel-text" style={{ fontSize: 10 }}>
                    {c.name}
                  </div>
                  <div className="muted-copy" style={{ fontSize: 9 }}>
                    {c.roleTitle}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        <button
          id="btn-confirm-draft"
          type="button"
          className="btn btn-gold"
          onClick={() => onConfirmParty(slots)}
        >
          ⚔ EMBARK ON LOOP {loopCount}
        </button>
      </div>
    </div>
  );
}
