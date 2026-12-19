import { studio } from '../studio.js';
import { node, esc, pickGame } from './util.js';

// Who is on what: people per game as columns, then everyone's week as one bar,
// a colour per game. Anyone planned for more than a full week is flagged.
// Quick-pinch a column to turn the deck to that game.
export const team = {
  id: 'team',
  code: '14',
  title: 'TEAM',
  blurb: 'Who is on which game, and who is overloaded',
  min: true,
  w: 800,
  h: 560,
  home: [800, 480],
  build(panel, env) {
    const people = studio.people;
    const over = people.filter((p) => p.load > 1.001);
    const most = Math.max(...studio.games.map((g) => studio.staff(g)), 1);
    panel.body.innerHTML = `<div class="dash d-team">
      <div class="hero"><b class="num">${people.length}</b><span class="cap">PEOPLE · ${studio.games.length} GAMES</span><em class="delta${over.length ? ' warn' : ''}">${over.length ? `${over.length} PLANNED OVER 100%` : 'NOBODY OVERLOADED'}</em></div>
      <div class="viz"><div class="cols"></div></div>
      <div class="tm-list"></div>
    </div>`;
    const cols = panel.body.querySelector('.cols');
    const list = panel.body.querySelector('.tm-list');

    const columns = studio.games.map((g) => {
      const c = node('div', 'col');
      c.dataset.tap = '';
      c.dataset.name = 'game ' + g.name;
      c.style.setProperty('--st', g.color);
      c.innerHTML = `<div class="rise"><b>${studio.staff(g).toFixed(1)}</b><i style="height:${Math.round((studio.staff(g) / most) * 70)}%"></i></div><span>${esc(g.name.toUpperCase())}</span>`;
      c.addEventListener('click', () => pickGame(env, g.id));
      cols.append(c);
      return { id: g.id, el: c };
    });
    list.innerHTML = people
      .map((p) => {
        const segs = studio.games.filter((g) => p.on[g.id]).map((g) => `<u data-g="${g.id}" style="--gc:${g.color};flex:${p.on[g.id]}"></u>`).join('');
        return `<div class="tm-row${p.load > 1.001 ? ' over' : ''}"><b>${esc(p.name)}</b><span class="role">${esc(p.role.toUpperCase())}</span><span class="bar" style="--load:${Math.min(p.load, 1.3) / 1.3}"><span>${segs}</span></span><span class="v">${Math.round(p.load * 100)}%</span></div>`;
      })
      .join('');
    const segs = [...list.querySelectorAll('u')];
    panel.meta.textContent = over.length ? `${over.map((p) => p.name.toUpperCase()).join(' · ')} OVER 100%` : '';
    panel.meta.classList.toggle('warn', over.length > 0);

    studio.on(() => {
      columns.forEach((c) => c.el.classList.toggle('on', c.id === studio.selected));
      segs.forEach((s) => s.classList.toggle('dim', s.dataset.g !== studio.selected));
    });
  },
};
