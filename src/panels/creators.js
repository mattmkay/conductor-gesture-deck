import { agency, fmt } from '../agency.js';
import { inbox } from '../inbox.js';
import { ring } from '../charts.js';
import { node, button, esc } from './util.js';

// Creators asking to work with us: who they are in a line, how good a fit they
// are as one number, and two buttons big enough to hit with a hand in the air.
const ROWS = 12; // more than ever fit: the list only shows whole rows

export const creators = {
  id: 'creators',
  code: '10',
  title: 'CREATOR REQUESTS',
  blurb: 'Accept or reject collaborations',
  min: true,
  w: 800,
  h: 610,
  home: [800, 480],
  build(panel, env) {
    panel.body.innerHTML = `<div class="dash d-creators">
      <div class="cr-top">
        <div class="hero"><b class="num"></b><span class="cap">REQUESTS WAITING</span></div>
        <div class="figs"></div>
      </div>
      <div class="list cr-list"></div>
    </div>`;
    const num = panel.body.querySelector('.num');
    const figs = panel.body.querySelector('.figs');
    const list = panel.body.querySelector('.cr-list');
    let lock = 0; // after an answer the rows move up: ignore presses for a moment

    function answer(r, verdict) {
      if (env.ws.now < lock) return;
      lock = env.ws.now + 650;
      inbox.answer(r.id, verdict);
      env.toast(`${verdict === 'accept' ? 'ACCEPTED' : 'REJECTED'} · ${r.name.toUpperCase()}`);
    }

    const render = () => {
      const items = inbox.requests;
      num.textContent = items.length;
      const yes = inbox.answered.filter((a) => a.verdict === 'accept').length;
      const budget = agency.knobs.creatorBudget;
      const over = inbox.committed > budget;
      figs.innerHTML = `
        <span><i>ACCEPTED</i><b class="ok">${yes}</b></span>
        <span><i>REJECTED</i><b>${inbox.answered.length - yes}</b></span>
        <span><i>FEES COMMITTED</i><b class="${over ? 'risk' : ''}">${fmt.money(inbox.committed)}</b></span>
        <span><i>CREATOR BUDGET 2030</i><b>${fmt.money(budget)}</b></span>`;
      list.replaceChildren(
        ...items.slice(0, ROWS).map((r) => {
          const row = node('div', 'cr-row q-' + r.grade.toLowerCase());
          row.innerHTML = `
            <div class="cr-q"><div class="gauge">${ring(r.quality / 100)}<div class="mid"><b>${r.quality}</b></div></div><span>${r.grade}</span></div>
            <div class="cr-who">
              <p class="nm"><b>${esc(r.name)}</b><span>${r.platform} · ${fmt.num(r.followers)}</span></p>
              <p class="desc">${esc(r.who)}</p>
              <p class="ask"><span>ASKS</span> ${esc(r.ask)}${r.fee ? ` <em>${fmt.money(r.fee)}</em>` : ' <em class="free">NO FEE</em>'} <span>· FOR</span> ${esc(r.game.name)}</p>
            </div>`;
          const yesB = button('ACCEPT', 'big yes', () => answer(r, 'accept'));
          const noB = button('REJECT', 'big no', () => answer(r, 'reject'));
          yesB.dataset.name = 'accept ' + r.name;
          noB.dataset.name = 'reject ' + r.name;
          row.append(yesB, noB);
          return row;
        }),
      );
      if (!items.length) list.append(node('p', 'cr-none', 'NO REQUESTS WAITING'));
      const good = items.filter((r) => r.quality >= 80).length;
      panel.meta.textContent = items.length ? `${good} STRONG · BEST FIRST` : 'ALL ANSWERED';
    };
    inbox.on(render);
    agency.on(render); // the budget dial lives on TARGETS 2030
  },
};
