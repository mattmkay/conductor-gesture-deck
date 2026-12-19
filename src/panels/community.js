import { studio, fmt } from '../studio.js';
import { area, ring } from '../charts.js';
import { esc, tag, gameDash } from './util.js';

// One game's players: how the community is growing, how they feel about the
// game, and what they keep bringing up (green = praise, red = a problem,
// blue = a request).
const MOOD = { good: 'hit', bad: 'bad', ask: 'ask' };

export const community = {
  id: 'community',
  code: '13',
  title: 'COMMUNITY',
  blurb: 'Players, sentiment and what they ask for',
  min: true,
  w: 800,
  h: 560,
  home: [800, 480],
  build(panel, env) {
    const dash = gameDash(
      panel,
      env,
      'd-com',
      `<div class="hero"></div>
      <div class="viz"><p class="viz-cap">DISCORD MEMBERS · 12 WEEKS</p><div class="plot"></div></div>
      <div class="mood"></div>
      <div class="rows"></div>
      <div class="figs"></div>`,
    );
    const hero = dash.querySelector('.hero');
    const plot = dash.querySelector('.plot');
    const mood = dash.querySelector('.mood');
    const rows = dash.querySelector('.rows');
    const figs = dash.querySelector('.figs');

    studio.on(() => {
      const g = studio.current();
      const live = g.stage === 'live';
      const weeks = g.discordWeeks;
      hero.innerHTML = `<b class="num">${fmt.num(g.discord)}</b><span class="cap">DISCORD MEMBERS · ${tag(g)}</span><em class="delta">+${fmt.num(g.discord7d)} THIS WEEK</em>`;
      plot.innerHTML = area(weeks, { min: weeks[0] * 0.9 });
      mood.innerHTML = `<div class="gauge">${ring(g.sentiment / 100, g.sentiment >= 80 ? 'hit' : '')}<div class="mid"><b>${g.sentiment}%</b><span>POSITIVE</span></div></div><p>${live ? `${fmt.num(g.reviewCount)} STORE REVIEWS` : 'PLAYTEST AND DEMO FEEDBACK'}</p>`;
      const top = Math.max(...g.themes.map((t) => t[1]), 1);
      rows.innerHTML =
        '<p class="viz-cap">WHAT PLAYERS KEEP BRINGING UP · MENTIONS IN 30 DAYS</p>' +
        g.themes
          .map(([text, count, kind]) => `<div class="meter-row flat ${MOOD[kind]}"><span class="nm">${esc(text)}</span><span class="bar"><i style="width:${(count / top) * 100}%"></i></span><span class="v">${count}</span></div>`)
          .join('');
      const worst = g.themes.find((t) => t[2] === 'bad');
      figs.innerHTML = `
        <span><i>PLAYER REPORTS OPEN</i><b class="${g.reports > 80 ? 'risk' : ''}">${g.reports}</b></span>
        <span><i>AVERAGE PLAYTIME</i><b>${g.playtime}</b></span>
        <span><i>${live ? 'COPIES SOLD' : 'WISHLISTS'}</i><b>${fmt.num(live ? g.units : g.wishlists)}</b></span>
        <span><i>MENTIONS · 30 DAYS</i><b>${fmt.num(g.themes.reduce((s, t) => s + t[1], 0))}</b></span>`;
      panel.meta.textContent = worst ? `TOP PROBLEM · ${worst[0].toUpperCase()}` : 'NO PROBLEMS RAISED';
      panel.meta.classList.toggle('warn', !!worst && worst[1] > 100);
    });
  },
};
