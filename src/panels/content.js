import { fmt } from '../agency.js';
import { inbox } from '../inbox.js';
import { makeVoice } from '../voice.js';
import { node, button, esc } from './util.js';

// The content team's work, one sample at a time: what it looks like, what it
// says, where and when it would go out. Approve or reject it, and say why:
// VOICE NOTE listens, writes down what you said and sends it along.
export const content = {
  id: 'content',
  code: '11',
  title: 'CONTENT REVIEW',
  blurb: 'Approve the team’s posts, with voice notes',
  min: true,
  w: 800,
  h: 560,
  home: [800, 470],
  build(panel, env) {
    panel.body.innerHTML = `<div class="dash d-content">
      <div class="ct-shot"></div>
      <div class="ct-info"></div>
      <div class="ct-note"><i>YOUR NOTE</i><p></p></div>
      <div class="ct-acts"></div>
      <p class="next ct-last"></p>
    </div>`;
    const q = (s) => panel.body.querySelector(s);
    const shot = q('.ct-shot');
    const info = q('.ct-info');
    const noteBox = q('.ct-note');
    const noteText = q('.ct-note p');
    const acts = q('.ct-acts');
    const last = q('.ct-last');
    let current = null;
    let live = ''; // what is being heard right now
    let lock = 0;

    const voice = makeVoice({
      onText(text, final) {
        live = final ? '' : text;
        if (final && current) inbox.setNote(current.id, text);
        showNote();
      },
      onState(on) {
        mic.classList.toggle('rec', on);
        mic.textContent = on ? '● LISTENING · PINCH TO STOP' : 'VOICE NOTE';
        noteBox.classList.toggle('rec', on);
        if (!on) live = '';
        showNote();
      },
      onError(code) {
        const why = { unsupported: 'VOICE NOTES NEED CHROME', 'not-allowed': 'MICROPHONE IS BLOCKED FOR THIS PAGE', 'no-speech': 'HEARD NOTHING', 'audio-capture': 'NO MICROPHONE FOUND', network: 'SPEECH SERVICE UNREACHABLE' }[code];
        if (code !== 'aborted') env.toast(why || `VOICE NOTE FAILED · ${String(code).toUpperCase()}`, 2600);
      },
    });

    function showNote() {
      const text = live || current?.note || '';
      noteText.textContent = text ? `“${text}”` : voice.listening ? 'LISTENING…' : 'NONE · PINCH VOICE NOTE AND SAY WHAT YOU THINK';
      noteBox.classList.toggle('has', !!text);
    }

    function verdict(v) {
      if (!current || env.ws.now < lock) return;
      lock = env.ws.now + 650;
      voice.stop();
      if (live) inbox.setNote(current.id, live); // still talking when you decided: keep what was heard
      const s = inbox.review(current.id, v);
      if (s) env.toast(`${v === 'approve' ? 'APPROVED' : 'REJECTED'} · ${s.game.name.toUpperCase()} · ${s.kind}${s.note ? ' · NOTE SENT' : ''}`, 2200);
    }

    const yes = button('APPROVE', 'big yes', () => verdict('approve'));
    const no = button('REJECT', 'big no', () => verdict('reject'));
    const mic = button('VOICE NOTE', 'big ghost mic', () => {
      if (current) voice.toggle();
    });
    acts.append(yes, no, mic);

    inbox.on(() => {
      const s = inbox.samples[0] || null;
      if (s !== current) {
        if (voice.listening) voice.stop();
        live = '';
      }
      current = s;
      panel.body.firstElementChild.classList.toggle('clear', !s);
      if (!s) {
        shot.className = 'ct-shot none';
        shot.innerHTML = '<b>ALL REVIEWED</b>';
        info.innerHTML = '';
      } else {
        shot.className = 'ct-shot ' + s.shape;
        shot.style.setProperty('--hue', s.hue);
        shot.innerHTML = `<div class="frame"><span class="kind">${s.kind}</span>${s.length ? `<span class="len">${s.length}</span>` : ''}<b>${esc(s.line)}</b>${s.length ? '<i class="play"></i>' : ''}<em>${esc(s.game.name)}</em></div>`;
        info.innerHTML = `
          <p class="kind"><span>${s.kind}</span><span>GOES OUT ${fmt.inDays(s.when)}</span></p>
          <p class="game">${esc(s.game.name)}</p>
          <p class="by">BY ${esc(s.by.name.toUpperCase())} · ${esc(s.by.role.toUpperCase())}</p>
          <p class="cap">${esc(s.caption)}</p>
          <p class="plats">${s.platforms.map((p) => `<span>${p}</span>`).join('')}</p>`;
      }
      showNote();
      const r = inbox.reviewed[0];
      last.innerHTML = r ? `LAST · <b>${r.verdict === 'approve' ? 'APPROVED' : 'REJECTED'}</b> ${esc(r.sample.game.name)} ${r.sample.kind}${r.note ? ` · <q>${esc(r.note)}</q>` : ''}` : '';
      const ok = inbox.reviewed.filter((x) => x.verdict === 'approve').length;
      panel.meta.textContent = inbox.samples.length ? `${inbox.samples.length} TO REVIEW${inbox.reviewed.length ? ` · ${ok} APPROVED` : ''}` : 'NOTHING TO REVIEW';
    });
  },
};
