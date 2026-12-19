import { studio, fmt } from '../studio.js';
import { node, esc, tag } from './util.js';

// The next 12 weeks across every game as a timeline: one dot per date. Pinch the
// timeline and slide to move through the weeks; the list shows what is on from
// that week.
const WEEKS = 12;
const KINDS = [['release', 'RELEASE'], ['milestone', 'MILESTONE'], ['creator', 'MARKETING'], ['fest', 'EVENT']];

export const releases = {
  id: 'releases',
  code: '03',
  title: 'NEXT 12 WEEKS',
  blurb: 'Launches, milestones and marketing dates',
  w: 512,
  h: 372,
  home: [1328, 686],
  build(panel) {
    const next = studio.kpis().next;
    const days = next ? Math.max(0, Math.round((next.release - studio.today) / 864e5)) : null;
    panel.body.innerHTML = `<div class="dash d-releases">
      <div class="hero"><b class="num">${days ?? '—'}</b><span class="cap">${next ? `DAYS TO LAUNCH · ${tag(next)}` : 'NOTHING TO LAUNCH'}</span></div>
      <div class="legend">${KINDS.map(([k, label]) => `<span class="k-${k}"><i></i>${label}</span>`).join('')}</div>
      <div class="viz"><div class="weeks" data-zone="scrub"></div><div class="axis"></div></div>
      <div class="more list"></div>
    </div>`;
    const strip = panel.body.querySelector('.weeks');
    const axis = panel.body.querySelector('.axis');
    const list = panel.body.querySelector('.list');

    const weekOf = (d) => Math.max(0, Math.min(WEEKS - 1, Math.floor((d - studio.today) / (7 * 864e5))));
    const start = (w) => new Date(studio.today.getTime() + w * 7 * 864e5);
    const cols = Array.from({ length: WEEKS }, () => strip.appendChild(node('div', 'wk')));
    for (const e of studio.events) cols[weekOf(e.date)].append(node('i', 'k-' + e.kind));
    axis.innerHTML = [0, 4, 8].map((w) => `<span>${w ? fmt.day(start(w)) : 'THIS WEEK'}</span>`).join('') + `<span>${fmt.day(start(WEEKS))}</span>`;

    let at = 0;
    function render() {
      cols.forEach((c, w) => c.classList.toggle('at', w === at));
      const from = studio.events.filter((e) => weekOf(e.date) >= at);
      list.innerHTML = from
        .slice(0, 12)
        .map((e) => `<div class="ev k-${e.kind}"><i></i><span class="d">${fmt.day(e.date)}</span><b${e.game ? ` style="color:${e.game.color}"` : ''}>${esc(e.game ? e.game.name : e.title)}</b><span class="t">${e.game ? esc(e.title) : ''}</span></div>`)
        .join('');
      panel.meta.textContent = at ? `FROM ${fmt.day(start(at))}` : `${studio.events.length} DATES`;
    }

    // sliding along the timeline picks the week under the hand
    const seek = (hand) => {
      const b = strip.getBoundingClientRect();
      const w = Math.max(0, Math.min(WEEKS - 1, Math.floor(((hand.x - b.left) / b.width) * WEEKS)));
      if (w !== at) (at = w), render();
    };
    panel.zones.scrub = { start: seek, drag: (dx, dy, dt, hand) => seek(hand) };
    render();
  },
};
