// Small helpers shared by the panels.
import { studio, STUDIO_KNOBS, fmt } from '../studio.js';
import { makeKnob } from '../knob.js';
import { sfx } from '../sfx.js';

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

// A game's name in its own colour, for captions.
export const tag = (g) => `<em class="gname" style="--gc:${g.color}">${esc(g.name.toUpperCase())}</em>`;

// One of the studio-wide dials, for any panel that wants it next to its graph.
export function studioKnob(panel, env, id) {
  const def = STUDIO_KNOBS.find((k) => k.id === id);
  return makeKnob(panel, def, {
    get: () => studio.knobs[id],
    set: (v) => studio.setKnob(id, v),
    commit: (v) => env.toast(`${def.label} · ${fmt.knob(def, v)}`),
    format: (v) => fmt.knob(def, v),
  });
}

// A dial that belongs to whichever game the deck is on.
export function gameKnob(panel, env, def, get = (g) => g.tune[def.id]) {
  const game = () => studio.current();
  return makeKnob(panel, def, {
    get: () => get(game()),
    set: (v) => studio.setTune(game(), def.id, v),
    commit: (v) => env.toast(`${game().name.toUpperCase()} · ${def.label} ${fmt.knob(def, v)}`),
    format: (v) => fmt.knob(def, v),
  });
}

// Turn the whole deck to one game: every per-game panel follows.
export function pickGame(env, id) {
  if (studio.selected === id) return;
  studio.select(id);
  sfx.pick();
  env.toast(`NOW ON · ${studio.current().name.toUpperCase()}`);
}

// Open one game on the GAME TUNER.
export function openGame(env, id) {
  studio.select(id);
  env.ws.open('tuner');
}

// The body of a per-game panel: a row of game tabs over the dashboard. The tabs
// only show when the panel is big enough to hit them (full screen, a tall split
// slot, the larger panels); on the small desk cards you switch on GAMES instead.
export function gameDash(panel, env, cls, html) {
  const box = node('div', 'gbox');
  const strip = node('div', 'gtabs');
  const tabs = studio.games.map((g) => {
    const b = node('button', 'gtab');
    b.type = 'button';
    b.dataset.tap = '';
    b.dataset.name = 'game ' + g.name;
    b.style.setProperty('--gc', g.color);
    b.innerHTML = `<i></i><b>${esc(g.name.toUpperCase())}</b>`;
    b.addEventListener('click', () => pickGame(env, g.id));
    strip.append(b);
    return { id: g.id, el: b };
  });
  const dash = node('div', 'dash ' + cls);
  dash.innerHTML = html;
  box.append(strip, dash);
  panel.body.append(box);
  studio.on(() => tabs.forEach((t) => t.el.classList.toggle('on', t.id === studio.selected)));
  return dash;
}
