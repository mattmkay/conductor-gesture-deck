import { agency, fmt } from './agency.js';
import { area, ring } from './charts.js';

// AT A GLANCE: the handful of numbers worth knowing, filling the screen while
// you hold a shrug (both hands out to the sides, palms up). Everything else is
// hidden until you stop.
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function makeOverview(el) {
  function render() {
    const k = agency.kpis();
    const p = agency.plan();
    const months = agency.months;
    const now = months[months.length - 1];
    const change = Math.round((now.revenue / months[months.length - 2].revenue - 1) * 100);
    const weeks = agency.wishlistWeeks;
    const d = agency.decisions;
    const soon = d.filter((x) => x.due - agency.today < 4 * 864e5).length;
    const upcoming = agency.games.filter((g) => g.stage === 'ready' || g.stage === 'beta').sort((a, b) => a.release - b.release);
    const hit = upcoming.filter((g) => g.wishlists >= agency.target(g)).length;
    const next = upcoming[0];
    const budget = agency.knobs.adSpend;
    const used = budget ? now.ads / budget : 0;
    const target = agency.knobs.gamesTarget;
    const gauge = (frac, big, small, cap, note, warn) => `
      <section class="ov-tile ov-ring">
        <div class="gauge">${ring(frac, warn ? '' : 'hit')}<div class="mid"><b>${Math.round(Math.min(frac, 9.99) * 100)}%</b></div></div>
        <div class="hero"><b class="num">${big}<em>${small}</em></b><span class="cap">${cap}</span><em class="delta${warn ? ' warn' : ''}">${note}</em></div>
      </section>`;

    el.innerHTML = `
      <header><b>AT A GLANCE</b><span>MKAY PRODUCTIONS · PUBLISHING · MOCK DATA</span><em>STOP SHRUGGING TO GO BACK</em></header>
      <div class="ov-grid">
        <section class="ov-tile ov-wide">
          <div class="hero"><b class="num">${fmt.money(now.revenue)}</b><span class="cap">REVENUE THIS MONTH · ${k.live} LIVE GAMES</span><em class="delta${change < 0 ? ' warn' : ''}">${change < 0 ? '' : '+'}${change}% ON LAST MONTH</em></div>
          <div class="viz"><div class="plot">${area(months.map((m) => m.revenue), { min: 0 })}</div><div class="axis"><span>${fmt.month(months[0].date)}</span><span>${fmt.month(now.date)}</span></div></div>
        </section>
        <section class="ov-tile ov-wide">
          <div class="hero"><b class="num">${fmt.num(k.wishlists)}</b><span class="cap">WISHLISTS · ${k.games - k.live} UNRELEASED GAMES</span><em class="delta">+${fmt.num(k.wishlists7d)} THIS WEEK</em></div>
          <div class="viz"><div class="plot">${area(weeks, { min: weeks[0] * 0.9 })}</div><div class="axis"><span>${weeks.length - 1} WEEKS AGO</span><span>NOW</span></div></div>
        </section>
        <section class="ov-tile">
          <div class="hero"><b class="num">${d.length}</b><span class="cap">DECISIONS WAITING ON YOU</span><em class="delta${soon ? ' warn' : ''}">${soon ? `${soon} DUE THIS WEEK` : 'NONE DUE THIS WEEK'}</em></div>
          ${d[0] ? `<p class="ov-note"><b>${esc(d[0].game.name)}</b>${esc(d[0].text)}</p>` : ''}
        </section>
        <section class="ov-tile">
          <div class="hero"><b class="num">${k.risk + k.blocked}</b><span class="cap">GAMES NEED ATTENTION</span><em class="delta warn">${k.risk} AT RISK · ${k.blocked} BLOCKED</em></div>
          <div class="ov-split"><i class="ok" style="flex:${k.games - k.risk - k.blocked}"></i><i class="risk" style="flex:${k.risk}"></i><i class="block" style="flex:${k.blocked}"></i></div>
        </section>
        <section class="ov-tile">
          <div class="hero"><b class="num">${next ? fmt.day(next.release) : '—'}</b><span class="cap">NEXT RELEASE</span><em class="delta">${next ? fmt.inDays(next.release) : ''}</em></div>
          ${next ? `<p class="ov-note"><b>${esc(next.name)}</b>${fmt.num(next.wishlists)} wishlists of ${fmt.num(agency.target(next))} wanted</p>` : ''}
        </section>
        ${gauge(target ? p.slated / target : 1, p.slated, ` / ${target}`, 'GAMES SLATED FOR 2030', p.gap > 0 ? `${p.gap} MORE TO SIGN` : 'TARGET COVERED', p.gap > 0)}
        ${gauge(upcoming.length ? hit / upcoming.length : 0, hit, ` / ${upcoming.length}`, 'UPCOMING AT WISHLIST TARGET', `TARGET ${fmt.num(agency.knobs.wishlistTarget)} PER GAME`, hit < upcoming.length / 2)}
        ${gauge(used, fmt.money(now.ads), ` / ${fmt.num(budget)}`, 'AD BUDGET USED THIS MONTH', used > 1 ? 'OVER BUDGET' : 'WITHIN BUDGET', used > 1)}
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
