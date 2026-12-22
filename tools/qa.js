// Gesture QA with simulated hands. Open http://localhost:5183/?fakecam&auto at
// 1600×900 and run in the console:
//   (await import('/tools/qa.js')).run()            // every check, camera at 15 and 30 fps
//   (await import('/tools/qa.js')).run({ only: 'swipe' })
//   (await import('/tools/qa.js')).fuzz({ minutes: 5 })
// The real clock is paused while it runs: time is made up, so nothing is flaky.

const C = () => window.conductor;
const TICK = 10; // ms per screen frame (his screen runs at ~100 fps)

function makeRig(cam) {
  const c = C();
  c.paused = true;
  const rig = {
    cam,
    t: Math.max(performance.now() + 60000, (window.__qaT || 0) + 1000),
    frame: -1,
    // run `ms` of made-up time; fn(k, ms) → the hands the camera sees (k = 0..1)
    go(ms, fn = () => []) {
      const t0 = rig.t;
      const end = t0 + ms;
      while (rig.t < end - 0.001) {
        rig.t += TICK;
        const f = Math.floor(rig.t / cam);
        if (f !== rig.frame) {
          rig.frame = f;
          const hands = fn(Math.min(1, (rig.t - t0) / ms), rig.t - t0) || [];
          c.sim.feed(hands, rig.t);
        }
        c.tick(rig.t, { detect: false });
      }
      window.__qaT = rig.t;
    },
  };
  return rig;
}

const lerp = (a, b, k) => a + (b - a) * k;

export async function run({ only = '', cams = [66, 33], verbose = false } = {}) {
  const c = C();
  const ws = c.ws;
  const P = (id) => ws.byId(id);
  const results = [];
  const KEY = 'conductor.studio.v1';
  const savedDials = localStorage.getItem(KEY); // the dials are turned in here: put them back after
  let rig;
  let group = '';

  let events = [];
  window.__logTap = (type, d) => {
    if (type === 'stat') return;
    const bits = ['panel', 'edge', 'why', 'speed', 'far', 'ms', 'seen', 'drift', 'place', 'lost', 'zone', 'on'].filter((k) => d[k] !== undefined && d[k] !== null).map((k) => `${k}=${d[k]}`);
    events.push(`${type}(${bits.join(' ')})`);
  };
  const check = (name, ok, detail = '') => {
    results.push({ cam: rig.cam, group, name, ok: !!ok, detail: ok && !verbose ? '' : `${detail} · ${events.join(' ')}` });
  };
  const camHands = () => c.gestures.camHands;
  const fullId = () => ws.full?.p.id || null;
  const isOpen = (id) => ws.isOpen(P(id));

  function reset() {
    rig.go(700); // hands gone
    if (ws.overviewOn) ws.setOverview(false, 'qa');
    if (ws.launcher.owner) ws.launcher.close('qa');
    ws.tidy();
    rig.go(900);
    for (const p of ws.panels) if (p.def.min && ws.isOpen(p)) ws.minimise(p, 'qa');
    rig.go(900);
    for (const p of ws.panels) p.keep = null;
    ws.tidy();
    rig.go(1200);
    ws.quietUntil = 0;
    ws.fullQuiet = 0;
  }

  // a point on the panel: 'plain' (nothing to press), 'tap', 'knob'
  function spot(id, kind = 'plain', nth = 0) {
    const p = P(id);
    const r = p.el.getBoundingClientRect();
    let seen = 0;
    for (let iy = 1; iy < 24; iy++)
      for (let ix = 1; ix < 24; ix++) {
        const x = r.left + (r.width * ix) / 24;
        const y = r.top + (r.height * iy) / 24;
        const el = ws.pick(x, y);
        if (!el || !p.el.contains(el)) continue;
        const tap = el.closest('[data-tap]');
        const zone = el.closest('[data-zone]');
        const ok = kind === 'plain' ? !tap && !zone : kind === 'tap' ? !!tap : kind === 'knob' ? zone?.dataset.zone.startsWith('knob-') : false;
        if (ok && seen++ === nth) return { x, y, el: tap || zone || el };
      }
    throw new Error(`no ${kind} spot on ${id}`);
  }
  const knobVal = (el) => el.querySelector('.val b').textContent;
  // which way the dial has room to turn: +1 = slide right, -1 = slide left
  const knobDir = (el) => (/rotate\((-?[\d.]+)/.exec(el.querySelector('.cap').getAttribute('transform') || '')?.[1] > 0 ? -1 : 1);

  // gestures ---------------------------------------------------------------
  const open = (x, y, o = {}) => ({ x, y, ...o });
  const pin = (x, y, o = {}) => ({ x, y, pinch: 1, ...o });
  const rest = (at, ms = 450, o) => rig.go(ms, () => [open(at.x, at.y, o)]);
  // pinch at a point, hold, optionally slide to `to`, then let go (or vanish)
  function pinchAt(at, { hold = 400, to = null, slide = 400, end = 'open', after = 400, jitter = 0, o = {} } = {}) {
    rest(at, 300, o);
    rig.go(hold, () => [pin(at.x + (jitter ? (Math.random() - 0.5) * 2 * jitter : 0), at.y + (jitter ? (Math.random() - 0.5) * 2 * jitter : 0), o)]);
    let last = at;
    if (to) {
      rig.go(slide, (k) => [pin(lerp(at.x, to.x, k), lerp(at.y, to.y, k), o)]);
      rig.go(150, () => [pin(to.x, to.y, o)]);
      last = to;
    }
    if (end === 'open') rig.go(after, () => [open(last.x, last.y, o)]);
    else if (end === 'lost') rig.go(Math.max(after, 1100));
    else if (end === 'hold') rig.go(after, () => [pin(last.x, last.y, o)]);
    return last;
  }

  const want = (name) => !only || name.includes(only);
  const tests = [];
  const test = (name, fn) => tests.push([name, fn]);

  // ── A. pinch and let go: full screen and back ────────────────────────────
  test('full: pinch, hold, let go → full screen', () => {
    const at = spot('wishlists');
    pinchAt(at);
    check('full screen', fullId() === 'wishlists', fullId());
    rig.go(700, () => [open(at.x, at.y)]);
    const r = P('wishlists').el.getBoundingClientRect();
    check('fills the screen', r.width > innerWidth * 0.9 && r.height > innerHeight * 0.8, `${Math.round(r.width)}×${Math.round(r.height)}`);
  });
  test('full: short pinch (250 ms) → full screen', () => {
    pinchAt(spot('money'), { hold: 250 });
    check('full screen', fullId() === 'money', fullId());
  });
  test('full: one garbled frame is not a pinch', () => {
    const at = spot('money');
    rest(at, 400);
    rig.go(rig.cam, () => [pin(at.x, at.y)]);
    rig.go(600, () => [open(at.x, at.y)]);
    check('not full screen', fullId() === null, fullId());
  });
  test('full: pinch, hold, tracking lost at the release → full screen', () => {
    pinchAt(spot('decisions'), { hold: 450, end: 'lost' });
    check('full screen', fullId() === 'decisions', fullId());
  });
  test('full: fingers seen opening, then lost → full screen straight away', () => {
    const at = spot('decisions');
    rest(at, 300);
    rig.go(450, () => [pin(at.x, at.y)]);
    rig.go(rig.cam, () => [open(at.x, at.y)]); // one frame of the release, then gone
    rig.go(320);
    check('full screen within a third of a second', fullId() === 'decisions', fullId());
  });
  test('full: dropout while holding still, hand comes back pinching → still held', () => {
    const at = spot('wishlists');
    const p = P('wishlists');
    rest(at, 300);
    rig.go(400, () => [pin(at.x, at.y)]);
    rig.go(600); // not seen for 0.6 s
    check('still held, not full screen', p.holders.length === 1 && fullId() === null, `${p.holders.length} ${fullId()}`);
    rig.go(300, () => [pin(at.x + 10, at.y)]);
    check('same grip', p.holders.length === 1 && camHands().length === 1, `${p.holders.length} hands ${camHands().length}`);
    rig.go(400, () => [open(at.x + 10, at.y)]);
    check('letting go then makes it full screen', fullId() === 'wishlists', fullId());
  });
  test('full: pinch seen for a moment then lost → nothing', () => {
    const at = spot('decisions');
    rest(at, 400);
    rig.go(rig.cam, () => [pin(at.x, at.y)]);
    rig.go(1200);
    check('not full screen', fullId() === null, fullId());
  });
  test('full: pinch and drag → moves, not full screen', () => {
    const p = P('wishlists');
    const at = spot('wishlists');
    const x0 = p.x;
    pinchAt(at, { to: { x: at.x - 300, y: at.y + 60 } });
    check('not full screen', fullId() === null, fullId());
    check('moved with the hand', Math.abs(p.x - (x0 - 300)) < 60, `dx ${Math.round(p.x - x0)}`);
  });
  test('full: drag, then tracking lost → stays where it was dropped', () => {
    const p = P('wishlists');
    const at = spot('wishlists');
    const x0 = p.x;
    pinchAt(at, { to: { x: at.x - 250, y: at.y }, end: 'lost' });
    check('not full screen', fullId() === null, fullId());
    check('still open', isOpen('wishlists'));
    rig.go(600);
    check('did not fly off', Math.abs(p.x - (x0 - 250)) < 80, `dx ${Math.round(p.x - x0)}`);
  });
  test('full: a trembling hand still counts as in place', () => {
    pinchAt(spot('production'), { hold: 700, jitter: 22 });
    check('full screen', fullId() === 'production', fullId());
  });
  test('full: two hands on a panel is a resize, not full screen', () => {
    const at = spot('games');
    const b = { x: at.x + 260, y: at.y + 40 };
    rig.go(300, () => [open(at.x, at.y), open(b.x, b.y, { flip: true })]);
    rig.go(300, () => [pin(at.x, at.y), open(b.x, b.y, { flip: true })]);
    rig.go(500, () => [pin(at.x, at.y), pin(b.x, b.y, { flip: true })]);
    rig.go(500, () => [open(at.x, at.y), open(b.x, b.y, { flip: true })]);
    check('not full screen', fullId() === null, fullId());
  });
  test('full: quick pinch on a button presses it', () => {
    const at = spot('games', 'tap');
    let clicks = 0;
    const on = () => clicks++;
    at.el.addEventListener('click', on);
    pinchAt(at, { hold: 200 });
    at.el.removeEventListener('click', on);
    check('button pressed once', clicks === 1, clicks);
    check('games not full screen', fullId() !== 'games', fullId());
  });
  test('full: dial pinched but not turned → full screen', () => {
    const at = spot('money', 'knob');
    const v = knobVal(at.el);
    pinchAt(at, { hold: 400 });
    check('full screen', fullId() === 'money', fullId());
    check('dial unchanged', knobVal(at.el) === v, `${v} → ${knobVal(at.el)}`);
  });
  test('full: dial turned → value changes, not full screen', () => {
    const at = spot('money', 'knob');
    const v = knobVal(at.el);
    pinchAt(at, { hold: 200, to: { x: at.x + 140 * knobDir(at.el), y: at.y } });
    check('not full screen', fullId() === null, fullId());
    check('dial changed', knobVal(at.el) !== v, `${v} → ${knobVal(at.el)}`);
  });
  test('full: pinch the full-screen panel → back to the dashboard', () => {
    const p = P('wishlists');
    const home = { x: p.x, y: p.y, s: p.s };
    pinchAt(spot('wishlists'));
    rig.go(900, () => []);
    check('went full screen', fullId() === 'wishlists', fullId());
    pinchAt(spot('wishlists'), { hold: 250 });
    check('back to dashboard', fullId() === null, fullId());
    rig.go(900);
    check('panel back in its place', Math.hypot(p.x - home.x, p.y - home.y) < 3 && Math.abs(p.s - home.s) < 0.01, `${Math.round(p.x - home.x)},${Math.round(p.y - home.y)}`);
    check('others visible again', ws.panels.filter((q) => ws.isOpen(q)).every((q) => +q.el.style.opacity !== 0), '');
  });
  test('full: flicker right after going full screen does not flip back', () => {
    const at = spot('wishlists');
    pinchAt(at, { after: 260 });
    check('went full screen', fullId() === 'wishlists', fullId());
    rig.go(200, () => [pin(at.x, at.y)]);
    rig.go(200, () => [open(at.x, at.y)]);
    check('still full screen', fullId() === 'wishlists', fullId());
  });
  test('full: pinch and hold the full-screen panel → back, release does nothing', () => {
    pinchAt(spot('production'));
    rig.go(900, () => []);
    const at = spot('production');
    rest(at, 300);
    rig.go(650, () => [pin(at.x, at.y)]);
    check('back while still holding', fullId() === null, fullId());
    rig.go(900, () => [pin(at.x, at.y)]);
    rig.go(500, () => [open(at.x, at.y)]);
    check('did not go full again', fullId() === null, fullId());
  });
  test('full: dial works in full screen', () => {
    pinchAt(spot('money'));
    rig.go(900, () => []);
    const at = spot('money', 'knob');
    const v = knobVal(at.el);
    pinchAt(at, { hold: 200, to: { x: at.x + 160 * knobDir(at.el), y: at.y } });
    check('dial changed', knobVal(at.el) !== v, `${v} → ${knobVal(at.el)}`);
    check('still full screen', fullId() === 'money', fullId());
    // and an unturned dial pinch there does not throw you out
    pinchAt(at, { hold: 400 });
    check('unturned dial pinch stays full', fullId() === 'money', fullId());
  });
  test('full: pinch in full screen, tracking lost → back to the dashboard', () => {
    pinchAt(spot('decisions'));
    rig.go(900, () => []);
    pinchAt(spot('decisions'), { hold: 300, end: 'lost' });
    check('back to dashboard', fullId() === null, fullId());
  });
  test('full: tab in the stack — quick pinch opens it, held pinch makes it full screen', () => {
    const chip = () => document.querySelector('.chip[data-chip="targets"]').getBoundingClientRect();
    let b = chip();
    let at = { x: b.left + b.width / 2, y: b.top + b.height / 2 };
    pinchAt(at, { hold: 200 });
    rig.go(700, () => []);
    check('quick pinch: open on the desk', isOpen('targets') && fullId() === null, fullId());
    ws.minimise(P('targets'), 'qa');
    rig.go(900);
    const keep = { ...P('targets').keep };
    b = chip();
    at = { x: b.left + b.width / 2, y: b.top + b.height / 2 };
    pinchAt(at, { hold: 700 });
    check('held pinch: full screen', fullId() === 'targets', fullId());
    rig.go(900, () => []);
    pinchAt(spot('targets'), { hold: 250 });
    rig.go(900);
    check('back on the desk, not at the stack', fullId() === null && Math.hypot(P('targets').x - keep.x, P('targets').y - keep.y) < 4, `${Math.round(P('targets').x)},${Math.round(P('targets').y)} vs ${Math.round(keep.x)},${Math.round(keep.y)}`);
  });
  test('full: in split view a pinch-and-let-go goes full and comes back to its slot', () => {
    ws.swipe('right', P('money'), 'qa');
    rig.go(900);
    ws.tileIn(P('wishlists'));
    rig.go(900);
    const p = P('wishlists');
    const slot = { x: p.x, y: p.y, w: p.w, h: p.h };
    pinchAt(spot('wishlists'));
    check('full screen', fullId() === 'wishlists', fullId());
    rig.go(900, () => []);
    pinchAt(spot('wishlists'), { hold: 250 });
    rig.go(900);
    check('back in split view', fullId() === null && !!ws.split && p.tiled, `${fullId()} split ${!!ws.split}`);
    check('same slot', Math.hypot(p.x - slot.x, p.y - slot.y) < 4, `${Math.round(p.x - slot.x)},${Math.round(p.y - slot.y)}`);
  });
  test('full: the cue shows while a pinch is in place, and goes when dragged', () => {
    const at = spot('wishlists');
    rest(at, 300);
    rig.go(350, () => [pin(at.x, at.y)]);
    check('cue on', P('wishlists').el.classList.contains('spread-ready'));
    rig.go(500, (k) => [pin(at.x + 300 * k, at.y)]);
    check('cue off once dragged', !P('wishlists').el.classList.contains('spread-ready'));
    rig.go(400, () => [open(at.x + 300, at.y)]);
    check('not full screen', fullId() === null, fullId());
  });

  // ── A2. buttons, and the two review panels ──────────────────────────────
  const centre = (el) => {
    const b = el.getBoundingClientRect();
    return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
  };
  const show = (id) => {
    ws.open(id);
    rig.go(900);
    return P(id);
  };
  test('press: an unhurried pinch (0.9 s) on a button still presses it', () => {
    const at = spot('decisions', 'tap');
    let clicks = 0;
    const on = () => clicks++;
    at.el.addEventListener('click', on);
    pinchAt(at, { hold: 900, jitter: 10 });
    at.el.removeEventListener('click', on);
    check('pressed once', clicks === 1, clicks);
    check('not full screen', fullId() === null, fullId());
  });
  test('press: pinch on a button, then tracking lost → still pressed', () => {
    const at = spot('decisions', 'tap');
    let clicks = 0;
    const on = () => clicks++;
    at.el.addEventListener('click', on);
    pinchAt(at, { hold: 400, end: 'lost' });
    at.el.removeEventListener('click', on);
    check('pressed once', clicks === 1, clicks);
  });
  test('press: pinch a button and drag away → not pressed', () => {
    const at = spot('decisions', 'tap');
    let clicks = 0;
    const on = () => clicks++;
    at.el.addEventListener('click', on);
    pinchAt(at, { hold: 200, to: { x: at.x + 240, y: at.y - 80 } });
    at.el.removeEventListener('click', on);
    check('not pressed', clicks === 0, clicks);
  });
  // A relaxed hand rests with thumb and finger nearly touching, and presses with a
  // small squeeze that never opens wide (the 22 Dec session logs). fakeHand pinch
  // 0.72 ≈ a gap of 0.34 (resting), 0.8 ≈ 0.25, 0.93 ≈ 0.12 (squeezed).
  const half = (at, amt = 0.72, o = {}) => ({ x: at.x, y: at.y, pinch: amt, ...o });
  const taps = () => events.filter((e) => e.startsWith('tap(')).length;
  const pinches = () => events.filter((e) => e.startsWith('pinch(')).length;
  test('press: a small squeeze from a half-closed hand, then relaxed again, presses the button', () => {
    const at = spot('games', 'tap'); // (a game card: pressing it uses nothing up)
    let clicks = 0;
    const on = () => clicks++;
    at.el.addEventListener('click', on);
    rig.go(600, () => [half(at)]);
    check('(resting half closed is not a pinch)', pinches() === 0 && !camHands()[0]?.pinch, `${pinches()} pinches`);
    rig.go(180, () => [half(at, 0.93)]);
    rig.go(500, () => [half(at)]);
    at.el.removeEventListener('click', on);
    check('pressed once', clicks === 1, clicks);
    check('the hand is not left pinching', camHands()[0]?.pinch === false, camHands()[0]?.pinch);
    check('not full screen', fullId() === null, fullId());
  });
  test('press: three squeezes in a row on a game card are three presses', () => {
    const card = P('games').el.querySelector('.gcard');
    const at = centre(card);
    rig.go(500, () => [half(at)]);
    for (let i = 0; i < 3; i++) {
      rig.go(170, () => [half(at, 0.93)]);
      rig.go(330, () => [half(at, 0.76)]);
    }
    check('three presses', taps() === 3, `${taps()} taps`);
    check('games not full screen', fullId() === null, fullId());
  });
  test('press: a half-closed hand drifting across the pinch line grabs nothing', () => {
    const at = spot('money');
    rig.go(2400, (k, ms) => [half(at, 0.765 + 0.03 * Math.sin(ms / 260))]); // the gap wanders 0.27–0.33
    check('no pinch', pinches() === 0, `${pinches()} pinches`);
    rig.go(500, () => [open(at.x, at.y)]);
    check('not full screen', fullId() === null, fullId());
  });
  test('press: a hand that arrived half closed can still press by squeezing', () => {
    const at = spot('games', 'tap');
    let clicks = 0;
    const on = () => clicks++;
    at.el.addEventListener('click', on);
    rig.go(1700, () => [half(at, 0.85)]); // a gap of 0.2: it reads as a pinch from the start, and outlasts a press
    check('(it began as a pinch)', pinches() >= 1, `${pinches()} pinches`);
    rig.go(180, () => [half(at, 0.97)]);
    rig.go(500, () => [half(at, 0.81)]);
    at.el.removeEventListener('click', on);
    check('pressed once', clicks === 1, clicks);
    check('not full screen', fullId() === null, fullId());
  });
  test('press: a carried panel is not dropped when the hand relaxes on the way', () => {
    const p = P('wishlists');
    const at = spot('wishlists');
    const x0 = p.x;
    rest(at, 300);
    rig.go(300, () => [pin(at.x, at.y)]);
    rig.go(400, (k) => [pin(at.x + 180 * k, at.y)]);
    rig.go(900, () => [half({ x: at.x + 180, y: at.y }, 0.76)]); // pausing, fingers relaxed to a gap of 0.29
    check('still in the hand', p.holders.length === 1, p.holders.length);
    rig.go(400, (k) => [half({ x: at.x + 180 + 180 * k, y: at.y }, 0.8)]);
    rig.go(200, () => [half({ x: at.x + 360, y: at.y }, 0.8)]);
    check('it came all the way', Math.abs(p.x - x0 - 360) < 40, Math.round(p.x - x0));
    rig.go(500, () => [open(at.x + 360, at.y)]);
    check('let go once the hand opens', p.holders.length === 0, p.holders.length);
    check('not full screen', fullId() === null, fullId());
  });
  test('games: a quick pinch on a card turns the whole deck to that game', () => {
    const studio = c.studio;
    const before = studio.selected;
    const other = studio.games.find((g) => g.id !== before);
    const card = [...P('games').el.querySelectorAll('.gcard')].find((el) => el.dataset.name === other.name);
    const r = card.getBoundingClientRect();
    pinchAt({ x: r.left + r.width / 2, y: r.top + r.height / 2 }, { hold: 200 });
    const cap = (id) => P(id).el.querySelector('.hero .cap').textContent;
    check('the deck is on the pinched game', studio.selected === other.id, studio.selected);
    check('wishlists follows', cap('wishlists').includes(other.name.toUpperCase()), cap('wishlists'));
    check('money follows', cap('money').includes(other.name.toUpperCase()), cap('money'));
    check('production follows', cap('production').includes(other.name.toUpperCase()), cap('production'));
    check('not full screen', fullId() === null, fullId());
    const row = [...P('wishlists').el.querySelectorAll('.meter-row')].find((el) => el.dataset.id === before);
    const rr = row.getBoundingClientRect();
    pinchAt({ x: rr.left + rr.width * 0.2, y: rr.top + rr.height / 2 }, { hold: 200 });
    check('a row on wishlists switches back', studio.selected === before, studio.selected);
  });
  test('creators: ACCEPT and REJECT answer the request under the hand', () => {
    const inbox = c.inbox;
    const p = show('creators');
    const n = inbox.requests.length;
    const first = inbox.requests[0];
    pinchAt(centre(p.el.querySelector('.cr-row .act.yes')), { hold: 350 });
    check('first request accepted', inbox.answered[0]?.req === first && inbox.answered[0].verdict === 'accept', inbox.answered[0]?.req.name);
    check('one fewer waiting', inbox.requests.length === n - 1, inbox.requests.length);
    check('not full screen', fullId() === null, fullId());
    rig.go(800);
    const second = inbox.requests[1];
    pinchAt(centre(p.el.querySelectorAll('.cr-row')[1].querySelector('.act.no')), { hold: 700 });
    check('second row rejected', inbox.answered[0]?.req === second && inbox.answered[0].verdict === 'reject', inbox.answered[0]?.req.name);
    // a second press straight after, while the rows are moving up, does nothing
    const m = inbox.requests.length;
    const at = centre(p.el.querySelector('.cr-row .act.no'));
    rig.go(120, () => [pin(at.x, at.y)]);
    rig.go(200, () => [open(at.x, at.y)]);
    rig.go(200, () => [pin(at.x, at.y)]);
    rig.go(200, () => [open(at.x, at.y)]);
    check('at most one more answered', inbox.requests.length >= m - 1, m - inbox.requests.length);
  });
  test('content: voice note is written down and sent with the verdict', () => {
    const inbox = c.inbox;
    const p = show('content');
    const real = [window.SpeechRecognition, window.webkitSpeechRecognition];
    class Fake {
      start() {
        Fake.cur = this;
        this.onstart();
      }
      stop() {
        this.onend();
      }
    }
    window.SpeechRecognition = window.webkitSpeechRecognition = Fake;
    const sample = inbox.samples[0];
    const mic = p.el.querySelector('.act.mic');
    pinchAt(centre(mic), { hold: 350 });
    check('listening', mic.classList.contains('rec'), mic.textContent);
    Fake.cur.onresult({ results: [Object.assign([{ transcript: 'make the logo bigger' }], { isFinal: false })] });
    check('words show while you talk', p.el.querySelector('.ct-note p').textContent.includes('make the logo bigger'), p.el.querySelector('.ct-note p').textContent);
    rig.go(800);
    pinchAt(centre(mic), { hold: 350 });
    check('stopped', !mic.classList.contains('rec'), mic.textContent);
    check('note kept on the sample', sample.note === 'make the logo bigger', sample.note);
    rig.go(800);
    pinchAt(centre(p.el.querySelector('.act.no')), { hold: 350 });
    [window.SpeechRecognition, window.webkitSpeechRecognition] = real;
    const r = inbox.reviewed[0];
    check('rejected with the note', r?.sample === sample && r.verdict === 'reject' && r.note === 'make the logo bigger', JSON.stringify(r && { v: r.verdict, n: r.note }));
    check('next sample is up, with no note', inbox.samples[0] !== sample && !inbox.samples[0].note && !p.el.querySelector('.ct-note').classList.contains('has'), '');
    rig.go(800);
    const next = inbox.samples[0];
    pinchAt(centre(p.el.querySelector('.act.yes')), { hold: 350 });
    check('approve works without a note', inbox.reviewed[0]?.sample === next && inbox.reviewed[0].verdict === 'approve', '');
    check('not full screen', fullId() === null, fullId());
  });

  // ── B. swipes, and hands lost mid-swipe ──────────────────────────────────
  // rest on the panel, sweep at `speed` px/s for `ms`, then vanish (or carry on off the screen)
  function sweep(id, { dx = 0, dy = 0, speed, ms = 220, from = null, then = 'lost', o = {}, restMs = 450 }) {
    const at = from || spot(id);
    rest(at, restMs, o);
    const d = (speed * ms) / 1000;
    const to = { x: at.x + dx * d, y: at.y + dy * d };
    rig.go(ms, (k) => [open(lerp(at.x, to.x, k), lerp(at.y, to.y, k), o)]);
    if (then === 'lost') rig.go(700);
    else if (then === 'stop') rig.go(700, () => [open(to.x, to.y, o)]);
    return to;
  }
  test('swipe: moving left mid-screen, then lost → minimise', () => {
    sweep('wishlists', { dx: -1, speed: 1200 });
    check('minimised', P('wishlists').mini === true && !isOpen('wishlists'));
    check('nothing else went', ['games', 'money', 'decisions', 'production', 'releases'].every(isOpen));
  });
  test('swipe: slow drift left mid-screen, then lost → nothing', () => {
    sweep('wishlists', { dx: -1, speed: 380 });
    check('still open', isOpen('wishlists'));
  });
  test('swipe: easy speed near the left edge, then lost → minimise', () => {
    const p = P('games');
    const r = p.el.getBoundingClientRect();
    const at = spot('games');
    check('(panel is near the left edge)', r.left < innerWidth * 0.2, Math.round(r.left));
    sweep('games', { dx: -1, speed: 560, from: { x: Math.min(at.x, innerWidth * 0.2), y: at.y } });
    check('minimised', !isOpen('games'));
  });
  test('swipe: a twitch left (under 0.1 s), then lost → nothing', () => {
    sweep('wishlists', { dx: -1, speed: 1500, ms: 50 });
    check('still open', isOpen('wishlists'));
  });
  test('swipe: lost while still → nothing', () => {
    rest(spot('wishlists'), 800);
    rig.go(700);
    check('all open', ['games', 'wishlists', 'money', 'decisions', 'production', 'releases'].every(isOpen));
  });
  test('swipe: moving left, then stops in view → nothing', () => {
    sweep('wishlists', { dx: -1, speed: 1200, then: 'stop' });
    check('still open', isOpen('wishlists'));
  });
  const SIX = ['games', 'wishlists', 'money', 'decisions', 'production', 'releases'];
  // leave one panel on the screen
  const alone = (id) => {
    for (const q of SIX) if (q !== id) ws.minimise(P(q), 'qa');
    rig.go(900);
  };
  // a point on the panel in the middle band of the screen, so a sweep ends well inside it
  const mid = (id) => {
    const at = spot(id);
    return { x: at.x, y: Math.min(Math.max(at.y, innerHeight * 0.45), innerHeight * 0.6) };
  };
  test('swipe: moving up mid-screen, then lost → close', () => {
    const lower = SIX.map((id) => [id, P(id).el.getBoundingClientRect()]).sort((a, b) => b[1].bottom - a[1].bottom)[0][0];
    const r = P(lower).el.getBoundingClientRect();
    const at = spot(lower);
    const from = { x: at.x, y: Math.max(at.y, Math.min(r.bottom - 40, innerHeight * 0.72)) };
    sweep(lower, { dy: -1, speed: 1300, from });
    check('closed', !isOpen(lower) && P(lower).closed === true, `${lower} open ${isOpen(lower)} closed ${P(lower).closed}`);
    check('nothing else went', SIX.filter((id) => id !== lower).every(isOpen));
  });
  test('swipe: rising slowly mid-screen, then lost → nothing', () => {
    const lower = SIX.map((id) => [id, P(id).el.getBoundingClientRect()]).sort((a, b) => b[1].bottom - a[1].bottom)[0][0];
    const r = P(lower).el.getBoundingClientRect();
    const at = spot(lower);
    sweep(lower, { dy: -1, speed: 600, from: { x: at.x, y: Math.max(at.y, Math.min(r.bottom - 40, innerHeight * 0.72)) } });
    check('all open', SIX.every(isOpen));
  });
  test('swipe: a hand resting by the top edge that slips off the top → nothing', () => {
    const x = 700;
    const y = innerHeight * 0.165; // on the top of the upper row of panels
    rig.go(2500, () => [open(x, y)]);
    check('(resting on a panel up there)', !!camHands()[0]?.on && isOpen(camHands()[0].on.p.id), 'none');
    rig.go(400, (k) => [open(x, y - 260 * k)]);
    rig.go(700);
    check('all open', SIX.every(isOpen));
  });
  test('swipe: moving down fast with several panels open → nothing', () => {
    sweep('money', { dy: 1, speed: 1300 });
    check('all open', SIX.every(isOpen));
    check('not full screen', fullId() === null, fullId());
  });
  test('swipe: moving down with one panel on the screen, then lost → that panel full screen', () => {
    alone('money');
    sweep('money', { dy: 1, speed: 1300 });
    check('full screen', fullId() === 'money', fullId());
    check('still open', isOpen('money'));
  });
  test('swipe: down off the bottom beside the one panel (not on it) → that panel full screen', () => {
    alone('money');
    const r = P('money').el.getBoundingClientRect();
    const x = r.left > innerWidth - r.right ? r.left / 2 : (r.right + innerWidth) / 2;
    rest({ x, y: innerHeight * 0.5 }, 450);
    rig.go(300, (k) => [open(x, lerp(innerHeight * 0.5, innerHeight + 90, k))]);
    rig.go(500);
    check('full screen', fullId() === 'money', fullId());
  });
  test('swipe: sinking slowly with one panel on the screen → nothing', () => {
    alone('money');
    sweep('money', { dy: 1, speed: 600, from: mid('money') });
    check('not full screen', fullId() === null, fullId());
    check('still open', isOpen('money'));
  });
  test('swipe: down when the panel is already full screen → stays full, nothing closes', () => {
    pinchAt(spot('money'));
    check('(full screen)', fullId() === 'money', fullId());
    rig.go(900, () => [open(800, 450)]);
    rig.go(220, (k) => [open(800, 450 + 290 * k)]);
    rig.go(700);
    check('still full screen', fullId() === 'money', fullId());
    check('still open', isOpen('money'));
  });
  test('swipe: up when a panel is full screen → it closes and the dashboard is back', () => {
    pinchAt(spot('money'));
    check('(full screen)', fullId() === 'money', fullId());
    rig.go(900, () => [open(800, 520)]);
    rig.go(220, (k) => [open(800, 520 - 290 * k)]);
    rig.go(900);
    check('closed', !isOpen('money') && P('money').closed === true);
    check('dashboard back', fullId() === null && SIX.filter((id) => id !== 'money').every(isOpen), fullId());
  });
  test('swipe: a hand lying low that slips off the bottom → nothing', () => {
    const y = innerHeight * 0.9;
    rig.go(2500, () => [open(700, y)]);
    rig.go(400, (k) => [open(700, y + 260 * k)]);
    rig.go(700);
    check('all open', ['games', 'wishlists', 'money', 'decisions', 'production', 'releases'].every(isOpen));
    check('not full screen', fullId() === null, fullId());
  });
  test('swipe: a hand lying low slips off the bottom with one panel on the screen → nothing', () => {
    alone('money');
    const y = innerHeight * 0.9;
    rig.go(2500, () => [open(700, y)]);
    rig.go(400, (k) => [open(700, y + 260 * k)]);
    rig.go(700);
    check('not full screen', fullId() === null, fullId());
  });
  test('swipe: moving right mid-screen, then lost → split view', () => {
    sweep('wishlists', { dx: 1, speed: 1300 });
    check('split view with wishlists', !!ws.split && (ws.split.right.includes(P('wishlists')) || ws.split.left === P('wishlists')), `split ${!!ws.split}`);
  });
  test('swipe: off the left edge while tracked → minimise', () => {
    const at = spot('games');
    rest(at, 450);
    rig.go(350, (k) => [open(lerp(at.x, -80, k), at.y)]);
    rig.go(500);
    check('minimised', !isOpen('games'));
  });
  test('swipe: holding a panel and swiping left, lost on the way → minimise it', () => {
    const at = spot('production');
    rest(at, 300);
    rig.go(300, () => [pin(at.x, at.y)]);
    rig.go(240, (k) => [pin(at.x - 330 * k, at.y)]);
    rig.go(700);
    check('minimised', !isOpen('production'));
    check('not full screen', fullId() === null, fullId());
  });
  test('swipe: holding a dial and swiping left → dial goes back, panel minimised', () => {
    const at = spot('money', 'knob');
    const v = knobVal(at.el);
    rest(at, 300);
    rig.go(250, () => [pin(at.x, at.y)]);
    rig.go(260, (k) => [pin(at.x - 380 * k, at.y)]);
    rig.go(700);
    check('dial back to its value', knobVal(at.el) === v, `${v} → ${knobVal(at.el)}`);
    check('minimised', !isOpen('money'));
  });
  test('swipe: a hand lost for a moment mid-move, then carries on → one hand, nothing fired', () => {
    const at = spot('wishlists');
    rest(at, 450);
    rig.go(150, (k) => [open(at.x - 60 * k, at.y)]);
    const ids = camHands().map((h) => h.id).join();
    rig.go(rig.cam * 1.2); // one missed frame
    rig.go(300, (k) => [open(at.x - 60 - 40 * k, at.y)]);
    rig.go(500, () => [open(at.x - 100, at.y)]);
    check('same hand', camHands().map((h) => h.id).join() === ids, `${ids} → ${camHands().map((h) => h.id).join()}`);
    check('still open', isOpen('wishlists'));
  });
  test('swipe: lost mid-move well inside the screen, back within 0.2 s → nothing', () => {
    const at = spot('wishlists');
    rest(at, 450);
    rig.go(220, (k) => [open(at.x + 260 * k, at.y)]); // wishlists is in the middle: this ends far from any edge
    rig.go(rig.cam * 2); // two or three camera frames missed
    rig.go(500, (k) => [open(at.x + 320 + 100 * k, at.y)]);
    rig.go(400, () => [open(at.x + 420, at.y)]);
    check('no split view, all open', !ws.split && isOpen('wishlists') && isOpen('money'), `split ${!!ws.split}`);
  });
  test('swipe: fires once when the hand comes back', () => {
    sweep('wishlists', { dx: -1, speed: 1200, then: 'none' });
    rig.go(250);
    const at = spot('money');
    rig.go(600, () => [open(at.x, at.y)]);
    rig.go(600);
    check('wishlists minimised', !isOpen('wishlists'));
    check('money untouched', isOpen('money'));
  });
  test('swipe: a hand flying past (never resting) and lost → nothing', () => {
    rig.go(500, (k) => [open(lerp(1500, 500, k), 450)]);
    rig.go(700);
    check('all open, no split', !ws.split && ['games', 'wishlists', 'money', 'decisions', 'production', 'releases'].every(isOpen));
    rig.go(500, (k) => [open(lerp(300, 1250, k), 450)]);
    rig.go(700);
    check('fast pass right: no split', !ws.split, '');
  });
  test('swipe: tracker jumps across the screen, then lost → nothing', () => {
    const at = spot('wishlists');
    rest(at, 450);
    rig.go(rig.cam * 2.2, (k, ms) => [open(at.x - (ms > rig.cam ? 420 : 0), at.y)]);
    rig.go(700);
    check('still open', isOpen('wishlists'));
  });
  test('swipe: both hands going apart (a shrug starting) → nothing', () => {
    const a = spot('games');
    const b = spot('money');
    rig.go(450, () => [open(a.x, a.y), open(b.x, b.y, { flip: true })]);
    rig.go(220, (k) => [open(a.x - 260 * k, a.y), open(b.x + 260 * k, b.y, { flip: true })]);
    rig.go(700);
    check('all open, no split', !ws.split && ['games', 'wishlists', 'money', 'decisions', 'production', 'releases'].every(isOpen));
  });
  test('swipe: jittery still hand lost → nothing (20 tries)', () => {
    let bad = 0;
    for (let i = 0; i < 20; i++) {
      const at = spot('wishlists');
      rig.go(500, () => [open(at.x + (Math.random() - 0.5) * 36, at.y + (Math.random() - 0.5) * 36)]);
      rig.go(600);
      if (!['games', 'wishlists', 'money', 'decisions', 'production', 'releases'].every(isOpen) || ws.split || fullId()) bad++;
    }
    check('nothing fired', bad === 0, bad);
  });

  // ── C. tracking dropouts ────────────────────────────────────────────────
  test('tracking: the same hand reported twice is one hand', () => {
    const at = spot('wishlists');
    const p = P('wishlists');
    const x0 = p.x;
    rig.go(400, () => [open(at.x, at.y), open(at.x + 14, at.y + 9)]);
    check('one hand', camHands().length === 1, camHands().length);
    rig.go(300, () => [pin(at.x, at.y), pin(at.x + 14, at.y + 9)]);
    rig.go(500, (k) => [pin(at.x + 250 * k, at.y), pin(at.x + 250 * k + 14, at.y + 9)]);
    rig.go(400, () => [open(at.x + 250, at.y)]);
    check('drag still works', Math.abs(p.x - x0 - 250) < 60, Math.round(p.x - x0));
    check('still one hand', camHands().length === 1, camHands().length);
  });
  test('tracking: a held panel survives a 300 ms dropout', () => {
    const at = spot('wishlists');
    const p = P('wishlists');
    const x0 = p.x;
    rest(at, 300);
    rig.go(300, () => [pin(at.x, at.y)]);
    rig.go(300, (k) => [pin(at.x + 150 * k, at.y)]);
    rig.go(300);
    check('still held', p.holders.length === 1, p.holders.length);
    rig.go(300, (k) => [pin(at.x + 150 + 150 * k, at.y)]);
    rig.go(400, () => [open(at.x + 300, at.y)]);
    check('followed the hand to the end', Math.abs(p.x - x0 - 300) < 60, Math.round(p.x - x0));
    check('not full screen', fullId() === null, fullId());
  });
  test('tracking: a fast hand keeps its identity across a gap', () => {
    const at = { x: 300, y: 400 };
    rest(at, 400);
    rig.go(200, (k) => [open(at.x + 300 * k, at.y)]); // 1500 px/s
    const id = camHands()[0]?.id;
    rig.go(200);
    rig.go(300, (k) => [open(at.x + 600 + 100 * k, at.y)]);
    check('same hand', camHands().length === 1 && camHands()[0].id === id, `${id} → ${camHands().map((h) => h.id)}`);
  });
  test('tracking: two hands, one drops out briefly → both keep their identity', () => {
    const a = { x: 500, y: 450 };
    const b = { x: 1100, y: 450 };
    rig.go(500, () => [open(a.x, a.y), open(b.x, b.y, { flip: true })]);
    const ids = camHands().map((h) => h.id).sort().join();
    rig.go(300, () => [open(a.x, a.y)]);
    rig.go(400, () => [open(a.x, a.y), open(b.x, b.y, { flip: true })]);
    check('same two hands', camHands().map((h) => h.id).sort().join() === ids, `${ids} → ${camHands().map((h) => h.id)}`);
  });

  // ── D. the rest of the deck still works ──────────────────────────────────
  test('deck: closing the hand minimises the panel', () => {
    const at = spot('production');
    rest(at, 500);
    rig.go(500, () => [open(at.x, at.y, { pose: 'fist' })]);
    rig.go(500);
    check('minimised', !isOpen('production'));
  });
  test('deck: a closing hand that reads as a pinch first still minimises', () => {
    const at = spot('production');
    rest(at, 500);
    rig.go(330, () => [pin(at.x, at.y)]);
    rig.go(500, () => [open(at.x, at.y, { pose: 'fist' })]);
    rig.go(500);
    check('minimised', !isOpen('production'));
    check('not full screen', fullId() === null, fullId());
  });
  test('deck: two fingers held opens the menu, pinch on an item opens that panel', () => {
    rig.go(900, () => [open(800, 470, { pose: 'two' })]);
    check('menu open', !!ws.launcher.owner);
    // 'targets' is the first item, straight up
    const to = { x: 800, y: 280 };
    rig.go(400, (k) => [open(lerp(800, to.x, k), lerp(470, to.y, k))]);
    rig.go(600, () => [open(to.x, to.y)]);
    check('targets open', isOpen('targets'));
    check('not full screen', fullId() === null, fullId());
  });
  test('deck: shrug shows the overview, and it goes 500 ms after', () => {
    const l = { x: 380, y: 480, rot: -Math.PI / 2 };
    const r = { x: 1220, y: 480, rot: Math.PI / 2, flip: true };
    rig.go(500, () => [open(l.x, l.y, l), open(r.x, r.y, r)]);
    check('overview on', ws.overviewOn === true);
    rig.go(300, () => [open(l.x, 500), open(r.x, 500, { flip: true })]);
    check('still on at 300 ms', ws.overviewOn === true);
    rig.go(400, () => [open(l.x, 500), open(r.x, 500, { flip: true })]);
    check('off after 500 ms', ws.overviewOn === false);
    rig.go(300, (k) => [open(l.x, 500 + 500 * k), open(r.x, 500 + 500 * k, { flip: true })]);
    rig.go(700);
    check('hands dropping afterwards close nothing', ['games', 'wishlists', 'money', 'decisions', 'production', 'releases'].every(isOpen));
    check('…and nothing goes full screen', fullId() === null, fullId());
  });
  test('deck: two hands stretch a panel', () => {
    const p = P('wishlists');
    const at = spot('wishlists');
    const s0 = p.s;
    const b = { x: at.x + 200, y: at.y };
    rig.go(300, () => [open(at.x, at.y), open(b.x, b.y, { flip: true })]);
    rig.go(350, () => [pin(at.x, at.y), pin(b.x, b.y, { flip: true })]);
    rig.go(500, (k) => [pin(at.x - 80 * k, at.y), pin(b.x + 80 * k, b.y, { flip: true })]);
    rig.go(400, () => [open(at.x - 80, at.y), open(b.x + 80, b.y, { flip: true })]);
    check('bigger', p.s > s0 * 1.3, `${s0.toFixed(2)} → ${p.s.toFixed(2)}`);
    check('not full screen', fullId() === null, fullId());
  });
  test('deck: right swipe at the edge opens the split view, a pick fills it, a drag swaps', () => {
    const at = spot('money');
    rest(at, 450);
    rig.go(300, (k) => [open(lerp(at.x, innerWidth + 90, k), at.y)]);
    rig.go(600);
    check('split view on money', !!ws.split && ws.split.right.includes(P('money')), `split ${!!ws.split}`);
    rig.go(600);
    const tile = document.querySelector('.panel[data-panel="picker"] [data-tap]');
    if (!tile) return check('picker tile found', false);
    const b = tile.getBoundingClientRect();
    pinchAt({ x: b.left + b.width / 2, y: b.top + b.height / 2 }, { hold: 200 });
    rig.go(900);
    check('picked panel is on the left', !!ws.split?.left && ws.split.left.tiled, ws.split?.left?.id);
    check('not full screen', fullId() === null, fullId());
    const L = ws.split.left;
    const R = ws.split.right[0];
    const from = spot(L.id);
    const to = spot(R.id);
    pinchAt(from, { hold: 250, to, slide: 500 });
    rig.go(900);
    check('swapped', ws.split.left === R && ws.split.right.includes(L), `${ws.split.left?.id} | ${ws.split.right.map((q) => q.id)}`);
  });
  test('deck: top swipe closes, bottom swipe closes nothing, left swipe minimises (off the screen, tracked)', () => {
    let at = spot('decisions');
    rest(at, 450);
    rig.go(300, (k) => [open(at.x, lerp(at.y, innerHeight + 90, k))]);
    rig.go(500);
    check('bottom: decisions still open', isOpen('decisions'));
    check('bottom: not full screen', fullId() === null, fullId());
    at = spot('decisions');
    rest(at, 450);
    rig.go(300, (k) => [open(at.x, lerp(at.y, -90, k))]);
    rig.go(500);
    check('top: decisions closed', !isOpen('decisions') && P('decisions').closed === true);
    at = spot('games');
    rest(at, 450);
    rig.go(300, (k) => [open(lerp(at.x, -90, k), at.y)]);
    rig.go(500);
    check('games minimised', !isOpen('games') && P('games').mini);
  });

  for (const cam of cams) {
    rig = makeRig(cam);
    for (const [name, fn] of tests) {
      if (!want(name)) continue;
      group = name;
      try {
        reset();
        events = [];
        fn();
      } catch (err) {
        check('ran without error', false, err.stack || err);
      }
    }
    reset();
  }
  c.paused = false;
  window.__logTap = null;
  await new Promise((r) => setTimeout(r, 700));
  savedDials === null ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, savedDials);
  const failed = results.filter((r) => !r.ok);
  return { checks: results.length, failed: failed.length, fails: failed.map((r) => `[${r.cam}ms] ${r.group} — ${r.name}: ${r.detail}`) };
}

// Random hands for a while: wandering, pinching, dragging, dropping out. Looks
// for crashes and broken state, and counts what fired.
export async function fuzz({ minutes = 3, cam = 66, seed = 1, pinches = true } = {}) {
  const c = C();
  const ws = c.ws;
  let s = seed >>> 0;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const rig = makeRig(cam);
  const problems = [];
  const hands = [0, 1].map((i) => ({ x: 500 + i * 600, y: 450, tx: 500 + i * 600, ty: 450, pinch: 0, pose: 'open', on: i === 0, flip: i === 1, until: 0, drop: 0 }));
  const end = rig.t + minutes * 60000;
  const before = { full: 0, min: 0, close: 0, split: 0 };
  const count = { ...before };
  let lastFull = null;
  let lastSplit = false;
  const wasOpen = new Map(ws.panels.map((p) => [p, ws.isOpen(p)]));
  let n = 0;
  while (rig.t < end) {
    rig.go(cam, () => {
      const out = [];
      for (const h of hands) {
        const t = rig.t;
        if (t > h.until) {
          h.until = t + 300 + rnd() * 1800;
          const r = rnd();
          h.on = r > 0.12;
          h.tx = -60 + rnd() * (innerWidth + 120);
          h.ty = 40 + rnd() * (innerHeight + 40);
          h.speed = rnd() < 0.3 ? 0.5 : 0.08 + rnd() * 0.25;
          h.pinch = pinches && rnd() < 0.4 ? 1 : 0;
          h.pose = rnd() < 0.06 ? 'fist' : rnd() < 0.05 ? 'two' : 'open';
        }
        h.x += (h.tx - h.x) * h.speed;
        h.y += (h.ty - h.y) * h.speed;
        if (rnd() < 0.08) h.drop = t + rnd() * 500; // the camera loses it for a bit
        if (h.on && t > h.drop) out.push({ x: h.x + (rnd() - 0.5) * 8, y: h.y + (rnd() - 0.5) * 8, pinch: h.pinch, pose: h.pose, flip: h.flip });
      }
      return out;
    });
    // invariants
    if (++n % 5 === 0) {
      const fulls = ws.panels.filter((p) => p.full);
      if (fulls.length > 1 || (fulls[0] || null) !== (ws.full?.p || null)) problems.push(`full state out of step at ${Math.round(rig.t)}`);
      for (const p of ws.all) {
        if (![p.x, p.y, p.s, p.r].every(Number.isFinite)) problems.push(`NaN on ${p.id}`);
        if (p.holders.some((h) => !c.gestures.hands.includes(h))) problems.push(`${p.id} held by a hand that is gone`);
        if (p.holders.some((h) => h.grab?.panel !== p)) problems.push(`${p.id} holder without a grab`);
        if (ws.isOpen(p) && !p.holders.length && !p.anim && !p.full && !p.tiled && (p.x < -200 || p.x > innerWidth + 200 || p.y < -200 || p.y > innerHeight + 200)) problems.push(`${p.id} left the screen (${Math.round(p.x)},${Math.round(p.y)})`);
      }
      for (const h of c.gestures.hands) if (h.grab?.panel && !ws.isOpen(h.grab.panel)) problems.push(`hand ${h.id} holds closed ${h.grab.panel.id}`);
      if (problems.length > 12) break;
    }
    if ((ws.full?.p || null) !== lastFull) {
      if (ws.full) count.full++;
      lastFull = ws.full?.p || null;
    }
    if (!!ws.split !== lastSplit) {
      if (ws.split) count.split++;
      lastSplit = !!ws.split;
    }
    for (const p of ws.panels) {
      const o = ws.isOpen(p);
      if (wasOpen.get(p) && !o) p.closed ? count.close++ : count.min++;
      wasOpen.set(p, o);
    }
    // keep something on the desk to play with
    if (ws.panels.filter((p) => ws.isOpen(p)).length < 3 && !ws.split && !ws.full) ws.tidy();
  }
  rig.go(800);
  c.paused = false;
  return { minutes, cam, count, problems: [...new Set(problems)].slice(0, 12) };
}
