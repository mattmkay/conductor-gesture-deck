// Small helpers shared by the panels.
import { agency, STUDIO_KNOBS, fmt } from '../agency.js';
import { makeKnob } from '../knob.js';

export const node = (tag, cls, text) => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text != null) el.textContent = text;
  return el;
};

// A button a quick pinch can press. Stops the tap from also toggling its row.
export const button = (label, cls, onTap) => {
  const b = node('button', 'act ' + (cls || ''), label);
  b.type = 'button';
  b.dataset.tap = '';
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    onTap(b);
  });
  return b;
};

export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// One of the studio-wide dials, for any panel that wants it next to its graph.
export function studioKnob(panel, env, id) {
  const def = STUDIO_KNOBS.find((k) => k.id === id);
  return makeKnob(panel, def, {
    get: () => agency.knobs[id],
    set: (v) => agency.setKnob(id, v),
    commit: (v) => env.toast(`${def.label} · ${fmt.knob(def, v)}`),
    format: (v) => fmt.knob(def, v),
  });
}

// Open one game on the GAME TUNER.
export function openGame(env, id) {
  agency.select(id);
  env.ws.open('tuner');
}
