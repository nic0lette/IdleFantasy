import { DUNGEONS } from '../engine/data/dungeons';
import type { CombatVisualEvent, ModeSaveState } from '../engine/types';
import { drawDungeonBackground } from './backgrounds';
import { renderSprite, SPRITES } from './sprites';

interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  scale: number;
  life: number;
  maxLife: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

interface ShockwaveRing {
  x: number;
  y: number;
  r: number;
  maxR: number;
  color: string;
  life: number;
  maxLife: number;
  width: number;
}

export class BattleCanvasRenderer {
  private lastEventId = 0;
  private synced = false;
  private floats: FloatingText[] = [];
  private particles: Particle[] = [];
  private rings: ShockwaveRing[] = [];
  private shakeTimer = 0;
  private shakeMag = 0;
  private hitStopTimer = 0;
  private flashTimer = 0;
  private flashColor = '#fff6d6';
  private hitFlashEnemy = 0;
  private heroLunge: number[] = [0, 0, 0, 0];
  private enemyLunge = 0;
  private beamTimer = 0;
  private parryRingTimer = 0;
  private lastTime = 0;

  private pushFloat(item: FloatingText): void {
    this.floats.push(item);
    if (this.floats.length > 10) {
      this.floats.splice(0, this.floats.length - 10);
    }
  }

  private getHeroPos(state: ModeSaveState, index: number): { x: number; y: number } {
    if (state.mode === 'solo') {
      if (index === 0) return { x: 88, y: 150 };
      return { x: 52, y: 120 }; // floating companion
    }
    const positions = [
      { x: 96, y: 134 },
      { x: 74, y: 154 },
      { x: 46, y: 134 },
      { x: 30, y: 158 },
    ];
    return positions[index] || positions[0];
  }

  private getEnemyPos(isBoss: boolean): { x: number; y: number } {
    return isBoss ? { x: 236, y: 154 } : { x: 232, y: 148 };
  }

  private spawnBurst(x: number, y: number, color: string, count = 10, speed = 55): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 20 + Math.random() * speed;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 20,
        size: Math.random() > 0.45 ? 3 : 2,
        color,
        life: 0.34 + Math.random() * 0.28,
        maxLife: 0.62,
      });
    }
  }

  private spawnRing(x: number, y: number, maxR: number, color: string, width = 3, dur = 0.42): void {
    this.rings.push({ x, y, r: 6, maxR, color, life: dur, maxLife: dur, width });
  }

  private consumeEvent(state: ModeSaveState, ev: CombatVisualEvent): void {
    const ePos = this.getEnemyPos(state.enemy.isBoss);
    const hPos = this.getHeroPos(state, ev.heroIndex ?? 0);

    if (ev.kind === 'damage' || ev.kind === 'crit') {
      const isBoom = ev.label === 'BOOM!';
      this.hitFlashEnemy = isBoom ? 0.2 : ev.kind === 'crit' ? 0.14 : 0.08;
      if (ev.heroIndex !== undefined) this.heroLunge[ev.heroIndex] = 0.22;
      if (isBoom) {
        this.shakeTimer = 0.28;
        this.shakeMag = 6;
        this.spawnBurst(ePos.x, ePos.y - 28, '#ffe07d', 24, 105);
      } else if (ev.kind === 'crit') {
        this.shakeTimer = 0.14;
        this.shakeMag = 3;
        this.spawnBurst(ePos.x, ePos.y - 24, ev.color || '#fae08c', 12, 70);
      } else {
        this.spawnBurst(ePos.x, ePos.y - 22, '#f4e8c8', 5, 40);
      }
      if (ev.label === 'BEAM!' || ev.label === 'BEAM') {
        this.beamTimer = 0.25;
      }
      const recent = this.floats.filter((f) => f.maxLife - f.life < 0.35).length;
      const laneOffset = ((recent % 3) - 1) * 18;
      const stackY = (recent % 4) * 10;
      this.pushFloat({
        x: ePos.x + (isBoom ? 0 : laneOffset + (Math.random() * 8 - 4)),
        y: ePos.y - (state.enemy.isBoss ? 58 : 38) - (isBoom ? 10 : stackY),
        vy: isBoom ? -38 : ev.kind === 'crit' ? -44 : -32,
        text: `${ev.amount}${isBoom ? '!!' : ev.kind === 'crit' ? '!' : ''}`,
        color: isBoom ? '#fff4b0' : ev.color || (ev.kind === 'crit' ? '#ffdd5c' : '#fff5de'),
        scale: isBoom ? 1.85 : ev.kind === 'crit' ? 1.35 : 1,
        life: isBoom ? 1.25 : 0.9,
        maxLife: isBoom ? 1.25 : 0.9,
      });
    } else if (ev.kind === 'megaBoom') {
      this.hitStopTimer = 0.08;
      this.flashTimer = 0.12;
      this.flashColor = '#fff2b8';
      this.shakeTimer = 0.34;
      this.shakeMag = 7;
      this.spawnRing(ePos.x, ePos.y - 30, 72, '#ffe07d', 5, 0.48);
      this.spawnRing(ePos.x, ePos.y - 30, 48, '#ff7d5c', 3, 0.36);
      this.spawnBurst(ePos.x, ePos.y - 30, '#ffe07d', 30, 120);
      this.spawnBurst(ePos.x, ePos.y - 30, '#ff8e52', 16, 90);
      this.pushFloat({
        x: 160,
        y: 52,
        vy: -14,
        text: 'CHAIN BOOM!',
        color: '#ffea80',
        scale: 1.45,
        life: 1.35,
        maxLife: 1.35,
      });
    } else if (ev.kind === 'plateBreak') {
      this.hitStopTimer = 0.075;
      this.flashTimer = 0.1;
      this.flashColor = '#e0f7ff';
      this.shakeTimer = 0.3;
      this.shakeMag = 6;
      this.spawnRing(ePos.x, ePos.y - 30, 68, '#80e0ff', 4, 0.45);
      this.spawnBurst(ePos.x, ePos.y - 30, '#80e0ff', 24, 110);
      this.pushFloat({
        x: 160,
        y: 66,
        vy: -12,
        text: 'ARMOR SHATTERED!',
        color: '#80e0ff',
        scale: 1.22,
        life: 1.4,
        maxLife: 1.4,
      });
    } else if (ev.kind === 'enemyAttack') {
      this.enemyLunge = 0.22;
      this.shakeTimer = 0.1;
      this.shakeMag = 2;
      this.pushFloat({
        x: hPos.x + (Math.random() * 14 - 7),
        y: hPos.y - 32,
        vy: -30,
        text: `-${ev.amount}`,
        color: '#ff6e7a',
        scale: 1,
        life: 0.85,
        maxLife: 0.85,
      });
    } else if (ev.kind === 'heal' || ev.kind === 'potion') {
      const target = ev.target === 'enemy' ? ePos : hPos;
      this.spawnBurst(target.x, target.y - 18, '#66e08c', 8, 35);
      if (ev.amount) {
        this.pushFloat({
          x: target.x,
          y: target.y - 38,
          vy: -28,
          text: `+${ev.amount}`,
          color: ev.target === 'enemy' ? '#ff6e7a' : '#70f09f',
          scale: 1,
          life: 0.9,
          maxLife: 0.9,
        });
      }
    } else if (ev.kind === 'shield' || ev.kind === 'block') {
      const target = ev.target === 'enemy' ? ePos : hPos;
      this.spawnBurst(target.x, target.y - 20, '#6bb8ff', 8, 35);
      this.pushFloat({
        x: target.x,
        y: target.y - 44,
        vy: -22,
        text: ev.label || 'SHIELD',
        color: '#80c8ff',
        scale: 0.85,
        life: 0.95,
        maxLife: 0.95,
      });
    } else if (ev.kind === 'parry') {
      this.hitStopTimer = 0.065;
      this.flashTimer = 0.09;
      this.flashColor = '#fff7d1';
      this.parryRingTimer = 0.45;
      this.shakeTimer = 0.24;
      this.shakeMag = 6;
      this.spawnRing(hPos.x + 26, hPos.y - 20, 58, '#ffe47a', 4, 0.42);
      this.spawnBurst(hPos.x + 26, hPos.y - 20, '#ffe47a', 22, 98);
      this.pushFloat({
        x: 160,
        y: 56,
        vy: -16,
        text: 'PERFECT PARRY!',
        color: '#ffe47a',
        scale: 1.3,
        life: 1.25,
        maxLife: 1.25,
      });
    } else if (ev.kind === 'interrupt' || ev.kind === 'shieldBreak' || ev.kind === 'combo' || ev.kind === 'sync' || ev.kind === 'bossPhase' || ev.kind === 'levelUp' || ev.kind === 'heartPiece') {
      this.shakeTimer = 0.18;
      this.shakeMag = 3;
      this.spawnBurst(ePos.x, ePos.y - 32, ev.color || '#fae08c', 16, 80);
      this.pushFloat({
        x: 160,
        y: ev.kind === 'levelUp' ? 42 : 64,
        vy: -14,
        text: ev.label || ev.kind.toUpperCase(),
        color: ev.color || '#fae08c',
        scale: ev.kind === 'sync' || ev.kind === 'levelUp' ? 1.2 : 1.0,
        life: 1.3,
        maxLife: 1.3,
      });
    }
  }

  public render(ctx: CanvasRenderingContext2D, state: ModeSaveState, nowSec: number): void {
    const rawDt = this.lastTime === 0 ? 0.016 : Math.min(0.05, Math.max(0.001, nowSec - this.lastTime));
    this.lastTime = nowSec;

    // Skip stale saved events on first render, mode switch, or save import
    if (!this.synced || state.nextEventId < this.lastEventId) {
      this.lastEventId =
        state.events.length > 0 ? state.events[state.events.length - 1].id : state.nextEventId;
      this.floats = [];
      this.particles = [];
      this.rings = [];
      this.synced = true;
    }

    // Consume new combat events
    for (const ev of state.events) {
      if (ev.id > this.lastEventId) {
        this.consumeEvent(state, ev);
        this.lastEventId = ev.id;
      }
    }

    // Hit-stop freezes motion briefly for crunchier explosions
    let dt = rawDt;
    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - rawDt);
      dt = rawDt * 0.12;
    }

    // Update timers
    this.shakeTimer = Math.max(0, this.shakeTimer - rawDt);
    this.flashTimer = Math.max(0, this.flashTimer - rawDt);
    this.hitFlashEnemy = Math.max(0, this.hitFlashEnemy - rawDt);
    this.enemyLunge = Math.max(0, this.enemyLunge - dt);
    this.beamTimer = Math.max(0, this.beamTimer - dt);
    this.parryRingTimer = Math.max(0, this.parryRingTimer - dt);
    for (let i = 0; i < 4; i++) this.heroLunge[i] = Math.max(0, this.heroLunge[i] - dt);

    ctx.save();
    ctx.imageSmoothingEnabled = false;

    // Screen shake offset
    if (this.shakeTimer > 0) {
      const sx = Math.round((Math.random() - 0.5) * 2 * this.shakeMag);
      const sy = Math.round((Math.random() - 0.5) * 2 * this.shakeMag);
      ctx.translate(sx, sy);
    }

    // 1. Background
    const dungeon = DUNGEONS[state.dungeonId] || DUNGEONS[0];
    drawDungeonBackground(ctx, dungeon.theme, nowSec, 320, 180);

    // Subtle danger tint during boss crimson parry window
    if (state.enemy.telegraph?.inParryWindow) {
      ctx.fillStyle = `rgba(220, 48, 68, ${0.18 + Math.sin(nowSec * 28) * 0.08})`;
      ctx.fillRect(0, 0, 320, 180);
    }

    // 2. Ground shadows
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    state.heroes.forEach((h, i) => {
      if (!h.alive || h.isCompanion) return;
      const p = this.getHeroPos(state, i);
      ctx.fillRect(Math.round(p.x - 13), Math.round(p.y - 3), 26, 5);
    });
    if (state.enemy.alive) {
      const ePos = this.getEnemyPos(state.enemy.isBoss);
      const sw = state.enemy.isBoss ? 56 : 34;
      ctx.fillRect(Math.round(ePos.x - sw / 2), Math.round(ePos.y - 3), sw, 6);
    }

    // 3. Draw Heroes (back-to-front sorted by Y)
    const drawOrder = state.heroes
      .map((h, i) => ({ h, i, y: this.getHeroPos(state, i).y }))
      .sort((a, b) => a.y - b.y);

    for (const item of drawOrder) {
      const { h, i } = item;
      const pos = this.getHeroPos(state, i);
      const lungeX = this.heroLunge[i] > 0 ? Math.round(Math.sin((this.heroLunge[i] / 0.22) * Math.PI) * 18) : 0;
      const bobY = h.isCompanion
        ? Math.round(Math.sin(nowSec * 5 + i) * 4)
        : Math.round(Math.sin(nowSec * 3.8 + i * 1.3) * 1.5);

      const spriteKey = h.isSoloHero
        ? 'solo_hero'
        : h.isCompanion && h.companionId
          ? h.companionId
          : h.classId || 'paladin';

      // Ready halo under hero in ATB mode
      if (state.cadence === 'atb' && h.alive && h.atb >= 100 && !h.isCompanion) {
        ctx.fillStyle = 'rgba(250, 224, 140, 0.35)';
        ctx.fillRect(Math.round(pos.x - 16), Math.round(pos.y - 5), 32, 6);
      }

      if (!h.alive) {
        ctx.globalAlpha = 0.3;
      }
      renderSprite(ctx, SPRITES[spriteKey] || SPRITES.paladin, pos.x + lungeX, pos.y, 2, {
        bobY,
      });
      ctx.globalAlpha = 1;

      // Shield bubble tint
      if (h.alive && h.shield > 0 && !h.isCompanion) {
        ctx.strokeStyle = 'rgba(110, 198, 255, 0.72)';
        ctx.lineWidth = 1;
        ctx.strokeRect(Math.round(pos.x - 15 + lungeX), Math.round(pos.y - 34), 30, 34);
      }
    }

    // 4. Sword Beam VFX
    if (this.beamTimer > 0) {
      ctx.fillStyle = '#fff5bd';
      ctx.fillRect(108, 126, 120, 6);
      ctx.fillStyle = '#f7c948';
      ctx.fillRect(104, 124, 128, 2);
      ctx.fillRect(104, 132, 128, 2);
    }

    // 5. Perfect Parry Ring VFX
    if (this.parryRingTimer > 0) {
      const p = 1 - this.parryRingTimer / 0.45;
      ctx.strokeStyle = '#ffea80';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(114, 132, 8 + p * 48, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 6. Enemy / Boss
    if (state.enemy.alive) {
      const ePos = this.getEnemyPos(state.enemy.isBoss);
      const scale = state.enemy.isBoss ? 3 : 2.5;
      const eLunge = this.enemyLunge > 0 ? -Math.round(Math.sin((this.enemyLunge / 0.22) * Math.PI) * 20) : 0;
      const staggeredOffset = state.enemy.staggerTimer > 0 ? Math.round(Math.sin(nowSec * 36) * 2) : 0;
      const eBob = Math.round(Math.sin(nowSec * 2.8) * (state.enemy.isBoss ? 2 : 2.5));

      // Boss Phase 2/3 aura
      if (state.enemy.isBoss && state.enemy.phase >= 2) {
        ctx.fillStyle = state.enemy.phase >= 3 ? 'rgba(232, 74, 95, 0.22)' : 'rgba(242, 154, 63, 0.2)';
        ctx.fillRect(ePos.x - 42, ePos.y - 78, 84, 78);
      }

      renderSprite(
        ctx,
        SPRITES[state.enemy.spriteKey] || SPRITES.slime,
        ePos.x + eLunge + staggeredOffset,
        ePos.y,
        scale,
        { bobY: eBob, flashWhite: this.hitFlashEnemy > 0 },
      );

      // Enemy shield shimmer
      if (state.enemy.shield > 0) {
        ctx.strokeStyle = '#f7c948';
        ctx.lineWidth = 2;
        const bw = state.enemy.isBoss ? 72 : 42;
        const bh = state.enemy.isBoss ? 72 : 42;
        ctx.strokeRect(Math.round(ePos.x - bw / 2), Math.round(ePos.y - bh - 2), bw, bh);
      }

      // Enemy status badges directly above sprite
      if (state.enemy.statuses.length > 0 || state.enemy.staggerTimer > 0) {
        ctx.font = 'bold 7px monospace';
        ctx.textAlign = 'center';
        let bx = ePos.x - Math.min(2, state.enemy.statuses.length) * 16;
        const by = ePos.y - (state.enemy.isBoss ? 78 : 48);
        if (state.enemy.staggerTimer > 0) {
          ctx.fillStyle = '#f7c948';
          ctx.fillRect(ePos.x - 24, by - 9, 48, 9);
          ctx.fillStyle = '#0e141f';
          ctx.fillText('STAGGER', ePos.x, by - 2);
        } else {
          for (const st of state.enemy.statuses.slice(0, 3)) {
            ctx.fillStyle =
              st.tag === 'EXPOSE'
                ? '#e06b4f'
                : st.tag === 'MARK'
                  ? '#56a8f5'
                  : st.tag === 'POISON'
                    ? '#4fc28f'
                    : st.tag === 'BURN'
                      ? '#f29a3f'
                      : '#d69e2e';
            ctx.fillRect(bx - 16, by - 8, 32, 9);
            ctx.fillStyle = '#0e141f';
            ctx.fillText(st.tag.slice(0, 6), bx, by - 1);
            bx += 34;
          }
        }
      }
    }

    // 7. Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 120 * dt;
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
    }
    ctx.globalAlpha = 1;

    // 7b. Expanding shockwave rings (BOOM!, Plate Break, Parry!)
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= rawDt;
      if (r.life <= 0) {
        this.rings.splice(i, 1);
        continue;
      }
      const p = 1 - r.life / r.maxLife;
      const rad = r.r + p * (r.maxR - r.r);
      ctx.globalAlpha = Math.max(0, 1 - p);
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.width * (1 - p * 0.5);
      ctx.beginPath();
      ctx.arc(Math.round(r.x), Math.round(r.y), Math.round(rad), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // 8. Floating damage / combo callouts
    ctx.textAlign = 'center';
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const f = this.floats[i];
      f.life -= rawDt;
      if (f.life <= 0) {
        this.floats.splice(i, 1);
        continue;
      }
      f.y += f.vy * rawDt;
      f.vy *= 0.94;
      const alpha = Math.min(1, (f.life / f.maxLife) * 1.6);
      ctx.globalAlpha = alpha;
      const fontSize = Math.round(9 * f.scale);
      ctx.font = `bold ${fontSize}px "Silkscreen", monospace`;
      ctx.fillStyle = '#0a0f1a';
      ctx.fillText(f.text, Math.round(f.x) + 1, Math.round(f.y) + 1);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, Math.round(f.x), Math.round(f.y));
    }
    ctx.globalAlpha = 1;

    // 8b. Impact screen flash on Chain Boom / Plate Break / Perfect Parry
    if (this.flashTimer > 0) {
      ctx.globalAlpha = Math.min(0.42, this.flashTimer * 4);
      ctx.fillStyle = this.flashColor;
      ctx.fillRect(0, 0, 320, 180);
      ctx.globalAlpha = 1;
    }

    // 9. Focus Slow subtle vignette in ATB Boss Mode
    if (state.focusSlowTimer > 0 && state.cadence === 'atb' && state.enemy.isBoss) {
      ctx.strokeStyle = 'rgba(232, 185, 73, 0.55)';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, 316, 176);
    }

    ctx.restore();
  }
}
