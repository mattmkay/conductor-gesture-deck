import { agency, STAGES } from '../agency.js';
import { studioKnob } from './util.js';

// How many games sit in each stage, and whether the 2030 slate meets the
// target on the dial.
export const pipeline = {
  id: 'pipeline',
  code: '04',
  title: 'PIPELINE',
  blurb: 'Stages and the 2030 slate',
  w: 512,
  h: 372,
  home: [800, 686],
  build(panel, env) {
    const max = Math.max(...STAGES.map((s) => s.n));
    panel.body.innerHTML = `<div class="dash d-trio no-more">
      <div class="hero"><b class="num"></b><span class="cap">GAMES SLATED FOR 2030</span><em class="delta"></em></div>
      <div class="viz"><div class="cols">${STAGES.map((s) => `<div class="col s-${s.id}"><div class="rise"><b>${s.n}</b><i style="height:${Math.round((s.n / max) * 72)}%"></i></div><span>${s.short || s.label}</span></div>`).join('')}</div></div>
    </div>`;
    const dash = panel.body.firstChild;
    const num = dash.querySelector('.num');
    const delta = dash.querySelector('.delta');
    const knob = studioKnob(panel, env, 'gamesTarget');
    dash.append(knob.el);

    agency.on(() => {
      const p = agency.plan();
      knob.refresh();
      num.innerHTML = `${p.slated}<em> / ${agency.knobs.gamesTarget}</em>`;
      delta.textContent = p.gap > 0 ? `${p.gap} MORE TO SIGN` : 'TARGET COVERED';
      delta.classList.toggle('warn', p.gap > 0);
      const k = agency.kpis();
      panel.meta.textContent = `${k.risk} AT RISK · ${k.blocked} BLOCKED`;
    });
  },
};
