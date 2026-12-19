import { agency, STAGES, stageOf, fmt } from '../agency.js';
import { ring } from '../charts.js';
import { node, esc } from './util.js';

// All 100 games as a 10 × 10 wall: colour = stage, fill = how far along, dot =
// needs attention. Point at a tile to read it; quick-pinch it to tune that game.
const ORDER = Object.fromEntries(STAGES.map((s, i) => [s.id, i]));

export const portfolio = {
  id: 'portfolio',
  code: '01',
  title: 'PORTFOLIO',
  blurb: 'All 100 games by stage',
  w: 512,
  h: 372,
  home: [272, 298],
  build(panel, env) {
    panel.body.innerHTML = `<div class="dash d-portfolio"><div class="stagebar"></div><div class="pf-grid"></div><div class="pf-info"></div></div>`;
    const bar = panel.body.querySelector('.stagebar');
    const grid = panel.body.querySelector('.pf-grid');
    const info = panel.body.querySelector('.pf-info');
    let filter = null;
    let shown = null;

    const segs = STAGES.map((s) => {
      const b = node('button', 's-' + s.id, `${s.short || s.label} ${s.n}`);
      b.type = 'button';
      b.dataset.tap = '';
      b.dataset.name = 'filter ' + s.label;
      b.style.setProperty('--n', s.n);
      b.addEventListener('click', () => {
        filter = filter === s.id ? null : s.id;
        paint();
      });
      bar.append(b);
      return { id: s.id, el: b };
    });

    const sorted = [...agency.games].sort((a, b) => ORDER[a.stage] - ORDER[b.stage] || b.wishlists + b.revenueMonth - (a.wishlists + a.revenueMonth));
    const maxRev = Math.max(...agency.games.map((g) => g.revenueMonth));
    const tiles = sorted.map((g) => {
      const t = node('button', `tile s-${g.stage} h-${g.health}`);
      t.type = 'button';
      t.dataset.tap = '';
      t.dataset.id = g.id;
      t.dataset.name = g.name;
      t.innerHTML = '<u></u>';
      t.addEventListener('click', () => {
        agency.select(g.id);
        // on the free desk the tuner opens beside this panel, on the side with more room
        const ws = env.ws;
        const side = panel.x <= ws.W / 2 ? 1 : -1;
        ws.open('tuner', { at: { x: panel.x + side * ((panel.w * panel.s) / 2 + (ws.byId('tuner').def.w / 2 + 16) * ws.g), y: panel.y } });
      });
      grid.append(t);
      return { g, el: t, bar: t.firstChild };
    });

    // how far along a game is: wishlists towards its target, or (live) share of the best earner
    const progress = (g) => (g.stage === 'live' ? Math.sqrt(g.revenueMonth / maxRev) : agency.target(g) ? g.wishlists / agency.target(g) : 0);

    function describe(g) {
      const live = g.stage === 'live';
      const target = agency.target(g);
      const frac = live ? g.reviews / 100 : target ? g.wishlists / target : 0;
      info.innerHTML = `
        <div class="pf-name"><b>${esc(g.name)}</b><span>${esc(g.studio)} · ${esc(g.genre)}</span></div>
        <div class="pf-mid">
          <div class="gauge">${ring(frac, frac >= (live ? 0.8 : 1) ? 'hit' : '')}<div class="mid"><b>${Math.round(frac * 100)}%</b><span>${live ? 'REVIEWS' : 'OF TARGET'}</span></div></div>
          <div class="pf-facts">
            <span><i>STAGE</i><b class="s-${g.stage}">${stageOf(g.stage).label}</b></span>
            <span><i>${live ? 'PER MONTH' : 'RELEASE'}</i><b>${live ? fmt.money(g.revenueMonth) : fmt.quarter(g.release)}</b></span>
          </div>
        </div>
        <p class="pf-status ${g.health}">${g.health === 'ok' ? 'ON TRACK' : esc(g.reason.toUpperCase())}</p>`;
    }

    function paint() {
      for (const s of segs) s.el.classList.toggle('on', s.id === filter);
      for (const t of tiles) {
        const p = progress(t.g);
        t.bar.style.height = Math.round(Math.min(p, 1) * 100) + '%';
        t.el.classList.toggle('hit', t.g.stage !== 'live' && p >= 1);
        t.el.classList.toggle('dim', !!filter && t.g.stage !== filter);
        t.el.classList.toggle('sel', t.g.id === agency.selected);
      }
      const k = agency.kpis();
      panel.meta.textContent = `${k.risk + k.blocked} NEED ATTENTION`;
      shown = null;
    }
    agency.on(paint);

    return {
      tick() {
        // the tile a hand (or the mouse) is pointing at, else the selected game
        const hot = grid.querySelector('.tile.hot') || grid.querySelector('.tile:hover');
        const id = hot?.dataset.id || agency.selected;
        if (id === shown) return;
        shown = id;
        describe(agency.game(id));
      },
    };
  },
};
