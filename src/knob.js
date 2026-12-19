import { CONFIG } from './config.js';
import { sfx } from './sfx.js';
import { log } from './log.js';

// A big dial. Pinch anywhere on it and slide your hand: right or up turns it up,
// left or down turns it down. A slow hand makes fine steps, a fast one big jumps.
// (Same with the mouse: drag.) The value follows live; `commit` runs on release.
const SWEEP = 270; // degrees of travel
const R = 62;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

const arc = (from, to) => {
  // angles in degrees, 0 = straight up, clockwise
  const p = (deg) => {
    const r = ((deg - 90) * Math.PI) / 180;
    return `${(80 + R * Math.cos(r)).toFixed(2)} ${(80 + R * Math.sin(r)).toFixed(2)}`;
  };
  return `M ${p(from)} A ${R} ${R} 0 ${to - from > 180 ? 1 : 0} 1 ${p(to)}`;
};
const TICKS = Array.from({ length: 28 }, (_, i) => {
  const deg = -135 + (i / 27) * SWEEP;
  return `<line class="tick" x1="80" y1="6" x2="80" y2="${i % 9 === 0 ? 15 : 11}" transform="rotate(${deg.toFixed(1)} 80 80)"/>`;
}).join('');

// def: { id, label, unit, min, max, step }.  io: { get(), set(v), commit?(v, from), format(v) }
export function makeKnob(panel, def, io) {
  const zone = 'knob-' + def.id;
  const el = document.createElement('div');
  el.className = 'knob';
  el.dataset.zone = zone;
  el.innerHTML = `
    <div class="dial"><svg viewBox="0 0 160 160" aria-hidden="true">
      ${TICKS}
      <path class="track" d="${arc(-135, 135)}"/>
      <path class="fill"/>
      <g class="cap"><circle cx="80" cy="80" r="46"/><line x1="80" y1="38" x2="80" y2="52"/></g>
    </svg>
    <div class="val"><b></b><span>${def.unit || ''}</span></div></div>
    <div class="lbl">${def.label}</div>`;

  const fill = el.querySelector('.fill');
  const cap = el.querySelector('.cap');
  const val = el.querySelector('.val b');
  const steps = Math.round((def.max - def.min) / def.step);
  let value = def.min;
  let from = value;
  let pos = 0; // continuous position in steps
  let busy = false;

  const show = () => {
    const deg = -135 + ((value - def.min) / (def.max - def.min)) * SWEEP;
    cap.setAttribute('transform', `rotate(${deg.toFixed(1)} 80 80)`);
    fill.setAttribute('d', deg > -134.5 ? arc(-135, deg) : '');
    val.textContent = io.format(value);
  };
  const done = () => {
    busy = false;
    el.classList.remove('turning');
  };

  panel.zones[zone] = {
    start() {
      busy = true;
      value = from = clamp(io.get(), def.min, def.max);
      pos = (value - def.min) / def.step;
      el.classList.add('turning');
    },
    drag(dx, dy, dt) {
      const speed = dt > 0 ? Math.hypot(dx, dy) / dt : 0;
      const gain = clamp(speed / 320, 0.4, 1.6);
      pos = clamp(pos + ((dx - dy) / CONFIG.knobTravel) * steps * gain, 0, steps);
      // a little slack before the value changes, so a trembling hand can't make it flicker
      if (Math.abs(pos - (value - def.min) / def.step) < 0.62) return;
      value = def.min + Math.round(pos) * def.step;
      show();
      sfx.tick((value - def.min) / (def.max - def.min));
      io.set(value);
    },
    // returns false when the dial was pinched but never turned
    end() {
      done();
      if (value === from) return false;
      sfx.set();
      log('knob', { panel: panel.id, id: def.id, from, to: value });
      io.commit?.(value, from);
    },
    cancel() {
      done();
      if (value !== from) io.set((value = from));
      show();
    },
  };

  return {
    el,
    refresh() {
      if (busy) return;
      value = clamp(io.get(), def.min, def.max);
      show();
    },
  };
}
