import { studio, GAME_DIALS, fmt } from '../studio.js';
import { area } from '../charts.js';
import { tag, gameKnob, gameDash } from './util.js';

// One game's marketing over the last 30 days: what a wishlist (or, once the
// game is live, a sale) costs, where they came from, the visits to the store
// page, and the monthly ad spend on the dial. Turn the dial and the paid-ads
// row follows, with the usual diminishing returns.
export const marketing = {
  id: 'marketing',
  code: '12',
  title: 'MARKETING',
  blurb: 'What a wishlist costs, channel by channel',
  min: true,
  w: 800,
  h: 560,
  home: [800, 480],
  build(panel, env) {
    const dash = gameDash(
      panel,
      env,
      'd-mkt',
      `<div class="hero"></div>
      <div class="viz"><p class="viz-cap">STORE PAGE VISITS · 30 DAYS</p><div class="plot"></div></div>
      <div class="rows"></div>
      <div class="figs"></div>`,
    );
    const hero = dash.querySelector('.hero');
    const plot = dash.querySelector('.plot');
    const rows = dash.querySelector('.rows');
    const figs = dash.querySelector('.figs');
    const knob = gameKnob(panel, env, GAME_DIALS.ads);
    dash.append(knob.el);

    studio.on(() => {
      const g = studio.current();
      const m = studio.marketing(g);
      const p = studio.plan();
      knob.refresh();
      hero.innerHTML = `<b class="num">€${m.per.toFixed(2)}</b><span class="cap">A ${m.what} · 30 DAYS · ${tag(g)}</span><em class="delta">${fmt.num(m.gained)} ${m.what}S FOR ${fmt.money(m.spend)}</em>`;
      plot.innerHTML = area(g.visits, { min: 0 });
      const top = Math.max(...m.channels.map((c) => c.gained), 1);
      rows.innerHTML =
        `<p class="viz-cap">WHERE THE ${m.what}S CAME FROM · AND WHAT EACH ONE COST</p>` +
        m.channels
          .map((c) => {
            const per = c.gained ? c.spend / c.gained : 0;
            const cost = !c.gained ? '—' : c.spend ? `€${per.toFixed(2)}` : 'FREE';
            return `<div class="meter-row flat${c.gained && per <= m.per ? ' hit' : ''}">
              <span class="nm">${c.label}</span>
              <span class="bar"><i style="width:${(c.gained / top) * 100}%"></i></span>
              <span class="v">${fmt.num(c.gained)} · ${cost}</span></div>`;
          })
          .join('');
      const [beat, weeks] = g.mk.beat;
      const left = g.tune.marketing * (1 - g.spent);
      figs.innerHTML = `
        <span><i>NEXT · ${fmt.inDays(new Date(studio.today.getTime() + weeks * 7 * 864e5))}</i><b class="text">${beat.toUpperCase()}</b></span>
        <span><i>MARKETING BUDGET LEFT</i><b>${fmt.money(left)}</b></span>
        <span><i>ADS, ALL GAMES</i><b class="${p.adsOver ? 'risk' : ''}">${fmt.money(p.ads)}<small> / ${fmt.num(studio.knobs.adSpend)}</small></b></span>`;
      panel.meta.textContent = p.adsOver ? 'OVER THE STUDIO AD BUDGET' : `${fmt.num(g.visits.reduce((s, v) => s + v, 0))} VISITS IN 30 DAYS`;
      panel.meta.classList.toggle('warn', p.adsOver);
    });
  },
};
