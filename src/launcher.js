import { CONFIG } from './config.js';
import { sfx } from './sfx.js';
import { log } from './log.js';

// The panel menu: hold two fingers up (or right-click) and every panel appears
// in a ring around your hand. Move the hand towards one and it opens there.
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const TAU = Math.PI * 2;

export class Launcher {
  constructor(ws, el) {
    this.ws = ws;
    this.el = el;
    this.owner = null;
    this.items = [];
    this.active = -1;
    this.token = 0;
  }

  open(hand, now) {
    if (this.owner) return;
    const ws = this.ws;
    const g = ws.g;
    const panels = ws.launchOrder.map((id) => ws.byId(id)).filter(Boolean);
    if (!panels.length) return;
    // more panels need a bigger, rounder ring, or the labels at the top and bottom collide
    const many = panels.length > 9;
    const R = (panels.length > 12 ? 316 : many ? 272 : 220) * g;
    const flat = many ? 1 : 0.86;
    const wide = panels.length > 12 ? 1.25 : 1; // a wider ring, or the labels at the top and bottom still touch
    const c = {
      x: clamp(hand.px, R * wide + 100 * g, ws.W - R * wide - 100 * g),
      y: clamp(hand.py, R + 90 * g, ws.H - R - 40 * g),
    };
    Object.assign(this, { owner: hand, c, R, flat, wide, panels, active: -1, t0: now, anchor: { x: hand.px, y: hand.py } });
    this.token++;

    const el = this.el;
    el.innerHTML = `<div class="launch-ring"></div><div class="launch-puck"></div><div class="launch-hint">MOVE TOWARDS A PANEL</div>`;
    el.style.left = c.x + 'px';
    el.style.top = c.y + 'px';
    this.puck = el.querySelector('.launch-puck');
    this.items = panels.map((p, i) => {
      const a = -Math.PI / 2 + (i * TAU) / panels.length;
      const it = document.createElement('div');
      it.className = 'launch-item' + (ws.isOpen(p) ? ' is-open' : '');
      it.innerHTML = `<span class="code">${p.def.code}</span><b>${p.def.title}</b>`;
      it.style.left = Math.cos(a) * R * wide + 'px';
      it.style.top = Math.sin(a) * R * flat + 'px';
      it.style.transitionDelay = i * 14 + 'ms';
      el.appendChild(it);
      return it;
    });
    void el.offsetWidth; // so the opening transition runs
    el.classList.add('on');
    sfx.summon();
    log('menu', { hand: hand.id, src: hand.source, x: Math.round(c.x), y: Math.round(c.y) });
  }

  update(now) {
    const h = this.owner;
    if (!h) return;
    const dx = h.px - this.anchor.x;
    const dy = h.py - this.anchor.y;
    const d = Math.hypot(dx, dy);
    const g = this.ws.g;
    const lim = this.R * 0.5;
    const k = d > lim ? lim / d : 1;
    this.puck.style.transform = `translate(${dx * k}px, ${dy * k}px)`;

    let active = -1;
    if (d > CONFIG.menuHint * g) {
      const n = this.items.length;
      // items sit on a slightly flattened ring, so compare against their real angles
      const ang = Math.atan2(dy / this.flat, dx / this.wide);
      active = ((Math.round(((ang + Math.PI / 2) / TAU) * n) % n) + n) % n;
    }
    if (active !== this.active) {
      this.items[this.active]?.classList.remove('active');
      this.items[active]?.classList.add('active');
      this.active = active;
      if (active >= 0) sfx.tick(0.8);
    }
    if (active >= 0 && d > CONFIG.menuSelect * g) return this.choose(active);
    if (now - this.t0 > 8000) this.close('timeout');
  }

  // A pinch while the menu is up picks the lit item, or closes the menu.
  pinch() {
    if (this.active >= 0) this.choose(this.active);
    else this.close('cancel');
  }

  choose(i) {
    const p = this.panels[i];
    this.items[i]?.classList.add('chosen');
    log('menu.pick', { panel: p.id });
    this.close('pick');
    this.ws.open(p.id, { at: this.c });
  }

  close(why) {
    if (!this.owner) return;
    if (why !== 'pick') log('menu.close', { why });
    this.owner = null;
    this.active = -1;
    this.el.classList.remove('on');
    const token = this.token;
    setTimeout(() => {
      if (token === this.token) this.el.innerHTML = '';
    }, 260);
  }
}
