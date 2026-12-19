import { studio, GAME_DIALS, fmt } from '../studio.js';
import { area } from '../charts.js';
import { tag, gameKnob, gameDash } from './util.js';

// One game's money: what has been spent of its budget (or, once it is live,
// what it earns), and its spending month by month against the monthly budget
// on the dial.
export const money = {
  id: 'money',
  code: '06',
  title: 'MONEY',
  blurb: 'Budget, spending and revenue for one game',
  w: 512,
  h: 372,
  home: [1328, 298],
  build(panel, env) {
    const label = (i) => (i % 3 === 2 ? fmt.month(studio.months[i].date).slice(0, 3) : '');
    const dash = gameDash(
      panel,
      env,
      'd-trio',
      `<div class="hero"></div>
      <div class="viz"><div class="plot"></div><div class="axis"><span>${fmt.month(studio.months[0].date)}</span><span>${fmt.month(studio.months[11].date)}</span></div></div>
      <div class="more spend">
        <p class="viz-cap">SPENT EACH MONTH · AGAINST THE MONTHLY BUDGET</p>
        <div class="plot"><div class="cols thin">${studio.months.map((m, i) => `<div class="col"><div class="rise"><i></i></div><span>${label(i)}</span></div>`).join('')}</div><div class="budget-line"></div></div>
      </div>`,
    );
    const hero = dash.querySelector('.hero');
    const plot = dash.querySelector('.viz .plot');
    const cols = [...dash.querySelectorAll('.spend .col')];
    const line = dash.querySelector('.budget-line');
    const knob = gameKnob(panel, env, GAME_DIALS.burnCap);
    dash.append(knob.el);

    studio.on(() => {
      const g = studio.current();
      const live = g.stage === 'live';
      const budget = studio.budget(g);
      const spent = budget * g.spent;
      const ahead = g.spent > g.done + 0.08; // the money is going faster than the work
      knob.refresh();
      if (live) {
        const now = g.revenueMonths[11];
        const change = Math.round((now / g.revenueMonths[10] - 1) * 100);
        hero.innerHTML = `<b class="num">${fmt.money(now)}</b><span class="cap">REVENUE THIS MONTH · ${tag(g)}</span><em class="delta${change < 0 ? ' warn' : ''}">${change < 0 ? '' : '+'}${change}% ON LAST MONTH</em>`;
        plot.innerHTML = area(g.revenueMonths, { min: 0 });
      } else {
        let total = 0;
        const run = g.costMonths.map((c) => (total += c));
        hero.innerHTML = `<b class="num">${fmt.money(spent)}<em> / ${fmt.num(budget)}</em></b><span class="cap">SPENT OF BUDGET · ${tag(g)}</span><em class="delta${ahead ? ' warn' : ''}">${Math.round(g.spent * 100)}% SPENT · ${Math.round(g.done * 100)}% DONE</em>`;
        plot.innerHTML = area(run.map((v) => (v / total) * spent), { min: 0, max: budget });
      }
      const cap = g.tune.burnCap;
      const scale = Math.max(cap, ...g.costMonths) * 1.25;
      cols.forEach((c, i) => {
        c.querySelector('i').style.height = (g.costMonths[i] / scale) * 100 + '%';
        c.classList.toggle('over', g.costMonths[i] > cap);
      });
      // the line sits on the same scale as the bars (which stop above the month labels)
      line.style.bottom = `calc(17px + (100% - 17px) * ${cap / scale})`;
      line.dataset.label = `BUDGET ${fmt.money(cap)}`;
      const left = cap ? (budget - spent) / cap : 0;
      panel.meta.textContent = live ? `SPENDS ${fmt.money(g.costMonths[11])} A MONTH` : `${left.toFixed(1)} MONTHS OF BUDGET LEFT`;
    });
  },
};
