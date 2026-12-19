import { BONES } from '../hud.js';

// Live readout of what the tracker sees: one cell per hand.
const BOX = 84;

export const tracking = {
  id: 'tracking',
  code: '09',
  blurb: 'What the camera sees',
  min: true, // starts in the stack; pinch its chip to pull it out
  title: 'HANDS',
  w: 500,
  h: 180,
  home: [800, 760],
  build(panel, env) {
    const cell = (name) => `
      <div class="hand-cell" data-state="off">
        <canvas width="${BOX * 2}" height="${BOX * 2}"></canvas>
        <div class="read">
          <span class="name">${name}</span>
          <b class="state">NO SIGNAL</b>
          <div class="bar"><i></i></div>
          <span class="pos">---- · ----</span>
        </div>
      </div>`;
    panel.body.innerHTML = `<div class="tracking">${cell('HAND A')}${cell('HAND B')}</div>`;
    const cells = [...panel.body.querySelectorAll('.hand-cell')].map((el) => ({
      el,
      ctx: el.querySelector('canvas').getContext('2d'),
      state: el.querySelector('.state'),
      bar: el.querySelector('.bar i'),
      pos: el.querySelector('.pos'),
      name: el.querySelector('.name'),
    }));
    let textAt = 0;

    const glyph = (ctx, h) => {
      ctx.setTransform(2, 0, 0, 2, 0, 0);
      ctx.clearRect(0, 0, BOX, BOX);
      if (!h?.pts) return;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const p of h.pts) {
        x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y);
        x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y);
      }
      const k = (BOX - 14) / Math.max(x1 - x0, y1 - y0, 1);
      const ox = (BOX - (x1 - x0) * k) / 2 - x0 * k;
      const oy = (BOX - (y1 - y0) * k) / 2 - y0 * k;
      const col = h.pinch ? '255,190,110' : '134,220,255';
      ctx.strokeStyle = `rgba(${col},.8)`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (const [i, j] of BONES) {
        ctx.moveTo(h.pts[i].x * k + ox, h.pts[i].y * k + oy);
        ctx.lineTo(h.pts[j].x * k + ox, h.pts[j].y * k + oy);
      }
      ctx.stroke();
      ctx.fillStyle = '#fff';
      for (const i of [4, 8, 12, 16, 20]) {
        ctx.beginPath();
        ctx.arc(h.pts[i].x * k + ox, h.pts[i].y * k + oy, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    return {
      tick(dt, now) {
        // Left-most hand on screen takes the left cell.
        const hands = env.gestures.camHands.sort((a, b) => a.px - b.px);
        const slots = hands.length === 1 && hands[0].px > innerWidth / 2 ? [null, hands[0]] : [hands[0], hands[1]];
        const text = now - textAt > 100;
        if (text) textAt = now;
        cells.forEach((c, i) => {
          const h = slots[i];
          glyph(c.ctx, h);
          c.bar.style.width = (h ? h.pinchAmt * 100 : 0) + '%';
          if (!text) return;
          c.el.dataset.state = !h ? 'off' : h.pinch ? 'pinch' : 'on';
          c.state.textContent = h ? h.state + (h.label && h.label !== 'None' ? ' · ' + h.label.replace('_', ' ').toUpperCase() : '') : 'NO SIGNAL';
          c.name.textContent = h ? (h.side === 'L' ? 'LEFT HAND' : h.side === 'R' ? 'RIGHT HAND' : 'HAND') : i ? 'HAND B' : 'HAND A';
          c.pos.textContent = h
            ? `${String(Math.round(h.x)).padStart(4, '0')} · ${String(Math.round(h.y)).padStart(4, '0')}`
            : '---- · ----';
        });
        if (text) {
          const t = env.tracker;
          panel.meta.textContent = t.ready ? `${t.delegate} · ${t.inferMs.toFixed(1)} MS` : 'OPTICS OFF';
        }
      },
    };
  },
};
