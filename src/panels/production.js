import { studio, fmt } from '../studio.js';
import { area } from '../charts.js';
import { esc, tag, gameDash } from './util.js';

// One game's production: how far the milestone it is working on has come and
// when it is due, the open tasks week by week, every milestone on a line, and
// the state of the build.
export const production = {
  id: 'production',
  code: '04',
  title: 'PRODUCTION',
  blurb: 'Milestones, tasks, bugs and the build',
  w: 512,
  h: 372,
  home: [800, 686],
  build(panel, env) {
    const dash = gameDash(
      panel,
      env,
      'd-prod',
      `<div class="hero"></div>
      <div class="viz"><p class="viz-cap">OPEN TASKS · 12 WEEKS</p><div class="plot"></div></div>
      <div class="ms-track"></div>
      <div class="figs"></div>`,
    );
    const hero = dash.querySelector('.hero');
    const plot = dash.querySelector('.plot');
    const track = dash.querySelector('.ms-track');
    const figs = dash.querySelector('.figs');

    studio.on(() => {
      const g = studio.current();
      const m = studio.milestone(g);
      const late = g.slip > 0;
      hero.innerHTML = `<b class="num">${Math.round(m.done * 100)}%</b><span class="cap">${esc(m.name.toUpperCase())} · ${tag(g)}</span><em class="delta${late ? ' warn' : ''}">DUE ${fmt.inDays(m.date)}${late ? ` · ${g.slip} WEEK${g.slip > 1 ? 'S' : ''} BEHIND` : ' · ON SCHEDULE'}</em>`;
      plot.innerHTML = area(g.taskWeeks, { min: 0, max: Math.max(...g.taskWeeks) * 1.15 });
      track.innerHTML = g.milestones
        .map((x) => `<div class="ms ${x.done >= 1 ? 'done' : x === m ? 'now' : ''}"><i></i><b>${esc(x.name)}</b><span>${x.done >= 1 ? 'DONE' : fmt.day(x.date)}</span></div>`)
        .join('');
      const b = g.bugs;
      const age = g.build.days === 0 ? 'TODAY' : `${g.build.days}D AGO`;
      figs.innerHTML = `
        <span><i>OPEN TASKS</i><b>${g.tasks.open}<small> / ${g.tasks.total}</small></b></span>
        <span><i>BLOCKING BUGS</i><b class="${b.blocker ? 'block' : 'ok'}">${b.blocker}<small> / ${b.blocker + b.major + b.minor}</small></b></span>
        <span><i>${g.build.ok ? `BUILD · ${age}` : 'BUILD FAILED'}</i><b class="${g.build.ok ? '' : 'block'}">${esc(g.build.version)}</b></span>
        <span><i>CRASH RATE</i><b class="${g.crash > 2 ? 'risk' : 'ok'}">${g.crash}%</b></span>`;
      panel.meta.textContent = g.health === 'ok' ? 'ON TRACK' : g.reason.toUpperCase();
      panel.meta.classList.toggle('warn', g.health !== 'ok');
    });
  },
};
