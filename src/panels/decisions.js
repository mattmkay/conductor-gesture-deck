import { studio, fmt } from '../studio.js';
import { node, button, esc, openGame } from './util.js';

// What is waiting on you across every game, one decision at a time: the most urgent is on the
// card, with big buttons. The strip shows when the rest fall due.
const DAYS = 15;

export const decisions = {
  id: 'decisions',
  code: '02',
  title: 'NEEDS YOU',
  blurb: 'Decisions waiting on you',
  w: 512,
  h: 372,
  home: [272, 686],
  build(panel, env) {
    panel.body.innerHTML = `<div class="dash d-decisions">
      <div class="hero"><b class="num"></b><span class="cap">DECISIONS WAITING</span></div>
      <div class="viz due"><div class="pips"></div><div class="axis"><span>TODAY</span><span>+1 WEEK</span><span>+2 WEEKS</span></div></div>
      <div class="card"></div>
      <p class="next"></p>
    </div>`;
    const num = panel.body.querySelector('.num');
    const pips = panel.body.querySelector('.pips');
    const card = panel.body.querySelector('.card');
    const next = panel.body.querySelector('.next');
    const dayOf = (d) => Math.max(0, Math.min(DAYS - 1, Math.round((d.due - studio.today) / 864e5)));

    function act(d, word, fn) {
      fn.call(studio, d.id);
      env.toast(`${word} · ${d.game.name.toUpperCase()}`);
    }

    studio.on(() => {
      const items = studio.decisions;
      const d = items[0];
      num.textContent = items.length;
      pips.innerHTML = Array.from({ length: DAYS }, (_, day) => {
        const here = items.filter((x) => dayOf(x) === day);
        return `<div class="d${day < 4 ? ' soon' : ''}">${here.map((x) => `<i${x === d ? ' class="cur"' : ''}></i>`).join('')}</div>`;
      }).join('');
      card.classList.toggle('clear', !d);
      if (!d) {
        card.textContent = 'NOTHING IS WAITING ON YOU';
        next.textContent = '';
      } else {
        card.innerHTML = `
          <p class="kind"><span>${d.kind}</span><span>DUE ${fmt.inDays(d.due)}</span></p>
          <p class="game" style="color:${d.game.color}">${esc(d.game.name)}</p>
          <p class="what">${esc(d.text)}</p>`;
        const acts = node('div', 'acts');
        acts.append(
          button('APPROVE', '', () => act(d, 'APPROVED', studio.decide)),
          button('DEFER', 'ghost', () => act(d, 'DEFERRED A WEEK', studio.defer)),
          button('OPEN GAME', 'ghost', () => openGame(env, d.game.id)),
        );
        card.append(acts);
        next.innerHTML = items.length > 1 ? '<span>NEXT</span>' + items.slice(1, 4).map((x) => `<span><b>${esc(x.game.name)}</b> ${x.kind}</span>`).join('') : '';
      }
      const soon = items.filter((x) => dayOf(x) < 4).length;
      panel.meta.textContent = soon ? `${soon} DUE THIS WEEK` : '';
      panel.meta.classList.toggle('warn', soon > 0);
    });
  },
};
