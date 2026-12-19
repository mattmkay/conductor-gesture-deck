import { studio, stageOf, fmt } from '../studio.js';
import { ring } from '../charts.js';
import { node, esc, pickGame } from './util.js';

// Every game the studio is running, one card each: where it is, how it is
// doing and what is wrong with it. Quick-pinch a card and the whole deck turns
// to that game.
export const games = {
  id: 'games',
  code: '01',
  title: 'GAMES',
  blurb: 'Every game, pinch one to switch',
  w: 512,
  h: 372,
  home: [272, 298],
  build(panel, env) {
    const n = studio.games.length;
    const dash = node('div', 'dash d-games');
    dash.style.setProperty('--n', n);
    dash.style.setProperty('--cols', n <= 4 ? 2 : 3);
    panel.body.append(dash);
    const cards = studio.games.map((g) => {
      const el = node('div', 'gcard');
      el.dataset.tap = '';
      el.dataset.name = g.name;
      el.style.setProperty('--gc', g.color);
      el.addEventListener('click', () => pickGame(env, g.id));
      dash.append(el);
      return { g, el };
    });

    studio.on(() => {
      for (const { g, el } of cards) {
        const live = g.stage === 'live';
        const target = studio.target(g);
        const frac = live ? g.reviews / 100 : target ? g.wishlists / target : 0;
        el.className = `gcard h-${g.health}${g.id === studio.selected ? ' sel' : ''}`;
        el.innerHTML = `
          <div class="gc-top"><b>${esc(g.name)}</b><span class="s-${g.stage}">${stageOf(g.stage).label}</span></div>
          <div class="gc-mid">
            <div class="gauge">${ring(frac, frac >= (live ? 0.8 : 1) ? 'hit' : '')}<div class="mid"><b>${Math.round(frac * 100)}%</b><span>${live ? 'REVIEWS' : 'OF TARGET'}</span></div></div>
            <div class="pf-facts">
              <span><i>${live ? 'A MONTH' : 'RELEASE'}</i><b>${live ? fmt.money(g.revenueMonth) : fmt.inDays(g.release)}</b></span>
              <span><i>${live ? 'SOLD' : 'WISHLISTS'}</i><b>${fmt.num(live ? g.units : g.wishlists)}</b></span>
            </div>
          </div>
          <p class="pf-status ${g.health}">${g.health === 'ok' ? 'ON TRACK' : esc(g.reason.toUpperCase())}</p>`;
      }
      const k = studio.kpis();
      const bad = k.risk + k.blocked;
      panel.meta.textContent = bad ? `${bad} NEED${bad === 1 ? 'S' : ''} ATTENTION` : 'ALL ON TRACK';
      panel.meta.classList.toggle('warn', bad > 0);
    });
  },
};
