import { CONFIG } from './config.js';
import { sfx } from './sfx.js';
import { log } from './log.js';
import { Launcher } from './launcher.js';
import { picker as pickerDef } from './panels/picker.js';

// The deck. Two ways to lay panels out:
//   free desk  – panels float; grab one anywhere to move it, two hands to resize
//   split view – panels fill the screen in slots (one tall on the left, up to two
//                stacked on the right); drag one onto another to swap them
// Either way one panel can be blown up to fill the screen (reverse pinch); the
// rest wait, hidden, until it is sent back.
// Panels leave the desk three ways: minimised to the stack (top-left), closed
// (gone until reopened from the panel menu), or swapped out of a split slot.
// Layout is authored on a 1600×900 reference frame and scaled to the window.

const REF_W = 1600;
const REF_H = 900;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const EASE = {
  out: (t) => 1 - Math.pow(1 - t, 3),
  in: (t) => t * t * t,
  inout: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
};
const KEYS = ['x', 'y', 's', 'r', 'alpha', 'w', 'h'];
const ROT_DEAD = 0.2; // radians two hands must twist before a panel starts to turn
const EDGE_WORD = { left: 'MINIMISED', up: 'CLOSED' };

class Panel {
  constructor(ws, def) {
    this.ws = ws;
    this.def = def;
    this.id = def.id;
    this.w = def.w;
    this.h = def.h;
    this.x = 0;
    this.y = 0;
    this.s = 1;
    this.r = 0;
    this.alpha = 0;
    this.vx = 0;
    this.vy = 0;
    this.lift = 0; // 0..1 while held: the panel rises a little towards you
    this.visible = false;
    this.mini = false; // minimised or closed, or on its way there
    this.closed = false; // closed: not in the stack either
    this.tiled = false; // sits in a split-view slot
    this.slot = null;
    this.full = false; // fills the screen
    this.shrink = 0; // 0..1 while a pinch-and-hold is sending it back
    this.keep = null; // where it lives on the free desk
    this.pop = null; // 0..1 while being pulled out of the stack
    this.holders = [];
    this.ref = null;
    this.anim = null;
    this.zones = {}; // name -> { start, drag(dx, dy, dt), end } for [data-zone] regions

    const el = (this.el = document.createElement('section'));
    el.className = 'panel' + (def.system ? ' system' : '');
    el.hidden = true;
    el.dataset.panel = def.id;
    el.innerHTML = `
      <i class="c tl"></i><i class="c tr"></i><i class="c bl"></i><i class="c br"></i>
      <header class="panel-head">
        <span class="code">${def.code}</span><h2>${def.title}</h2><span class="meta"></span>
      </header>
      <div class="panel-body"></div>`;
    this.body = el.querySelector('.panel-body');
    this.meta = el.querySelector('.meta');
    this.titleEl = el.querySelector('h2');
    ws.stage.appendChild(el);
    this.api = def.build(this, ws.env) || {};
  }

  home() {
    const { W, H, g } = this.ws;
    return {
      x: W / 2 + (this.def.home[0] - REF_W / 2) * g,
      y: H / 2 + (this.def.home[1] - REF_H / 2) * g,
      s: g,
      r: 0,
      alpha: 1,
      w: this.def.w,
      h: this.def.h,
    };
  }

  // Where it goes on the free desk: where it last was, at its own size.
  desk() {
    return { ...this.home(), ...this.keep, r: 0, alpha: 1 };
  }

  tween(to, dur, delay = 0, done, ease = 'out') {
    const from = {};
    for (const k of KEYS) from[k] = this[k];
    this.anim = { from, to: { ...from, ...to }, t: -delay, dur, done, ease: EASE[ease] };
  }

  apply() {
    if (this.w !== this.sw || this.h !== this.sh) {
      this.sw = this.w;
      this.sh = this.h;
      this.el.style.width = this.w + 'px';
      this.el.style.height = this.h + 'px';
    }
    // on the free desk a held panel rises; in the split view it shrinks so you can see where it will land
    const s = this.s * (1 + (this.tiled ? -0.14 : 0.03) * this.lift) * (1 - 0.05 * this.shrink);
    this.el.style.transform = `translate(${this.x - this.w / 2}px, ${this.y - this.h / 2}px) rotate(${this.r}rad) scale(${s})`;
    // while one panel fills the screen the others fade out behind it
    const ws = this.ws;
    const dim = ws.fullK && ws.fullLast !== this ? 1 - ws.fullK : 1;
    this.el.style.opacity = this.alpha * (this.tiled ? 1 - 0.2 * this.lift : 1) * dim;
  }
}

export class Workspace {
  constructor(stage, stack, launcherEl, env) {
    this.stage = stage;
    this.stack = stack;
    this.env = env;
    env.ws = this;
    this.gestures = env.gestures;
    this.panels = []; // the panels you can open
    this.all = []; // …plus the split view's picker
    this.byEl = new Map();
    this.z = 10;
    this.hovered = new Set();
    this.hot = new Set();
    this.dropping = new Set();
    this.nearEdges = new Set();
    this.focus = null; // the panel a hand last rested on
    this.split = null; // { left, right: [], picking } while the split view is on
    this.splitDirty = false;
    this.full = null; // { p } while one panel fills the screen
    this.fullK = 0; // 0..1 how far the others have faded
    this.fullLast = null;
    this.fullQuiet = 0; // no flipping in or out of full screen before this time
    this.readying = new Set();
    this.onEvent = () => {};
    this.launchOrder = [];
    this.launcher = new Launcher(this, launcherEl);
    this.edges = Object.fromEntries(['left', 'right', 'down', 'up'].map((e) => [e, document.querySelector(`#edges .${e}`)]));
    this.measure();
    this.picker = new Panel(this, pickerDef);
    this.all.push(this.picker);
    this.byEl.set(this.picker.el, this.picker);
    addEventListener('resize', () => this.resize());
    addEventListener('wheel', (e) => this.onWheel(e), { passive: false });
    // mouse: double-click a panel's title bar to minimise it
    stage.addEventListener('dblclick', (e) => {
      const p = this.byEl.get(e.target.closest('.panel'));
      if (p && e.target.closest('.panel-head')) this.minimise(p, 'dblclick');
    });
  }

  measure() {
    this.W = innerWidth;
    this.H = innerHeight;
    this.g = clamp(Math.min(this.W / REF_W, this.H / REF_H), 0.4, 1.8);
    document.documentElement.style.setProperty('--g', this.g);
  }

  resize() {
    const { W, H, g } = this;
    this.measure();
    for (const p of this.all) {
      p.x *= this.W / W;
      p.y *= this.H / H;
      p.s *= this.g / g;
      if (p.keep) (p.keep.x *= this.W / W), (p.keep.y *= this.H / H), (p.keep.s *= this.g / g);
      if (p.anim && !p.mini && !this.split) (p.anim = null), Object.assign(p, p.home());
      p.apply();
    }
    if (this.split) this.arrange(0.01);
    if (this.full) this.full.p.tween(this.fullTo(), 0.01);
  }

  add(def) {
    const p = new Panel(this, def);
    this.panels.push(p);
    this.all.push(p);
    this.byEl.set(p.el, p);
    return p;
  }

  byId(id) {
    return this.panels.find((p) => p.id === id);
  }

  front(p) {
    p.el.style.zIndex = ++this.z;
  }

  isOpen(p) {
    return p.visible && !p.mini;
  }

  setFocus(p) {
    if (p?.def.system || this.focus === p) return;
    this.focus?.el.classList.remove('focus');
    this.focus = p || null;
    p?.el.classList.add('focus');
  }

  // ── the stack (top-left) ─────────────────────────────────────────────

  chipOf(p) {
    return this.stack.querySelector(`[data-chip="${p.id}"]`);
  }

  chipFor(p, ghost) {
    let chip = this.chipOf(p);
    if (chip) return chip;
    chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'chip' + (ghost ? ' ghost' : '');
    chip.dataset.chip = p.id;
    chip.innerHTML = `<span class="code">${p.def.code}</span><b>${p.def.title}</b>`;
    this.stack.appendChild(chip);
    return chip;
  }

  // Take a panel off the desk: out of any hand, out of its split slot.
  leave(p) {
    for (const h of p.holders) (h.grab = null), (h.press = null);
    p.holders = [];
    p.pop = null;
    p.vx = p.vy = 0;
    p.el.classList.remove('held', 'hover', 'drop');
    p.el.classList.add('going');
    const wasFull = p.full; // then its desk place was saved when it went full screen
    if (wasFull) this.dropFull();
    if (p.tiled) this.untile(p);
    else if (!wasFull) p.keep = { x: p.x, y: p.y, s: p.s };
    p.mini = true;
    if (this.focus === p) this.setFocus(null);
  }

  gone(p) {
    p.visible = false;
    p.el.hidden = true;
    p.el.classList.remove('going');
    p.w = p.def.w;
    p.h = p.def.h;
  }

  // Shrink the panel and float it up to its place in the stack.
  minimise(p, why = '') {
    if (!this.isOpen(p) || p.def.system) return false;
    this.leave(p);
    const chip = this.chipFor(p, true);
    const b = chip.getBoundingClientRect();
    p.tween(
      { x: b.left + b.width / 2, y: b.top + b.height / 2, s: b.width / p.w, r: 0, alpha: 0.1 },
      0.55,
      0,
      () => {
        this.gone(p);
        chip.classList.remove('ghost');
      },
      'inout',
    );
    sfx.fling();
    log('minimise', { panel: p.id, why });
    return true;
  }

  // Drop the panel off the bottom of the screen. It is not kept in the stack;
  // the panel menu (two fingers up) brings it back.
  close(p, why = '') {
    if (!this.isOpen(p) || p.def.system) return false;
    this.leave(p);
    p.closed = true;
    p.tween({ y: this.H + (p.h * p.s) / 2 + 40, alpha: 0.2 }, 0.4, 0, () => this.gone(p), 'in');
    sfx.close();
    log('close', { panel: p.id, why });
    return true;
  }

  // Make a hidden panel visible again, starting from its chip (or from below, if it was closed).
  appear(p) {
    const chip = this.chipOf(p);
    if (!p.visible) {
      let from = { x: p.keep?.x ?? this.W / 2, y: this.H + 60 * this.g, s: this.g * 0.6 };
      if (chip) {
        const b = chip.getBoundingClientRect();
        from = { x: b.left + b.width / 2, y: b.top + b.height / 2, s: this.g * 0.2 };
      }
      Object.assign(p, from, { r: 0, alpha: 0, w: p.def.w, h: p.def.h });
    }
    chip?.remove();
    p.mini = false;
    p.closed = false;
    p.visible = true;
    p.vx = p.vy = 0;
    p.el.hidden = false;
    p.el.classList.remove('going');
    p.apply();
    this.front(p);
  }

  // Bring a panel back onto the desk. `to` overrides where it lands.
  restore(p, { to, delay = 0, quiet = false } = {}) {
    if (this.isOpen(p)) return;
    if (this.split) return this.tileIn(p);
    this.appear(p);
    p.tween({ ...p.desk(), ...to }, 0.5, delay);
    if (!quiet) sfx.summon();
  }

  // Where a panel centred on `at` has to sit to be fully on screen.
  fit(p, at, s = p.keep?.s || this.g) {
    const hw = (p.def.w * s) / 2 + 12;
    const hh = (p.def.h * s) / 2 + 12;
    return {
      x: hw * 2 > this.W ? this.W / 2 : clamp(at.x, hw, this.W - hw),
      y: hh * 2 > this.H - 100 * this.g ? this.H / 2 + 40 * this.g : clamp(at.y, hh + 100 * this.g, this.H - hh),
      s,
    };
  }

  // Open (or bring forward) a panel by id; `at` = where to put it on the free desk.
  open(id, { at } = {}) {
    const p = this.byId(id);
    if (!p) return null;
    log('open', { panel: id, at: at ? [Math.round(at.x), Math.round(at.y)] : null, split: !!this.split });
    if (this.full) {
      // something is full screen: the panel you opened takes its place
      this.enterFull(p, 'open');
      return p;
    }
    if (this.split) {
      this.tileIn(p);
      this.setFocus(p);
      return p;
    }
    const to = at ? this.fit(p, at) : undefined;
    if (!this.isOpen(p)) this.restore(p, { to });
    else {
      this.front(p);
      if (to && !p.holders.length) p.tween({ ...to, r: 0, alpha: 1 }, 0.4);
      this.pulse(p);
    }
    this.setFocus(p);
    return p;
  }

  pulse(p) {
    p.el.classList.remove('pulse');
    void p.el.offsetWidth;
    p.el.classList.add('pulse');
  }

  intro() {
    let i = 0;
    for (const p of this.panels) {
      if (p.def.min) {
        p.mini = true;
        this.chipFor(p, false);
      } else this.restore(p, { delay: 0.15 + i * 0.09, quiet: i++ > 0 });
    }
  }

  // Back to the default desk: the main panels out at their places, the rest in the stack.
  tidy() {
    this.exitFull('tidy', true);
    if (this.split) this.exitSplit(true);
    let i = 0;
    for (const p of this.panels) {
      if (p.holders.length) continue;
      if (!this.isOpen(p)) {
        if (!p.def.min) this.restore(p, { to: p.home(), delay: i++ * 0.05, quiet: true });
        else if (p.closed) (p.closed = false), this.chipFor(p, false);
        continue;
      }
      p.vx = p.vy = 0;
      p.r = wrap(p.r);
      p.tween(p.home(), 0.5, i++ * 0.05);
    }
    sfx.recall();
    this.onEvent('DESK RESET');
    log('tidy');
  }

  minimiseAll() {
    this.exitFull('all', true);
    if (this.split) this.exitSplit(true);
    let n = 0;
    for (const p of this.panels) if (this.minimise(p, 'all')) n++;
    if (n) this.onEvent('ALL MINIMISED');
  }

  // ── the overview (shrug) ─────────────────────────────────────────────

  // While it is up the deck is hidden and hands do nothing else.
  setOverview(on, why = 'shrug') {
    if (!!this.overviewOn === on) return;
    this.overviewOn = on;
    if (on) {
      for (const h of this.gestures.hands) {
        if (h.grab || h.press) this.pinchCancel(h);
        h.cancelled = h.on = h.over = null;
      }
      this.launcher.close('overview');
      this.env.overview.show();
      sfx.overview(true);
    } else {
      this.env.overview.hide();
      sfx.overview(false);
      this.quietUntil = (this.now || 0) + 600; // hands dropping after a shrug are not swipes
    }
    log('overview', { on, why });
  }

  // ── swiping off the screen ───────────────────────────────────────────

  // The one panel on the screen, if there is exactly one (and it is not full screen yet).
  solo() {
    if (this.full) return null;
    const open = this.all.filter((q) => this.isOpen(q));
    return open.length === 1 && !open[0].def.system ? open[0] : null;
  }

  // edge: 'left' minimises the panel, 'up' closes it, 'right' opens the split
  // view with it (or, in the split view, makes room for one more). 'down' closes
  // nothing: when one panel is alone on the screen, it makes that one full screen.
  swipe(edge, p, why = 'swipe') {
    if (edge === 'down' && !(p = this.solo())) return;
    const el = this.edges[edge];
    if (el) {
      el.classList.remove('fire');
      void el.offsetWidth;
      el.classList.add('fire');
    }
    if (edge === 'right') {
      const keep = this.full && this.full.p === p && !p.tiled ? p.keep : null;
      this.exitFull('split', true);
      this.splitWith(p);
      if (keep) p.keep = keep; // its desk place, not the full-screen one
      return;
    }
    if (edge === 'down') return this.enterFull(p, why === 'swipe' ? 'swipe-down' : why);
    if (!p || !this.isOpen(p)) return;
    if (p.def.system) return this.cancelPicker();
    if (edge === 'left' ? this.minimise(p, why) : this.close(p, why)) this.onEvent(`${EDGE_WORD[edge]} · ${p.def.title}`);
  }

  onEdge(ev, now) {
    const h = ev.hand;
    if (this.launcher.owner === h) this.launcher.close('edge');
    // what the hand is holding: a panel, or one of its dials
    const held = (h.grab?.type === 'move' || h.grab?.type === 'zone' || h.grab?.type === 'hold') && this.isOpen(h.grab.panel) ? h.grab.panel : null;
    let p = held;
    // a hand lost in the middle of the screen has to have been on the panel just now
    if (!p && h.on && now - h.on.t < (ev.far ? CONFIG.onFarMs : CONFIG.onMs) && this.isOpen(h.on.p)) p = h.on.p;
    if (ev.edge === 'down') p = this.solo(); // the panel it will act on, for the log
    log('edge', { hand: h.id, side: h.side, edge: ev.edge, speed: ev.speed, off: ev.off, far: ev.far, ms: ev.ms, x: Math.round(ev.x), y: Math.round(ev.y), panel: p?.id || null, held: !!held });
    if (h.grab) {
      // the hand left with something in it: let go first
      // (a dial dragged along by the swipe goes back to where it was)
      const g = this.release(h);
      if (g?.type === 'zone') (g.zone.cancel || g.zone.end)?.(h);
      h.press = null;
      if (this.split) this.splitDirty = true;
    }
    // the split view can start from the panel you last rested on, if the hand was on none
    // (not for a hand lost further in: that has to have been on a panel)
    if (ev.edge === 'right' && (ev.off || ev.depth <= this.W * CONFIG.edgeFocusX) && (!p || p.def.system) && this.focus && this.isOpen(this.focus)) p = this.focus;
    this.swipe(ev.edge, p);
  }

  // ── full screen ──────────────────────────────────────────────────────

  // Everything under the top bar, down to the hint line.
  fullTo() {
    const g = this.g;
    const m = 14 * g;
    const top = 62;
    const w = this.W - 2 * m;
    const h = this.H - top - 30;
    const sc = g * clamp(h / (520 * g), 1, 1.6); // show the content larger
    return { x: m + w / 2, y: top + h / 2, s: sc, w: w / sc, h: h / sc, r: 0, alpha: 1 };
  }

  // Blow a panel up to fill the screen; the others fade out and wait.
  enterFull(p, why = '') {
    if (!p || p.def.system) return;
    if (this.full?.p === p) return this.pulse(p);
    this.exitFull('switch', true);
    for (const h of p.holders) (h.grab = null), (h.press = null);
    p.holders = [];
    p.pop = null;
    p.el.classList.remove('held');
    if (!this.isOpen(p)) this.appear(p);
    else if (!p.tiled && !p.anim) p.keep = { x: p.x, y: p.y, s: p.s };
    p.full = true;
    p.vx = p.vy = 0;
    p.r = wrap(p.r);
    p.el.classList.add('full');
    this.front(p);
    p.tween(this.fullTo(), 0.42, 0, null, 'inout');
    this.full = { p };
    this.fullLast = p;
    this.fullQuiet = (this.now || 0) + CONFIG.fullQuiet;
    this.stage.classList.add('full-on');
    document.body.classList.add('full-on');
    this.setFocus(p);
    sfx.expand();
    this.onEvent(`FULL SCREEN · ${p.def.title}`);
    log('full', { panel: p.id, why });
  }

  // Forget the full-screen state without moving anything.
  dropFull() {
    const p = this.full?.p;
    if (!p) return null;
    this.full = null;
    this.fullQuiet = (this.now || 0) + CONFIG.fullQuiet;
    p.full = false;
    p.shrink = 0;
    p.el.classList.remove('full');
    this.stage.classList.remove('full-on');
    document.body.classList.remove('full-on');
    return p;
  }

  // Back to the dashboard: the panel returns to its place, the others reappear.
  exitFull(why = '', quiet = false) {
    const p = this.dropFull();
    if (!p) return;
    if (this.isOpen(p)) {
      const s = this.split;
      if (!s) p.tween(p.desk(), 0.42, 0, null, 'inout');
      else if (s.left === p || s.right.includes(p)) this.splitDirty = true;
      else this.tileIn(p);
    }
    if (!quiet) {
      sfx.collapse();
      this.onEvent('DASHBOARD');
    }
    log('full.exit', { panel: p.id, why });
  }

  // ── split view ───────────────────────────────────────────────────────

  splitWith(p) {
    if (this.split) return this.pushSplit();
    if (!p || p.def.system || !this.isOpen(p)) return this.onEvent('POINT AT A PANEL FIRST');
    for (const o of this.panels) if (o !== p) this.minimise(o, 'split');
    p.keep = { x: p.x, y: p.y, s: p.s };
    this.split = { left: null, right: [p], picking: true };
    this.splitDirty = true;
    this.setFocus(p);
    sfx.split();
    this.onEvent('SPLIT VIEW · PICK A PANEL TO ADD');
    log('split', { on: p.id });
  }

  // Swiping right again: everything moves to the right column, the left opens up for one more.
  pushSplit() {
    const s = this.split;
    if (s.picking) return this.onEvent('PICK A PANEL ON THE LEFT');
    if (s.left) s.right.push(s.left);
    s.left = null;
    while (s.right.length > 2) {
      // the right column holds two: the oldest goes to the stack
      const old = s.right[0];
      if (!this.minimise(old, 'split-full')) this.untile(old);
    }
    s.picking = true;
    this.splitDirty = true;
    sfx.split();
    this.onEvent('PICK A PANEL TO ADD');
    log('split.push', { right: s.right.map((p) => p.id) });
  }

  cancelPicker() {
    if (!this.split?.picking) return;
    this.split.picking = false;
    this.splitDirty = true;
    log('split.nopick');
  }

  // Put a panel into the split view: into the picker's place if it is up, else the next free slot.
  tileIn(p) {
    const s = this.split;
    if (!s || p.def.system) return;
    if (s.left === p || s.right.includes(p)) return this.pulse(p);
    if (s.picking) {
      s.left = p;
      s.picking = false;
    } else if (!s.left) s.left = p;
    else if (s.right.length < 2) s.right.push(p);
    else {
      const old = s.left;
      s.left = p; // the newcomer takes the big slot
      this.minimise(old, 'replaced');
    }
    this.splitDirty = true;
    sfx.pick();
    log('split.add', { panel: p.id });
  }

  untile(p) {
    const s = this.split;
    p.tiled = false;
    p.slot = null;
    if (!s) return;
    if (s.left === p) s.left = null;
    s.right = s.right.filter((q) => q !== p);
    this.splitDirty = true;
  }

  exitSplit(quiet = false) {
    const s = this.split;
    if (!s) return;
    this.split = null;
    for (const p of [s.left, ...s.right]) {
      if (!p) continue;
      p.tiled = false;
      p.slot = null;
      if (this.isOpen(p) && !p.holders.length) p.tween(p.desk(), 0.5);
    }
    this.hidePicker();
    this.modeChip?.remove();
    this.modeChip = null;
    if (!quiet) this.onEvent('FREE DESK');
    log('split.exit');
  }

  hidePicker() {
    const k = this.picker;
    if (!k.visible || k.mini) return;
    k.mini = true;
    k.tween({ x: k.x - 60 * this.g, alpha: 0 }, 0.22, 0, () => {
      k.visible = false;
      k.el.hidden = true;
      k.mini = false;
    });
  }

  // The part of the screen the split view fills: under the stack, above the hint line.
  area() {
    const g = this.g;
    const top = Math.max(108, this.stack.getBoundingClientRect().bottom + 8);
    const m = 14 * g;
    return { x: m, y: top, w: this.W - 2 * m, h: this.H - top - 30, gap: 12 * g };
  }

  slots() {
    const s = this.split;
    const a = this.area();
    const out = new Map();
    const lead = s.picking ? this.picker : s.left;
    const stackUp = (list, x, w) => {
      const n = list.length;
      const h = (a.h - a.gap * (n - 1)) / n;
      list.forEach((p, i) => out.set(p, { x, y: a.y + i * (h + a.gap), w, h }));
    };
    if (!lead) stackUp(s.right, a.x, a.w);
    else {
      const cw = (a.w - a.gap) / 2;
      out.set(lead, { x: a.x, y: a.y, w: cw, h: a.h });
      stackUp(s.right, a.x + cw + a.gap, cw);
    }
    return out;
  }

  // Send every panel of the split view to its slot, at the size that fills it.
  arrange(dur = 0.45) {
    const s = this.split;
    if (!s) return;
    if (!s.picking) {
      if (!s.right.length && s.left) (s.right = [s.left]), (s.left = null);
      if (!s.left && s.right.length >= 2) s.left = s.right.shift();
      if (!s.left && !s.right.length) return this.exitSplit();
    }
    if (!this.modeChip) {
      const c = (this.modeChip = document.createElement('button'));
      c.type = 'button';
      c.className = 'chip-mode';
      c.dataset.tap = '';
      c.dataset.name = 'exit split view';
      c.innerHTML = '<i></i>SPLIT VIEW<b>EXIT</b>';
      c.addEventListener('click', () => this.exitSplit());
      this.stack.prepend(c);
    }
    if (s.picking) {
      const tiled = new Set([s.left, ...s.right]);
      this.picker.api.fill(
        this.panels.filter((p) => !tiled.has(p)),
        (p) => {
          log('split.pick', { panel: p.id });
          this.tileIn(p);
          this.setFocus(p);
        },
      );
    } else this.hidePicker();

    const g = this.g;
    for (const [p, r] of this.slots()) {
      p.slot = r;
      const k = clamp(r.h / (560 * g), 1, 1.35); // tall slots show their content larger
      const sc = g * k;
      const to = { x: r.x + r.w / 2, y: r.y + r.h / 2, s: sc, w: r.w / sc, h: r.h / sc, r: 0, alpha: 1 };
      if (p === this.picker) {
        if (!p.visible || p.mini) {
          Object.assign(p, to, { x: to.x - 80 * g, alpha: 0 });
          p.visible = true;
          p.mini = false;
          p.el.hidden = false;
        }
      } else {
        if (!this.isOpen(p)) this.appear(p);
        p.tiled = true;
        if (p.holders.length || p.full) continue;
      }
      p.vx = p.vy = 0;
      p.tween(to, dur);
    }
  }

  // The panel (or the picker) whose split slot is under a point.
  slotAt(x, y, not) {
    if (!this.split) return null;
    for (const p of [this.picker, this.split.left, ...this.split.right]) {
      const r = p?.slot;
      if (!p || p === not || !r || !this.isOpen(p)) continue;
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return p;
    }
    return null;
  }

  // A panel was let go in the split view: swap it with the one it was dropped on.
  dropInSplit(p, hand, quick) {
    const s = this.split;
    const target = quick ? null : this.slotAt(hand.x, hand.y, p);
    const place = (q) => (s.left === q ? ['left'] : ['right', s.right.indexOf(q)]);
    const put = ([col, i], q) => (col === 'left' ? (s.left = q) : (s.right[i] = q));
    if (!p.tiled) {
      // pulled out of the stack: it takes the slot it was dropped on
      if (!target || target === this.picker) this.tileIn(p);
      else {
        put(place(target), p);
        this.minimise(target, 'replaced');
      }
    } else if (target === this.picker) {
      this.untile(p);
      s.left = p;
      s.picking = false;
    } else if (target) {
      const a = place(p);
      const b = place(target);
      put(a, target);
      put(b, p);
      log('split.swap', { a: p.id, b: target.id });
    }
    this.splitDirty = true;
  }

  // ── grabbing ─────────────────────────────────────────────────────────

  // Screen point → the panel's own coordinates (0,0 = its top-left corner).
  toLocal(p, x, y) {
    const c = Math.cos(-p.r);
    const s = Math.sin(-p.r);
    const dx = x - p.x;
    const dy = y - p.y;
    return { x: (dx * c - dy * s) / p.s + p.w / 2, y: (dx * s + dy * c) / p.s + p.h / 2 };
  }

  // The element a hand is aiming at. Buttons and rows are small targets for a
  // hand in the air, so a near miss still counts.
  pick(x, y) {
    const el = document.elementFromPoint(x, y);
    if (!el || el.closest('[data-tap],[data-zone],.chip')) return el;
    const r = 22 * this.g;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const near = document.elementFromPoint(x + Math.cos(a) * r, y + Math.sin(a) * r);
      if (near?.closest('[data-tap],[data-zone],.chip')) return near;
    }
    return el;
  }

  // The open panel under a point, or the nearest one within `margin` px.
  panelAt(x, y, margin = CONFIG.magnet * this.g) {
    const el = document.elementFromPoint(x, y);
    const direct = this.byEl.get(el?.closest('.panel'));
    if (direct) return this.isOpen(direct) ? direct : null;
    if (el?.closest('.chip,.chip-mode')) return null;
    let best = null;
    let bd = margin;
    for (const p of this.full ? [this.full.p] : this.all) {
      if (!this.isOpen(p)) continue;
      const l = this.toLocal(p, x, y);
      const d = Math.hypot(Math.max(-l.x, 0, l.x - p.w), Math.max(-l.y, 0, l.y - p.h)) * p.s;
      if (d < bd) (bd = d), (best = p);
    }
    return best;
  }

  rebase(p) {
    const [a, b] = p.holders;
    if (!b) p.ref = { ox: p.x - a.x, oy: p.y - a.y };
    else {
      const ang = Math.atan2(b.y - a.y, b.x - a.x);
      p.ref = {
        d: Math.max(Math.hypot(b.x - a.x, b.y - a.y), 40),
        last: ang,
        rot: 0,
        mx: (a.x + b.x) / 2,
        my: (a.y + b.y) / 2,
        x: p.x,
        y: p.y,
        s: p.s,
        r: p.r,
      };
    }
  }

  pinchStart(hand, now, x = hand.x, y = hand.y) {
    hand.cancelled = null;
    const el = this.pick(x, y);
    hand.press = { el, x, y, t: now, px: hand.px, py: hand.py };

    const chip = el?.closest?.('.chip');
    if (chip) return this.pull(this.byId(chip.dataset.chip), chip, hand, now, x, y);

    let panel = this.byEl.get(el?.closest?.('.panel'));
    let stretch = false;
    if (!panel) {
      // a button outside any panel (the split view's EXIT): just a tap
      if (el?.closest?.('[data-tap]')) return void (hand.grab = { type: 'tap' });
      // Pinching beside the panel the other hand holds stretches that panel.
      const held = this.split ? [] : this.panels.filter((p) => p.holders.length === 1 && p.holders[0] !== hand);
      if (held.length === 1) (panel = held[0]), (stretch = true);
      else panel = this.panelAt(x, y);
    }
    if (!panel || !this.isOpen(panel)) return;
    if (panel.def.system) return void (hand.grab = { type: 'tap', panel }); // the picker: taps only
    if (panel.holders.length >= (panel.tiled ? 1 : 2)) return; // split-view panels are moved, not stretched
    this.front(panel);
    this.setFocus(panel);
    const at = { hand: hand.id, src: hand.source, x: Math.round(x), y: Math.round(y), panel: panel.id };

    const zel = !stretch && el?.closest?.('[data-zone]');
    const zone = zel && panel.el.contains(zel) && panel.zones[zel.dataset.zone];
    if (zone && panel.holders.length === 0) {
      hand.grab = { type: 'zone', panel, zone, x, y, t: now };
      zone.start?.(hand, this.toLocal(panel, x, y));
      log('pinch', { ...at, zone: zel.dataset.zone });
      return;
    }

    if (panel.full) {
      // Full screen: nothing to move. Buttons still tap; a pinch anywhere else
      // sends the panel back to the dashboard when it is let go (or held a moment).
      hand.grab = { type: el?.closest?.('[data-tap]') ? 'tap' : 'hold', panel, hx: x, hy: y, t: now };
      log('pinch', { ...at, full: true });
      return;
    }

    panel.holders.push(hand);
    hand.grab = { type: 'move', panel, x0: panel.x, y0: panel.y, hx: x, hy: y, t: now, moved: stretch };
    panel.anim = null;
    panel.alpha = 1;
    panel.vx = panel.vy = 0;
    if (panel.pop != null) (panel.s = panel.popTo), (panel.pop = null);
    this.rebase(panel);
    if (panel.holders.length === 1) panel.ref = { ox: panel.x - x, oy: panel.y - y };
    panel.el.classList.add('held');
    sfx.grab();
    log('pinch', { ...at, hands: panel.holders.length, stretch });
  }

  // Pinch a chip in the stack: the panel grows out of it, already in your hand.
  pull(p, chip, hand, now, x, y) {
    if (!p || p.visible) return;
    const b = chip.getBoundingClientRect();
    chip.remove();
    const s = p.keep?.s || this.g;
    p.mini = false;
    p.closed = false;
    p.visible = true;
    p.anim = null;
    p.vx = p.vy = 0;
    p.el.hidden = false;
    Object.assign(p, { x: b.left + b.width / 2, y: b.top + b.height / 2, s: b.width / p.def.w, r: 0, alpha: 0.5, w: p.def.w, h: p.def.h });
    p.pop = 0;
    p.popFrom = p.s;
    p.popTo = s;
    p.popOff = { x: 0, y: (p.h * s) / 2 - 24 * s }; // you end up holding it by its title bar
    p.holders = [hand];
    p.ref = { ox: p.x - x, oy: p.y - y };
    hand.grab = { type: 'move', panel: p, pulled: true, hx: x, hy: y, t: now };
    p.el.classList.add('held');
    p.apply();
    this.front(p);
    this.setFocus(p);
    sfx.summon();
    log('pull', { hand: hand.id, src: hand.source, panel: p.id });
  }

  release(hand) {
    const g = hand.grab;
    hand.grab = null;
    if (g?.type !== 'move') return g;
    const p = g.panel;
    if (p.pop != null) {
      p.s = p.popTo;
      p.alpha = 1;
      p.pop = null;
    }
    p.holders = p.holders.filter((h) => h !== hand);
    if (p.holders.length) this.rebase(p);
    else {
      p.el.classList.remove('held');
      p.r = wrap(p.r);
    }
    return g;
  }

  pinchEnd(hand, now) {
    const press = hand.press;
    hand.press = null;
    if (!press) return void (hand.grab = null); // the pinch belonged to the menu, or ended in a swipe
    const g = this.g;
    const cam = hand.source === 'cam';
    // The tracker often drops a hand just as it lets go, so many pinches "end"
    // only when the hand has been missing for a while. Time those by how long the
    // pinch was actually watched, and don't trust one that was barely seen at all.
    const lost = cam && now - hand.lastSeen > 200;
    const seen = cam ? Math.max(0, (hand.pinchSeen || press.t) - press.t) : now - press.t;
    const held = lost ? seen : now - press.t;
    const real = !cam || seen >= CONFIG.placeSeenMs || (hand.pinchFrames >= 2 && seen >= CONFIG.placeSeenSlow); // (one garbled camera frame is not a pinch)
    // (measured at the palm: the fingertips move when they open, the palm doesn't)
    const drift = Math.hypot(hand.px - press.px, hand.py - press.py);
    const quick = (real || !lost) && held < CONFIG.tapMs && drift < CONFIG.tapSlop * g;
    if (!hand.grab) log('miss', { hand: hand.id, src: hand.source, x: Math.round(press.x), y: Math.round(press.y), ms: Math.round(now - press.t) });

    const grab = this.release(hand);
    // a dial that was pinched and let go without being turned counts as pinching its panel
    const idle = grab?.type === 'zone' && !!grab.zone.end && grab.zone.end(hand) === false;
    // A button is pressed by a pinch let go where it started. With a camera that
    // may take a while (his pinches last 0.4–1 s), so only a drag or a long hold cancels it.
    const pressed = cam ? real && !grab?.moved && held < CONFIG.tapMaxMs && drift < CONFIG.tapSlopCam * g : quick;
    const target = pressed ? press.el?.closest?.('[data-tap]') : null;
    const tapped = !!target?.isConnected;
    // let go where it was picked up, without a drag in between
    const inPlace = cam ? !grab?.moved && drift <= CONFIG.placeSlop * g : quick;
    const flip = cam && real && inPlace && !tapped && now >= this.fullQuiet;

    if (grab?.type === 'move' && !grab.panel.holders.length) {
      const p = grab.panel;
      if (inPlace && !grab.pulled) (p.x = grab.x0), (p.y = grab.y0); // it never really moved: put it back exactly
      if (this.split) this.dropInSplit(p, hand, quick || inPlace);
      else if (grab.pulled && (quick || inPlace)) {
        // a tab pinched and let go where it was: the panel goes back to its place on the desk
        if (flip && !quick) {
          const d = p.desk();
          (p.x = d.x), (p.y = d.y), (p.s = d.s);
        } else p.tween(p.desk(), 0.45);
      } else if (!inPlace) {
        // let it glide a little, never fly away
        const k = 0.4 * Math.min(1, 1200 / Math.max(hand.speed, 1));
        p.vx = hand.vx * k;
        p.vy = hand.vy * k;
      }
      sfx.release();
      log('drop', { panel: p.id, x: Math.round(p.x), y: Math.round(p.y), s: +p.s.toFixed(2), ms: Math.round(now - grab.t), seen: Math.round(seen), drift: Math.round(drift), tap: quick, place: inPlace, lost, split: !!this.split });
      // Pinched and let go in place: this is the panel you want. A quick pinch on
      // a tab in the stack just puts the panel back on the desk, as before.
      if (flip && !(grab.pulled && quick)) this.enterFull(p, lost ? 'pinch-lost' : 'pinch');
    } else if (grab?.type === 'hold' && grab.panel.full && flip) {
      this.exitFull(lost ? 'pinch-lost' : 'pinch');
    } else if (idle && flip && !grab.panel.full && this.isOpen(grab.panel)) {
      this.enterFull(grab.panel, 'pinch-dial');
    }

    const button = press.el?.closest?.('[data-tap]');
    if (tapped) {
      if (hand.source !== 'mouse') target.click(); // the mouse already clicks natively
      sfx.tap();
      // show the press landed, even when it changes nothing (the game that is already picked)
      target.classList.remove('tapped');
      void target.offsetWidth;
      target.classList.add('tapped');
      setTimeout(() => target.classList.remove('tapped'), 450);
      log('tap', { hand: hand.id, src: hand.source, on: (target.dataset.name || target.textContent || '').trim().slice(0, 40), panel: target.closest('.panel')?.dataset.panel, ms: Math.round(held) });
    } else if (cam && button) {
      // a pinch that began on a button and did not press it: say why, for the session log
      const why = !real ? 'glimpse' : grab?.moved ? 'dragged' : held >= CONFIG.tapMaxMs ? 'long' : drift >= CONFIG.tapSlopCam * g ? 'drift' : 'gone';
      log('tap.miss', { hand: hand.id, on: (button.dataset.name || button.textContent || '').trim().slice(0, 40), panel: button.closest('.panel')?.dataset.panel, why, ms: Math.round(held), drift: Math.round(drift), lost });
    }
  }

  // The pinch turned out to be a hand closing into a fist: undo what it grabbed.
  pinchCancel(hand) {
    hand.press = null;
    const grab = this.release(hand);
    if (grab?.type === 'zone') (grab.zone.cancel || grab.zone.end)?.(hand);
    if (grab?.type === 'move') {
      const p = grab.panel;
      if (!grab.pulled && !p.holders.length) (p.x = grab.x0), (p.y = grab.y0);
      hand.cancelled = p;
      if (this.split) this.splitDirty = true;
    }
  }

  onFist(ev) {
    const hand = ev.hand;
    if (this.launcher.owner === hand) return this.launcher.close('fist');
    const p = hand.cancelled || this.panelAt(ev.x, ev.y, 30 * this.g);
    hand.cancelled = null;
    log('fist', { hand: hand.id, x: Math.round(ev.x), y: Math.round(ev.y), panel: p?.id || null });
    if (p?.def.system) return this.cancelPicker();
    if (p && !p.holders.length) this.minimise(p, 'fist');
  }

  onWheel(e) {
    const p = this.byEl.get(e.target.closest?.('.panel'));
    if (!p || !this.isOpen(p)) return;
    e.preventDefault();
    if (p.tiled || p.def.system) return; // split-view panels fill their slot
    if (e.altKey) p.r = wrap(p.r - e.deltaY * 0.0012);
    else p.s = clamp(p.s * Math.exp(-e.deltaY * 0.0012), this.g * CONFIG.minScale, this.g * CONFIG.maxScale);
  }

  // ── per frame ────────────────────────────────────────────────────────

  update(dt, now) {
    this.now = now;
    for (const ev of this.gestures.drain()) {
      const h = ev.hand;
      if (ev.type === 'shrug') this.setOverview(true);
      else if (ev.type === 'shrugend') this.setOverview(false);
      if (ev.type.startsWith('shrug')) continue;
      if (this.overviewOn && (ev.type === 'pinchstart' || ev.type === 'fist' || ev.type === 'menu' || ev.type === 'edge')) continue;
      if (ev.type === 'edge' && now < (this.quietUntil || 0)) continue;
      if (ev.type === 'pinchstart') {
        if (this.launcher.owner === h) this.launcher.pinch();
        else this.pinchStart(h, now, ev.x, ev.y);
      } else if (ev.type === 'pinchend') this.pinchEnd(h, now);
      else if (ev.type === 'pinchcancel') this.pinchCancel(h);
      else if (ev.type === 'fist') this.onFist(ev);
      else if (ev.type === 'edge') this.onEdge(ev, now);
      else if (ev.type === 'menu') {
        if (!h.grab) this.launcher.open(h, now);
      } else if (ev.type === 'found') log('hand+', { hand: h.id, side: h.side });
      else if (ev.type === 'lost') {
        log('hand-', { hand: h.id, side: h.side, ms: Math.round(now - h.born) });
        if (this.launcher.owner === h) this.launcher.close('lost');
      }
    }
    this.launcher.update(now);
    const fk = this.full ? 1 : 0;
    this.fullK += (fk - this.fullK) * (1 - Math.exp(-dt * 12));
    if (Math.abs(fk - this.fullK) < 0.004) this.fullK = fk;
    if (!this.full && !this.fullK) this.fullLast = null;
    if (this.full) this.full.p.shrink = 0;
    if (this.split && this.splitDirty) {
      this.splitDirty = false;
      this.arrange();
    }

    const hovered = new Set();
    const hot = new Set();
    const dropping = new Set();
    const near = new Set();
    const ready = new Set();
    const { W, H, g } = this;
    for (const h of this.gestures.hands) {
      if (this.overviewOn) {
        h.on = h.over = null;
        continue;
      }
      // what it held was closed or minimised by the other hand: let go
      if (h.grab?.panel && !this.isOpen(h.grab.panel)) {
        if (h.grab.type === 'zone') (h.grab.zone.cancel || h.grab.zone.end)?.(h);
        h.grab = null;
        h.press = null;
      }
      const grab = h.grab;
      const live = h.source !== 'cam' || now - h.lastSeen <= 150;
      if (grab?.type === 'zone') {
        // Hand motion in the panel's own (unrotated, unscaled) space.
        const dx = h.x - grab.x;
        const dy = h.y - grab.y;
        grab.x = h.x;
        grab.y = h.y;
        const c = Math.cos(-grab.panel.r);
        const s = Math.sin(-grab.panel.r);
        grab.zone.drag?.((dx * c - dy * s) / grab.panel.s, (dx * s + dy * c) / grab.panel.s, dt, h);
      }
      let on = null; // the panel this hand is on, for the off-screen swipes
      if (grab && (grab.type === 'move' || grab.type === 'hold')) {
        // Dragging the hand away, or bringing in the second one, makes it a move or
        // a resize. (A single wild frame from the tracker does not.)
        if (!grab.moved) {
          if (grab.panel.holders.length > 1) grab.moved = true;
          else if (h.press && Math.hypot(h.px - h.press.px, h.py - h.press.py) > CONFIG.placeSlop * g) {
            grab.awayT ??= now;
            if (now - grab.awayT > 120) grab.moved = true;
          } else grab.awayT = null;
        }
        if (h.source === 'cam' && !grab.moved) {
          const p = grab.panel;
          const onButton = h.press?.el?.closest?.('[data-tap]') && now - grab.t < CONFIG.tapMaxMs;
          if (grab.type === 'move') {
            // still in place: letting go now makes it the main panel, and it says so
            if (!onButton && now - grab.t >= CONFIG.placeCueMs && now >= this.fullQuiet && !(grab.pulled && now - grab.t < CONFIG.tapMs)) {
              ready.add(p.el);
              if (!grab.cued) (grab.cued = true), sfx.ready();
            }
          } else if (p.full && now >= this.fullQuiet) {
            // count only the time the pinch was actually watched
            p.shrink = clamp((Math.min(now, h.lastSeen + 100) - grab.t) / CONFIG.fullHold, 0, 1);
            if (p.shrink >= 1) {
              h.grab = null;
              h.press = null; // the rest of this pinch does nothing
              this.exitFull('hold');
              continue;
            }
          }
        }
      }
      if (grab) {
        // the button under a pinch stays lit for as long as letting go would press it
        const btn = h.press?.el?.closest?.('[data-tap]');
        if (btn && !grab.moved && (h.source !== 'cam' || now - h.press.t < CONFIG.tapMaxMs)) hot.add(btn);
        if (grab.panel) hovered.add(grab.panel.el);
        if (grab.type === 'hold') on = grab.panel;
        if (grab.type === 'move') {
          on = grab.panel;
          const t = this.split && this.slotAt(h.x, h.y, grab.panel);
          if (t) dropping.add(t.el);
        }
      } else if (this.launcher.owner !== h && live) {
        const el = this.pick(h.x, h.y);
        const target = el?.closest?.('[data-tap],[data-zone],.chip');
        if (target) hot.add(target);
        // light up the panel a pinch would grab, including a near miss
        const p = this.byEl.get(el?.closest?.('.panel')) || (target ? null : this.panelAt(h.x, h.y));
        if (p && this.isOpen(p)) {
          hovered.add(p.el);
          // resting on it (not just passing over) makes it this hand's panel
          if (h.source === 'mouse' || h.speed < CONFIG.focusSpeed * g) {
            if (h.over !== p) (h.over = p), (h.overT = now);
            if (now - h.overT >= CONFIG.focusMs) on = p;
          }
        } else h.over = null;
      }
      if (on) {
        h.on = { p: on, t: now };
        this.setFocus(on);
      }
      // show what the nearby screen edge would do
      if (h.source === 'cam' && live) {
        if (h.on && now - h.on.t < CONFIG.onMs && this.isOpen(h.on.p)) {
          if (h.x < W * 0.13) near.add(this.edges.left);
          else if (h.x > W * 0.87) near.add(this.edges.right);
          if (h.y < H * 0.24) near.add(this.edges.up);
        }
        if (h.y > H * 0.84 && this.solo()) near.add(this.edges.down);
      }
    }
    near.delete(null);
    near.delete(undefined);
    this.swapClass('hovered', hovered, 'hover');
    this.swapClass('hot', hot, 'hot');
    this.swapClass('dropping', dropping, 'drop');
    this.swapClass('nearEdges', near, 'near');
    this.swapClass('readying', ready, 'spread-ready');

    for (const p of this.all) this.step(p, dt, now);
  }

  swapClass(key, next, cls) {
    for (const el of this[key]) if (!next.has(el)) el.classList.remove(cls);
    for (const el of next) if (!this[key].has(el)) el.classList.add(cls);
    this[key] = next;
  }

  step(p, dt, now) {
    if (!p.visible) return;
    const { W, H, g } = this;
    p.lift += ((p.holders.length ? 1 : 0) - p.lift) * (1 - Math.exp(-dt * 14));

    if (p.holders.length === 1) {
      const a = p.holders[0];
      if (p.pop != null) {
        p.pop = Math.min(1, p.pop + dt / 0.26);
        const e = EASE.out(p.pop);
        p.s = lerp(p.popFrom, p.popTo, e);
        p.alpha = lerp(0.5, 1, e);
        p.x = a.x + lerp(p.ref.ox, p.popOff.x, e);
        p.y = a.y + lerp(p.ref.oy, p.popOff.y, e);
        if (p.pop >= 1) (p.pop = null), (p.ref = { ox: p.popOff.x, oy: p.popOff.y });
      } else {
        p.x = a.x + p.ref.ox;
        p.y = a.y + p.ref.oy;
      }
    } else if (p.holders.length === 2) {
      const [a, b] = p.holders;
      const f = p.ref;
      const ang = Math.atan2(b.y - a.y, b.x - a.x);
      f.rot += wrap(ang - f.last);
      f.last = ang;
      // stay level while resizing; only a deliberate twist turns the panel
      const rot = Math.abs(f.rot) < ROT_DEAD ? 0 : f.rot - Math.sign(f.rot) * ROT_DEAD;
      const d = Math.max(Math.hypot(b.x - a.x, b.y - a.y), 40);
      const s = clamp((f.s * d) / f.d, g * CONFIG.minScale, g * CONFIG.maxScale);
      const k = s / f.s;
      const cos = Math.cos(rot);
      const sin = Math.sin(rot);
      const ox = (f.x - f.mx) * k;
      const oy = (f.y - f.my) * k;
      p.x = (a.x + b.x) / 2 + ox * cos - oy * sin;
      p.y = (a.y + b.y) / 2 + ox * sin + oy * cos;
      p.s = s;
      p.r = f.r + rot;
    } else if (p.anim) {
      const a = p.anim;
      a.t += dt;
      if (a.t >= 0) {
        const u = Math.min(a.t / a.dur, 1);
        const e = a.ease(u);
        for (const k of KEYS) p[k] = a.from[k] + (a.to[k] - a.from[k]) * e;
        if (u >= 1) {
          p.anim = null;
          a.done?.();
          if (!p.visible) return;
        }
      }
    } else if (!p.tiled && !p.def.system && !p.full) {
      // Glide to a stop, stay reachable, and settle level if nearly level.
      const f = Math.exp(-dt * 5);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= f;
      p.vy *= f;
      const padX = Math.min((p.w * p.s) / 2, 150 * g);
      const padY = Math.min((p.h * p.s) / 2, 110 * g);
      const k = 1 - Math.exp(-dt * 9);
      p.x += (clamp(p.x, padX, W - padX) - p.x) * k;
      p.y += (clamp(p.y, padY + 40 * g, H - padY) - p.y) * k;
      if (Math.abs(p.r) < 0.14) p.r *= Math.exp(-dt * 10);
    }

    p.apply();
    p.api.tick?.(dt, now);
  }
}
