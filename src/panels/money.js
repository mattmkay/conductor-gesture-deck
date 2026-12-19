import { agency, fmt } from '../agency.js';
import { area } from '../charts.js';
import { studioKnob } from './util.js';

// Revenue month by month, and what was spent on ads against the monthly ad
// budget on the dial.
export const money = {
  id: 'money',
  code: '06',
  title: 'MONEY',
  blurb: 'Revenue and ad spend',
  w: 512,
  h: 372,
  home: [1328, 298],
  build(panel, env) {
    const months = agency.months;
    const total = months.reduce((s, m) => s + m.revenue, 0);
    const spend = months.reduce((s, m) => s + m.ads + m.creators, 0);
    const now = months[months.length - 1];
    const prev = months[months.length - 2];
    const change = Math.round((now.revenue / prev.revenue - 1) * 100);
    const label = (m, i) => (i % 3 === 2 ? fmt.month(m.date).slice(0, 3) : '');
    panel.body.innerHTML = `<div class="dash d-trio">
      <div class="hero"><b class="num">${fmt.money(now.revenue)}</b><span class="cap">REVENUE THIS MONTH</span><em class="delta${change < 0 ? ' warn' : ''}">${change < 0 ? '' : '+'}${change}% ON LAST MONTH</em></div>
      <div class="viz"><div class="plot">${area(months.map((m) => m.revenue), { min: 0 })}</div><div class="axis"><span>${fmt.month(months[0].date)}</span><span>${fmt.month(now.date)}</span></div></div>
      <div class="more spend">
        <p class="viz-cap">AD SPEND PER MONTH · AGAINST THE BUDGET</p>
        <div class="plot"><div class="cols thin">${months.map((m, i) => `<div class="col"><div class="rise"><i></i></div><span>${label(m, i)}</span></div>`).join('')}</div><div class="budget-line"></div></div>
      </div>
    </div>`;
    const dash = panel.body.firstChild;
    const cols = [...dash.querySelectorAll('.spend .col')];
    const line = dash.querySelector('.budget-line');
    const knob = studioKnob(panel, env, 'adSpend');
    dash.append(knob.el);
    panel.meta.textContent = `RETURN ×${(total / spend).toFixed(1)} ON MARKETING`;

    agency.on(() => {
      knob.refresh();
      const budget = agency.knobs.adSpend;
      const scale = Math.max(budget, ...months.map((m) => m.ads)) * 1.25;
      cols.forEach((c, i) => {
        c.querySelector('i').style.height = (months[i].ads / scale) * 100 + '%';
        c.classList.toggle('over', months[i].ads > budget);
      });
      // the line sits on the same scale as the bars (which stop above the month labels)
      line.style.bottom = `calc(17px + (100% - 17px) * ${budget / scale})`;
      line.dataset.label = `BUDGET ${fmt.money(budget)}`;
    });
  },
};
