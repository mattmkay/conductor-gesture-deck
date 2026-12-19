import { studio, stageOf, fmt } from './studio.js';
import { area, ring } from './charts.js';

// AT A GLANCE: the handful of numbers worth knowing, filling the screen while
// you hold a shrug (both hands out to the sides, palms up). Money in, wishlists
// building, one tile per game, then what is waiting on you. Everything else is
// hidden until you stop.
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function makeOverview(el) {
  function render() {
    const k = studio.kpis();
    const p = studio.plan();
    const months = studio.months;
    const now = months[months.length - 1];
    const change = Math.round((now.revenue / months[months.length - 2].revenue - 1) * 100);
    const weeks = studio.wishlistWeeks;
    const d = studio.decisions;
    const soon = d.filter((x) => x.due - studio.today < 4 * 864e5).length;
    const next = k.next;
    const reserve = studio.knobs.reserve;
    const short = p.runway < reserve;

    const game = (g) => {
      const live = g.stage === 'live';
      const target = studio.target(g);
      const frac = live ? g.reviews / 100 : target ? g.wishlists / target : 0;
      const m = studio.milestone(g);
      return `
      <section class="ov-tile ov-game h-${g.health}" style="--gc:${g.color}">
        <div class="gc-top"><b>${esc(g.name)}</b><span class="s-${g.stage}">${stageOf(g.stage).label}</span></div>
        <div class="gc-mid">
          <div class="gauge">${ring(frac, frac >= (live ? 0.8 : 1) ? 'hit' : '')}<div class="mid"><b>${Math.round(frac * 100)}%</b><span>${live ? 'REVIEWS' : 'OF TARGET'}</span></div></div>
          <div class="pf-facts">
            <span><i>${live ? 'A MONTH' : 'RELEASE'}</i><b>${live ? fmt.money(g.revenueMonth) : fmt.inDays(g.release)}</b></span>
            <span><i>${live ? 'SOLD' : 'WISHLISTS'}</i><b>${fmt.num(live ? g.units : g.wishlists)}</b></span>
            <span><i>NEXT</i><b>${esc(m.name.toUpperCase())}</b></span>
          </div>
        </div>
        <p class="pf-status ${g.health}">${g.health === 'ok' ? 'ON TRACK' : esc(g.reason.toUpperCase())}</p>
      </section>`;
    };

    el.innerHTML = `
      <header><b>AT A GLANCE</b><span>MKAY PRODUCTIONS · ${k.games} GAMES · MOCK DATA</span><em>STOP SHRUGGING TO GO BACK</em></header>
      <div class="ov-grid">
        <section class="ov-tile ov-wide">
          <div class="hero"><b class="num">${fmt.money(now.revenue)}</b><span class="cap">REVENUE THIS MONTH · ${k.live} LIVE</span><em class="delta${change < 0 ? ' warn' : ''}">${change < 0 ? '' : '+'}${change}% ON LAST MONTH</em></div>
          <div class="viz"><div class="plot">${area(months.map((m) => m.revenue), { min: 0 })}</div><div class="axis"><span>${fmt.month(months[0].date)}</span><span>${fmt.month(now.date)}</span></div></div>
        </section>
        <section class="ov-tile ov-wide">
          <div class="hero"><b class="num">${fmt.num(k.wishlists)}</b><span class="cap">WISHLISTS · ${k.games - k.live} UNRELEASED</span><em class="delta">+${fmt.num(k.wishlists7d)} THIS WEEK</em></div>
          <div class="viz"><div class="plot">${area(weeks, { min: weeks[0] * 0.9 })}</div><div class="axis"><span>${weeks.length - 1} WEEKS AGO</span><span>NOW</span></div></div>
        </section>
        <div class="ov-games">${studio.games.map(game).join('')}</div>
        <section class="ov-tile">
          <div class="hero"><b class="num">${d.length}</b><span class="cap">DECISIONS WAITING ON YOU</span><em class="delta${soon ? ' warn' : ''}">${soon ? `${soon} DUE THIS WEEK` : 'NONE DUE THIS WEEK'}</em></div>
          ${d[0] ? `<p class="ov-note"><b>${esc(d[0].game.name)}</b>${esc(d[0].text)}</p>` : ''}
        </section>
        <section class="ov-tile">
          <div class="hero"><b class="num">${next ? fmt.day(next.release) : '—'}</b><span class="cap">NEXT LAUNCH</span><em class="delta">${next ? fmt.inDays(next.release) : ''}</em></div>
          ${next ? `<p class="ov-note"><b>${esc(next.name)}</b>${fmt.num(next.wishlists)} wishlists of ${fmt.num(studio.target(next))} wanted</p>` : ''}
        </section>
        <section class="ov-tile ov-ring">
          <div class="gauge">${ring(Number.isFinite(p.runway) && reserve ? p.runway / (reserve * 2) : 1, short ? '' : 'hit')}<div class="mid"><b>${Number.isFinite(p.runway) ? p.runway.toFixed(0) : '∞'}</b></div></div>
          <div class="hero"><b class="num">${Number.isFinite(p.runway) ? p.runway.toFixed(1) : '∞'}<em> MONTHS</em></b><span class="cap">RUNWAY · ${fmt.money(studio.cash)} IN THE BANK</span><em class="delta${short ? ' warn' : ''}">${fmt.money(p.net)} A MONTH · ${short ? `UNDER THE ${reserve} YOU WANT` : `RESERVE ${reserve} MONTHS`}</em></div>
        </section>
      </div>`;
  }

  let on = false;
  return {
    get on() {
      return on;
    },
    show() {
      if (on) return;
      on = true;
      render();
      document.body.classList.add('overview-on');
    },
    hide() {
      if (!on) return;
      on = false;
      document.body.classList.remove('overview-on');
    },
  };
}
