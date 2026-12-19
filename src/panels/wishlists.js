import { studio, GAME_KNOBS, fmt } from '../studio.js';
import { area } from '../charts.js';
import { esc, tag, gameKnob, pickGame } from './util.js';

// Wishlists: the game the deck is on, week by week, with its target on the
// dial; and every game measured against its own target underneath. Quick-pinch
// a row to switch to that game.
export const wishlists = {
  id: 'wishlists',
  code: '05',
  title: 'WISHLISTS',
  blurb: 'Store wishlists against the target',
  w: 512,
  h: 372,
  home: [800, 298],
  build(panel, env) {
    panel.body.innerHTML = `<div class="dash d-trio rows">
      <div class="hero"></div>
      <div class="viz"><div class="plot"></div><div class="axis"><span>15 WEEKS AGO</span><span>NOW</span></div></div>
      <div class="more"></div>
    </div>`;
    const dash = panel.body.firstChild;
    const hero = dash.querySelector('.hero');
    const plot = dash.querySelector('.plot');
    const list = dash.querySelector('.more');
    const knob = gameKnob(panel, env, GAME_KNOBS.find((k) => k.id === 'targetWishlists'), (g) => studio.target(g));
    dash.append(knob.el);
    list.addEventListener('click', (e) => {
      const row = e.target.closest('[data-id]');
      if (row) pickGame(env, row.dataset.id);
    });

    studio.on(() => {
      const g = studio.current();
      const weeks = g.wishlistWeeks;
      const n = weeks.length;
      const before = (weeks[n - 2] - weeks[n - 6]) / 4; // a week, on average, over the month before
      const slowing = g.stage !== 'live' && g.wishlists7d < before * 0.8;
      knob.refresh();
      hero.innerHTML = `<b class="num">${fmt.num(g.wishlists)}</b><span class="cap">WISHLISTS · ${tag(g)}</span><em class="delta${slowing ? ' warn' : ''}">+${fmt.num(g.wishlists7d)} THIS WEEK${slowing ? ' · SLOWING' : ''}</em>`;
      plot.innerHTML = area(weeks, { min: weeks[0] * 0.9 });
      const scale = Math.max(...studio.games.map((x) => Math.max(x.wishlists, studio.target(x))), 1) * 1.08;
      list.innerHTML = studio.games
        .map((x) => {
          const live = x.stage === 'live';
          const t = studio.target(x);
          return `<div class="meter-row${live || x.wishlists >= t ? ' hit' : ''}${x.id === g.id ? ' sel' : ''}" data-tap data-id="${x.id}" data-name="${esc(x.name)}" style="--gc:${x.color}">
            <span class="nm">${esc(x.name)}</span>
            <span class="bar"><i style="width:${Math.min(100, (x.wishlists / scale) * 100)}%"></i>${live ? '' : `<em style="left:${Math.min(100, (t / scale) * 100)}%"></em>`}</span>
            <span class="v">${live ? 'LIVE' : fmt.num(x.wishlists)}</span></div>`;
        })
        .join('');
      const pre = studio.games.filter((x) => x.stage !== 'live');
      const hit = pre.filter((x) => x.wishlists >= studio.target(x)).length;
      panel.meta.textContent = `${hit} OF ${pre.length} AT TARGET`;
    });
  },
};
