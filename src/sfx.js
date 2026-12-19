// Interface sounds. Each one is a WAV in public/sfx if you have put one there
// (see public/sfx/README.md: the project ships none), and otherwise a small
// synthesised stand-in, so nothing is ever silent.
let ctx = null;
let master = null;
let muted = false;
let loading = false;
const buffers = {};

// name: playback volume (the files are all peak-normalised; bright beeps sit lower)
const SAMPLES = {
  tap: 0.18,
  grab: 0.4,
  release: 0.34,
  tick: 0.26,
  ready: 0.4,
  set: 0.55,
  summon: 0.7,
  pick: 0.34,
  minimise: 0.55,
  close: 0.6,
  expand: 0.6,
  collapse: 0.5,
  split: 0.3,
  reset: 0.34,
  overview: 0.22,
  overviewOff: 0.3,
  engage: 0.7,
};

function ensure() {
  if (ctx) return true;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.8;
  master.connect(ctx.destination);
  return true;
}

function load() {
  if (loading) return;
  loading = true;
  for (const name of Object.keys(SAMPLES)) {
    fetch(`/sfx/${name}.wav`)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status))))
      .then((data) => ctx.decodeAudioData(data))
      .then((buf) => (buffers[name] = buf))
      .catch(() => {}); // the stand-in covers it
  }
}

const live = () => !muted && ctx && ctx.state === 'running';

// Play a sample; false if it isn't there to play.
function sample(name, { rate = 1, vol = 1, delay = 0 } = {}) {
  const buf = buffers[name];
  if (!buf) return false;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = rate;
  const gain = ctx.createGain();
  gain.gain.value = SAMPLES[name] * vol;
  src.connect(gain).connect(master);
  src.start(ctx.currentTime + delay);
  return true;
}

function tone(f0, f1, dur, { type = 'sine', vol = 0.08, delay = 0 } = {}) {
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(f0, t);
  osc.frequency.exponentialRampToValueAtTime(f1, t + dur);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(master);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function whoosh(dur = 0.38, vol = 0.12) {
  const t = ctx.currentTime;
  const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.Q.value = 1.2;
  band.frequency.setValueAtTime(400, t);
  band.frequency.exponentialRampToValueAtTime(3200, t + dur);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(vol, t + dur * 0.3);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(band).connect(gain).connect(master);
  src.start(t);
}

// The stand-ins, by name.
const SYNTH = {
  tap: () => tone(1500, 1300, 0.035, { type: 'square', vol: 0.03 }),
  grab: () => tone(620, 980, 0.07),
  release: () => tone(720, 430, 0.09, { vol: 0.06 }),
  tick: () => tone(1800, 1600, 0.02, { type: 'square', vol: 0.02 }),
  ready: () => tone(900, 1400, 0.08, { vol: 0.05 }),
  set: () => tone(1200, 1500, 0.1, { vol: 0.05 }),
  summon: () => tone(320, 880, 0.2, { type: 'triangle', vol: 0.06 }),
  pick: () => tone(880, 660, 0.12, { vol: 0.05 }),
  minimise: () => whoosh(),
  close: () => (whoosh(0.3, 0.1), tone(300, 90, 0.3, { vol: 0.07 })),
  expand: () => (tone(220, 1320, 0.32, { type: 'triangle', vol: 0.07 }), whoosh(0.4, 0.1)),
  collapse: () => tone(1100, 240, 0.26, { type: 'triangle', vol: 0.06 }),
  split: () => [0, 1, 2].forEach((i) => tone(660 * 1.2 ** i, 660 * 1.2 ** i, 0.1, { vol: 0.05, delay: i * 0.06 })),
  reset: () => [0, 1, 2, 3].forEach((i) => tone(392 * 1.26 ** i, 392 * 1.26 ** i, 0.16, { vol: 0.06, delay: i * 0.07 })),
  overview: () => tone(440, 880, 0.3, { type: 'triangle', vol: 0.06 }),
  overviewOff: () => tone(880, 440, 0.2, { type: 'triangle', vol: 0.05 }),
  engage: () => [0, 1].forEach((i) => tone(520, 520, 0.25, { vol: 0.06, delay: i * 0.3 })),
};

function play(name, opts) {
  if (!live()) return;
  if (!sample(name, opts)) SYNTH[name]?.();
}

let lastTick = 0;

export const sfx = {
  unlock() {
    if (!ensure()) return;
    ctx.resume();
    load();
  },
  toggle() {
    muted = !muted;
    return muted;
  },
  loaded: () => Object.keys(buffers),

  tap: () => play('tap'),
  grab: () => play('grab'),
  release: () => play('release', { rate: 0.9 }),
  // a dial moving one step; `at` (0..1 along its travel) raises the pitch
  tick(at = 0.5) {
    const now = performance.now();
    if (now - lastTick < 38) return; // a fast sweep must not machine-gun
    lastTick = now;
    play('tick', { rate: 0.8 + 0.6 * at });
  },
  set: () => play('set'), // a dial let go at a new value
  ready: () => play('ready'), // a still pinch is ready to be spread
  summon: () => play('summon'), // the panel menu, a panel coming out
  pick: () => play('pick'), // a panel joins the split view
  fling: () => play('minimise'),
  close: () => play('close'),
  expand: () => play('expand'), // full screen
  collapse: () => play('collapse'), // back to the dashboard
  split: () => play('split'),
  recall: () => play('reset'),
  overview: (on) => play(on ? 'overview' : 'overviewOff'),
  engage: () => play('engage'),
};
