import { agency, fmt } from '../agency.js';
import { area } from '../charts.js';
import { esc, studioKnob, openGame } from './util.js';

// Wishlists across the unreleased games: the total and its growth, and the next
// releases measured against the target on the dial.
export const wishlists = {
  id: 'wishlists',
  code: '05',
  title: 'WISHLISTS',
  blurb: 'Growth and targets before release',
  w: 512,
  h: 372,
  home: [800, 298],
  build(panel, env) {
    const weeks = agency.wishlistWeeks;
    const k = agency.kpis();
    panel.body.innerHTML = `<div class="dash d-trio">
      <div class="hero"><b class="num">${fmt.num(k.wishlists)}</b><span class="cap">WISHLISTS · UNRELEASED GAMES</span><em class="delta">+${fmt.num(k.wishlists7d)} THIS WEEK</em></div>
      <div class="viz"><div class="plot">${area(weeks, { min: weeks[0] * 0.9 })}</div><div class="axis"><span>${weeks.length - 1} WEEKS AGO</span><span>NOW</span></div></div>
      <div class="more list"></div>
    </div>`;
    const dash = panel.body.firstChild;
    const list = dash.querySelector('.list');
    const knob = studioKnob(panel, env, 'wishlistTarget');
    dash.append(knob.el);
    list.addEventListener('click', (e) => {
      const row = e.target.closest('[data-id]');
      if (row) openGame(env, row.dataset.id);
    });

    const upcoming = agency.games.filter((g) => g.stage === 'ready' || g.stage === 'beta').sort((a, b) => a.release - b.release);
    agency.on(() => {
      knob.refresh();
      const scale = Math.max(agency.knobs.wishlistTarget, 1) * 1.6;
      list.innerHTML = upcoming
        .slice(0, 10)
        .map((g) => {
          const t = agency.target(g);
          return `<div class="meter-row${g.wishlists >= t ? ' hit' : ''}" data-tap data-id="${g.id}" data-name="${esc(g.name)}">
            <span class="nm">${esc(g.name)}</span>
            <span class="bar"><i style="width:${Math.min(100, (g.wishlists / scale) * 100)}%"></i><em style="left:${Math.min(100, (t / scale) * 100)}%"></em></span>
            <span class="v">${fmt.num(g.wishlists)}</span></div>`;
        })
        .join('');
      const hit = upcoming.filter((g) => g.wishlists >= agency.target(g)).length;
      panel.meta.textContent = `${hit} OF ${upcoming.length} AT TARGET`;
    });
  },
};
