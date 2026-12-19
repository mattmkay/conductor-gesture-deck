import { agency, GAME_KNOBS, stageOf, fmt } from '../agency.js';
import { makeKnob } from '../knob.js';
import { donut } from '../charts.js';
import { node, button, esc } from './util.js';

// One game on the bench: its budgets, wishlist target and price, each on a dial,
// with the budget split drawn beside them. Opens when you pick a game elsewhere.
const PARTS = [['art3d', 'm-art', '3D ART'], ['music', 'm-music', 'MUSIC'], ['sound', 'm-sound', 'SOUND'], ['marketing', 'm-mkt', 'MARKETING']];

export const tuner = {
  id: 'tuner',
  code: '08',
  title: 'GAME TUNER',
  blurb: 'Budgets and targets for one game',
  min: true,
  w: 800,
  h: 540,
  home: [800, 492],
  build(panel, env) {
    const dash = node('div', 'dash d-tuner');
    const head = node('div', 'tune-head');
    const name = node('div', 'pf-name');
    const nav = node('div', 'nav');
    head.append(name, nav);
    const mix = node('div', 'mix');
    const grid = node('div', 'knobs');
    dash.append(head, mix, grid);
    panel.body.append(dash);

    const game = () => agency.game(agency.selected);
    const step = (d) => {
      const i = agency.games.findIndex((g) => g.id === agency.selected);
      agency.select(agency.games[(i + d + agency.games.length) % agency.games.length].id);
    };
    nav.append(button('◂ PREV', 'ghost', () => step(-1)), button('NEXT ▸', 'ghost', () => step(1)));

    const knobs = GAME_KNOBS.map((def) => {
      const k = makeKnob(panel, def, {
        get: () => (def.id === 'targetWishlists' ? agency.target(game()) : game().tune[def.id]),
        set: (v) => agency.setTune(game(), def.id, v),
        commit: (v) => env.toast(`${game().name.toUpperCase()} · ${def.label} ${fmt.knob(def, v)}`),
        format: (v) => fmt.knob(def, v),
      });
      grid.append(k.el);
      return k;
    });

    agency.on(() => {
      const g = game();
      const target = agency.target(g);
      const total = agency.budget(g);
      const live = g.stage === 'live';
      name.innerHTML = `<b>${esc(g.name)}</b><span>${esc(g.studio)} · ${esc(g.genre)} · <em class="s-${g.stage}">${stageOf(g.stage).label}</em> · ${live ? 'RELEASED' : 'RELEASE'} ${fmt.quarter(g.release)}</span>`;
      knobs.forEach((k) => k.refresh());
      const frac = target ? Math.min(g.wishlists / target, 1) : 0;
      mix.innerHTML = `
        <div class="gauge">${donut(PARTS.map(([id, cls]) => ({ value: g.tune[id], cls })))}<div class="mid"><b>${fmt.money(total)}</b><span>TOTAL BUDGET</span></div></div>
        <div class="legend">${PARTS.map(([id, cls, label]) => `<span class="${cls}"><i></i>${label}<b>${fmt.money(g.tune[id])}</b></span>`).join('')}</div>
        ${live ? '' : `<div class="meter-row${frac >= 1 ? ' hit' : ''}"><span class="nm">WISHLISTS</span><span class="bar"><i style="width:${frac * 100}%"></i></span><span class="v">${fmt.num(g.wishlists)} / ${fmt.num(target)}</span></div>`}`;
      panel.meta.textContent = g.health === 'ok' ? 'ON TRACK' : g.reason.toUpperCase();
      panel.meta.classList.toggle('warn', g.health !== 'ok');
    });
  },
};
