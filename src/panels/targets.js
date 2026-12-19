import { agency, STUDIO_KNOBS, fmt } from '../agency.js';
import { node, studioKnob } from './util.js';

// The studio-wide dials for 2030, and what they add up to.
export const targets = {
  id: 'targets',
  code: '07',
  title: 'TARGETS 2030',
  blurb: 'Six studio dials',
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
    panel.meta.textContent = 'PINCH A DIAL · SLIDE';

    agency.on(() => {
      knobs.forEach((k) => k.refresh());
      const p = agency.plan();
      out.innerHTML = `
        <span><i>MARKETING 2030</i><b>${fmt.money(p.marketing)}</b></span>
        <span><i>PER GAME</i><b>${fmt.money(p.perGame)}</b></span>
        <span><i>COST PER WISHLIST</i><b>€${p.perWishlist.toFixed(2)}</b></span>
        <span><i>2030 SLATE</i><b class="${p.gap > 0 ? 'risk' : 'ok'}">${p.gap > 0 ? `${p.gap} TO SIGN` : 'COVERED'}</b></span>`;
    });
  },
};
