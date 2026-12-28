import type { DungeonDef } from '../engine/types';

export function drawDungeonBackground(
  ctx: CanvasRenderingContext2D,
  theme: DungeonDef['theme'],
  time: number,
  w = 320,
  h = 180,
): void {
  const flicker = Math.sin(time * 9) > 0.25 ? 1 : 0;

  if (theme === 'shrine') {
    // Sunken Shrine: moody teal-slate stone arches, mossy floor, warm flickering torches
    ctx.fillStyle = '#122130';
    ctx.fillRect(0, 0, w, 118);

    // Distant archways
    ctx.fillStyle = '#1a2f42';
    for (let x = 14; x < w; x += 68) {
      ctx.fillRect(x, 22, 48, 96);
      ctx.fillStyle = '#0e1924';
      ctx.fillRect(x + 8, 34, 32, 84);
      ctx.fillRect(x + 12, 28, 24, 12);
      ctx.fillStyle = '#1a2f42';
    }

    // Pillars & warm torch sconces
    for (let x = 4; x < w; x += 68) {
      ctx.fillStyle = '#253d52';
      ctx.fillRect(x, 12, 10, 108);
      ctx.fillStyle = '#36546e';
      ctx.fillRect(x + 2, 12, 3, 108);

      // Torch glow & flame
      if (x > 20 && x < w - 30) {
        ctx.fillStyle = 'rgba(245, 178, 70, 0.14)';
        ctx.fillRect(x - 10, 42, 30, 30);
        ctx.fillStyle = '#5c3c24';
        ctx.fillRect(x + 3, 56, 4, 10);
        ctx.fillStyle = flicker ? '#ffce54' : '#f29a3f';
        ctx.fillRect(x + 3, 50 - flicker, 4, 6);
        ctx.fillStyle = '#fff5c2';
        ctx.fillRect(x + 4, 52, 2, 3);
      }
    }

    // Water band & moss ledge
    ctx.fillStyle = '#1f5361';
    ctx.fillRect(0, 108, w, 10);
    ctx.fillStyle = '#337a85';
    for (let x = 0; x < w; x += 22) {
      const shift = Math.round(Math.sin(time * 2 + x * 0.1) * 3);
      ctx.fillRect(x + shift, 112, 10, 2);
    }

    // Stone battle floor with perspective slabs
    ctx.fillStyle = '#233645';
    ctx.fillRect(0, 118, w, h - 118);
    ctx.fillStyle = '#2e4759';
    ctx.fillRect(0, 118, w, 6);
    ctx.fillStyle = '#1b2a36';
    for (let r = 0; r < 4; r++) {
      const ry = 128 + r * 14;
      ctx.fillRect(0, ry, w, 2);
      for (let c = (r % 2) * 18; c < w; c += 36) {
        ctx.fillRect(c, ry, 2, 14);
      }
    }
    // Moss tufts
    ctx.fillStyle = '#3c7a57';
    ctx.fillRect(28, 120, 12, 3);
    ctx.fillRect(190, 120, 16, 3);
    ctx.fillRect(280, 120, 10, 3);
    return;
  }

  if (theme === 'foundry') {
    // Ember Foundry: dark basalt, molten magma falls & rising embers
    ctx.fillStyle = '#241416';
    ctx.fillRect(0, 0, w, 118);

    // Magma waterfalls
    for (const mx of [54, 152, 248]) {
      ctx.fillStyle = '#8f291c';
      ctx.fillRect(mx, 0, 20, 116);
      ctx.fillStyle = '#e06024';
      ctx.fillRect(mx + 4, 0, 12, 116);
      const offset = Math.floor(time * 26) % 16;
      ctx.fillStyle = '#ffd166';
      for (let y = -16 + offset; y < 116; y += 16) {
        ctx.fillRect(mx + 7, y, 6, 8);
      }
    }

    // Iron girder arches
    ctx.fillStyle = '#362629';
    ctx.fillRect(0, 0, w, 16);
    for (let x = 22; x < w; x += 98) {
      ctx.fillRect(x, 14, 14, 104);
      ctx.fillStyle = '#523b3f';
      ctx.fillRect(x + 2, 14, 4, 104);
      ctx.fillStyle = '#362629';
    }

    // Magma river glow edge
    ctx.fillStyle = '#d94d23';
    ctx.fillRect(0, 112, w, 8);
    ctx.fillStyle = '#ffb84d';
    ctx.fillRect(0, 116, w, 2);

    // Basalt battle deck
    ctx.fillStyle = '#2c2326';
    ctx.fillRect(0, 118, w, h - 118);
    ctx.fillStyle = '#47363a';
    ctx.fillRect(0, 118, w, 5);
    ctx.fillStyle = '#1c1518';
    for (let r = 0; r < 4; r++) {
      const ry = 130 + r * 14;
      ctx.fillRect(0, ry, w, 2);
      for (let c = (r % 2) * 20; c < w; c += 40) {
        ctx.fillRect(c, ry, 2, 14);
      }
    }
    // Floating embers
    ctx.fillStyle = '#ffd166';
    for (let i = 0; i < 8; i++) {
      const ex = (i * 43 + time * 14) % w;
      const ey = (112 - ((time * 22 + i * 29) % 98));
      ctx.fillRect(Math.round(ex), Math.round(ey), 2, 2);
    }
    return;
  }

  if (theme === 'spire') {
    // Astral Spire: deep midnight sky, twinkling stars & rotating antique brass clock rings
    ctx.fillStyle = '#0e192d';
    ctx.fillRect(0, 0, w, 118);

    // Stars
    for (let i = 0; i < 24; i++) {
      const sx = (i * 53 + 17) % w;
      const sy = (i * 29 + 7) % 96;
      const bright = Math.sin(time * 2 + i) > 0.2;
      ctx.fillStyle = bright ? '#fff4cc' : '#5882b3';
      ctx.fillRect(sx, sy, bright ? 2 : 1, bright ? 2 : 1);
    }

    // Antique brass clock ring behind center
    const cx = 160;
    const cy = 66;
    ctx.strokeStyle = '#997336';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, 46, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#e8b949';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, 38, 0, Math.PI * 2);
    ctx.stroke();

    // Rotating gear spokes
    for (let i = 0; i < 8; i++) {
      const a = time * 0.35 + (i * Math.PI) / 4;
      const x2 = cx + Math.cos(a) * 44;
      const y2 = cy + Math.sin(a) * 44;
      ctx.strokeStyle = '#6e5225';
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }

    // Marble balcony floor
    ctx.fillStyle = '#1f2e47';
    ctx.fillRect(0, 116, w, h - 116);
    ctx.fillStyle = '#cfa052';
    ctx.fillRect(0, 116, w, 3);
    ctx.fillStyle = '#334d70';
    for (let x = 0; x < w; x += 28) {
      ctx.fillRect(x, 122, 14, 14);
      ctx.fillRect(x + 14, 136, 14, 14);
      ctx.fillRect(x, 150, 14, 14);
    }
    return;
  }

  // Shattered Sanctum: obsidian pillars, floating golden sands & radiant rift
  ctx.fillStyle = '#111521';
  ctx.fillRect(0, 0, w, 118);

  // Golden hourglass rift glow
  ctx.fillStyle = 'rgba(232, 185, 73, 0.14)';
  ctx.fillRect(108, 12, 104, 106);
  ctx.fillStyle = 'rgba(255, 234, 156, 0.12)';
  ctx.fillRect(130, 22, 60, 86);

  // Giant hourglass silhouette
  ctx.fillStyle = '#e8b949';
  ctx.fillRect(132, 16, 56, 6);
  ctx.fillRect(132, 102, 56, 6);
  ctx.fillStyle = '#252f42';
  ctx.fillRect(142, 22, 36, 80);
  ctx.fillStyle = '#fae08c';
  const sandH = 12 + Math.round(Math.sin(time * 1.4) * 5);
  ctx.fillRect(148, 96 - sandH, 24, sandH);
  ctx.fillRect(159, 44, 2, 46);

  // Obsidian pillars
  for (const px of [18, 72, 232, 284]) {
    ctx.fillStyle = '#1f2636';
    ctx.fillRect(px, 0, 16, 118);
    ctx.fillStyle = '#c99a45';
    ctx.fillRect(px + 2, 16, 2, 86);
  }

  // Sanctum floor
  ctx.fillStyle = '#1b202e';
  ctx.fillRect(0, 118, w, h - 118);
  ctx.fillStyle = '#e8b949';
  ctx.fillRect(0, 118, w, 2);
  ctx.fillStyle = '#283045';
  for (let r = 0; r < 4; r++) {
    const ry = 126 + r * 14;
    ctx.fillRect(0, ry, w, 2);
    for (let c = (r % 2) * 20; c < w; c += 40) {
      ctx.fillRect(c, ry, 2, 14);
    }
  }
}
