import { studio, STUDIO_KNOBS, fmt } from '../studio.js';
import { node, studioKnob } from './util.js';

// The studio-wide dials, and what they add up to: money out, money in, and how
// many months the cash lasts.
export const targets = {
  id: 'targets',
  code: '07',
  title: 'STUDIO',
  blurb: 'Six studio dials and the runway',
  min: true,
  w: 660,
  h: 500,
  home: [800, 492],
  build(panel, env) {
    const dash = node('div', 'dash d-targets');
    const grid = node('div', 'knobs');
    const out = node('div', 'figs');
    dash.append(grid, out);
    panel.body.append(dash);
    const knobs = STUDIO_KNOBS.map((def) => {
      const k = studioKnob(panel, env, def.id);
      grid.append(k.el);
      return k;
    });

    studio.on(() => {
      knobs.forEach((k) => k.refresh());
      const p = studio.plan();
      const short = p.runway < studio.knobs.reserve;
      out.innerHTML = `
        <span><i>OUT A MONTH</i><b>${fmt.money(p.burn)}</b></span>
        <span><i>IN A MONTH</i><b>${fmt.money(p.income)}</b></span>
        <span><i>RUNWAY</i><b class="${short ? 'risk' : 'ok'}">${Number.isFinite(p.runway) ? p.runway.toFixed(1) + ' MONTHS' : 'PROFITABLE'}</b></span>
        <span><i>ADS, ALL GAMES</i><b class="${p.adsOver ? 'risk' : ''}">${fmt.money(p.ads)}<small> / ${fmt.num(studio.knobs.adSpend)}</small></b></span>`;
      panel.meta.textContent = short ? `RUNWAY UNDER ${studio.knobs.reserve} MONTHS` : `${p.team} PEOPLE · ${fmt.money(studio.cash)} IN THE BANK`;
      panel.meta.classList.toggle('warn', short);
    });
  },
};
