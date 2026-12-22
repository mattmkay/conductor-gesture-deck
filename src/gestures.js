import { CONFIG } from './config.js';

// Turns raw landmarks into "hands": a smoothed cursor, a pose (pinch / fist /
// two fingers / open) and discrete events:
//   found · lost · pinchstart · pinchend · pinchcancel · fist · menu · edge
// and, for both hands together: shrug · shrugend
// The mouse is exposed as one more hand so everything works without a camera.

const FINGERS = [[5, 6, 8], [9, 10, 12], [13, 14, 16], [17, 18, 20]]; // [mcp, pip, tip] index..pinky
const d2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const d3 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0));
const clamp01 = (v) => Math.max(0, Math.min(1, v));

// What the hand is doing, from one detection. `p` = the 21 landmarks in screen
// pixels. Finger tests use the 3D landmarks when the model supplies them, so they
// don't change as the hand turns; the pinch measure stays in the picture plane.
export function readPose(det, p) {
  const q = det.world || p;
  const dd = det.world ? d3 : d2;

  // Hand size that survives the hand turning: palm length or palm width.
  const size = Math.max(d2(p[0], p[9]), d2(p[5], p[17]) * 1.25, 1);
  const ratio = d2(p[4], p[8]) / size;
  const ratio3 = det.world ? d3(q[4], q[8]) / Math.max(d3(q[0], q[9]), 1e-6) : ratio;

  const ext = []; // finger straight: its tip is clearly further from the wrist than its middle joint
  const curled = []; // finger folded: its tip has come back to its own knuckle
  for (const [mcp, pip, tip] of FINGERS) {
    ext.push(dd(q[tip], q[0]) > dd(q[pip], q[0]) * 1.12);
    curled.push(dd(q[tip], q[mcp]) < dd(q[pip], q[mcp]) * 1.05);
  }
  const fingers = ext.filter(Boolean).length;
  // A fist seen side-on often leaves the little finger looking half open, so
  // three folded fingers (index and middle among them) with none straight counts.
  const allCurled = curled[0] && curled[1] && curled.filter(Boolean).length >= 3 && !ext.some(Boolean);
  const twoUp = ext[0] && ext[1] && !ext[2] && !ext[3] && ratio > 0.5;

  // With a camera the trained classifier names the pose; the geometry backs it up
  // (a "pen-hold" pinch has three curled fingers but the index is not tucked in).
  // Simulated hands carry no label, so geometry decides alone.
  const g = det.gesture;
  const fist = g ? allCurled || (g.name === 'Closed_Fist' && g.score >= 0.5 && curled[0] && curled[1]) : allCurled;
  const victory = g ? (g.name === 'Victory' && g.score >= 0.5) || (twoUp && curled[2] && curled[3]) : twoUp;

  return { size, ratio, ratio3, fingers, ext, curled, fist, victory, twoUp, open: fingers >= 4 && ratio > 0.6, label: g?.name || '' };
}

// One Euro filter: heavy smoothing when still, light when moving fast.
const alpha = (cutoff, dt) => 1 / (1 + 1 / (2 * Math.PI * cutoff * dt));
class OneEuro {
  constructor(minCutoff = 1.4, beta = 0.006, dCutoff = 1) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
    this.x = null;
    this.dx = 0;
    this.t = 0;
  }
  filter(x, t) {
    if (this.x === null) {
      this.x = x;
      this.t = t;
      return x;
    }
    const dt = Math.max(t - this.t, 1e-3);
    this.t = t;
    this.dx += alpha(this.dCutoff, dt) * ((x - this.x) / dt - this.dx);
    this.x += alpha(this.minCutoff + this.beta * Math.abs(this.dx), dt) * (x - this.x);
    return this.x;
  }
}

class Hand {
  constructor(id, source) {
    this.id = id;
    this.source = source; // 'cam' | 'mouse'
    this.side = '?';
    this.pts = null; // 21 screen-space landmarks (lightly smoothed, for drawing)
    this.x = 0; // cursor as displayed (eased every frame)
    this.y = 0;
    this.tx = 0; // cursor target (filtered, updates per detection)
    this.ty = 0;
    this.px = 0; // palm centre: steadier than the cursor when the pose changes
    this.py = 0;
    this.vx = 0; // cursor velocity, px/s
    this.vy = 0;
    this.size = 100;
    this.pinch = false;
    this.pinchT = 0;
    this.pinchAmt = 0;
    this.ratio = 1; // thumb–index gap / hand size, the raw pinch measure
    this.ratio3 = 1;
    this.open = false;
    this.fist = false;
    this.fingers = 0;
    this.label = '';
    this.menuCharge = 0; // 0..1 while two fingers are held up
    this.seen = false;
    this.born = 0;
    this.lastSeen = 0;
    this.t = 0;
    this.offSince = 0;
    this.fistSince = 0;
    this.vSince = 0;
    this.vGone = 0;
    this.menuFired = false;
    this.openAt = null; // where the cursor was the last time the hand was open
    this.trail = [];
    this.hist = []; // recent cursor samples, to tell which way a vanishing hand was going
    this.edged = 0; // when this hand last swiped off the screen
    this.edgeChecked = false;
    this.farDown = 0; // when it was last well above the bottom edge
    this.farUp = 0; // …and well below the top edge
    this.pinchSeen = 0; // when it was last seen with the fingers closed in a pinch
    this.pinchMin = 1; // the tightest the fingers got during this pinch
    this.pinchFrames = 0;
    this.gaps = []; // the last second of the pinch measure, to know where the hand was resting
    this.fx = new OneEuro();
    this.fy = new OneEuro();
    this.grab = null; // set by the workspace
    this.press = null;
  }

  get speed() {
    return Math.hypot(this.vx, this.vy);
  }

  get state() {
    if (this.pinch) return this.grab ? 'HOLD' : 'PINCH';
    if (this.fist) return 'FIST';
    if (this.menuCharge > 0) return 'MENU';
    if (this.open) return 'OPEN';
    return 'READY';
  }
}

export class Gestures {
  constructor() {
    this.hands = [];
    this.events = [];
    this.nextId = 1;
    this.shrugging = false;
    this.shrugSince = 0;
    this.shrugOff = 0;
    this.bindMouse();
  }

  get camHands() {
    return this.hands.filter((h) => h.source === 'cam');
  }

  drain() {
    const e = this.events;
    this.events = [];
    return e;
  }

  // dets: [{ landmarks, world?, label, gesture? }] — toScreen maps a landmark to screen px.
  ingest(dets, toScreen, now, W) {
    const cams = this.camHands;
    const obs = [];
    for (const det of dets) {
      const pts = det.landmarks.map(toScreen);
      const palm = { x: (pts[0].x + pts[5].x + pts[17].x) / 3, y: (pts[0].y + pts[5].y + pts[17].y) / 3 };
      const size = d2(pts[0], pts[9]);
      // The model sometimes reports one hand twice; the copy would become a ghost
      // hand that steals the real one's identity. Two palms closer than a hand's
      // length are the same hand.
      if (obs.some((o) => d2(o.palm, palm) < Math.max(o.size, size) * 0.75)) continue;
      obs.push({ det, pts, palm, size });
    }

    // Keep identities stable: match each detection to the nearest known hand,
    // measured from where that hand would be by now if it kept moving (the camera
    // may have missed it for a few frames).
    const pairs = [];
    for (const o of obs)
      for (const h of cams) {
        const dt = Math.min(Math.max(now - h.lastSeen, 0), 300) / 1000;
        const d = Math.min(d2(o.palm, { x: h.px, y: h.py }), d2(o.palm, { x: h.px + h.vx * dt, y: h.py + h.vy * dt }));
        pairs.push([d, o, h]);
      }
    pairs.sort((a, b) => a[0] - b[0]);
    const taken = new Set();
    for (const [d, o, h] of pairs) {
      if (o.hand || taken.has(h) || d > W * 0.3) continue;
      o.hand = h;
      taken.add(h);
    }

    for (const o of obs) {
      let h = o.hand;
      if (!h) {
        h = new Hand(this.nextId++, 'cam');
        this.hands.push(h);
        this.events.push({ type: 'found', hand: h });
      }
      this.observe(h, o, now);
    }
  }

  observe(h, o, now) {
    const p = o.pts;
    const t = now / 1000;

    if (!h.pts) h.pts = p.map((q) => ({ x: q.x, y: q.y }));
    else
      for (let i = 0; i < p.length; i++) {
        h.pts[i].x += (p[i].x - h.pts[i].x) * 0.6;
        h.pts[i].y += (p[i].y - h.pts[i].y) * 0.6;
      }

    const pose = readPose(o.det, p);
    h.size = pose.size;
    h.ratio = pose.ratio;
    h.ratio3 = pose.ratio3;
    h.fingers = pose.fingers;
    h.label = pose.label;
    h.pinchAmt = clamp01((0.95 - pose.ratio) / (0.95 - CONFIG.pinchOn));

    // Cursor = midpoint of thumb and index tips: it barely moves as they close.
    const fx = h.fx.filter((p[4].x + p[8].x) / 2, t);
    const fy = h.fy.filter((p[4].y + p[8].y) / 2, t);
    if (h.seen) {
      const dt = Math.max(t - h.t, 1e-3);
      h.vx += ((fx - h.tx) / dt - h.vx) * 0.5;
      h.vy += ((fy - h.ty) / dt - h.vy) * 0.5;
    } else {
      h.seen = true;
      h.born = now;
      h.x = fx;
      h.y = fy;
    }
    h.tx = fx;
    h.ty = fy;
    h.t = t;
    // (the unsmoothed cursor: smoothing would turn a one-frame glitch into a "swipe")
    h.hist.push({ x: (p[4].x + p[8].x) / 2, y: (p[4].y + p[8].y) / 2, t: now });
    while (h.hist.length > 2 && now - h.hist[0].t > 260) h.hist.shift();
    h.edgeChecked = false;
    // re-arm the swipe once the hand is well back inside the screen
    if (h.edged && fx > innerWidth * 0.1 && fx < innerWidth * 0.9 && fy < innerHeight * 0.86 && fy > innerHeight * 0.1) h.edged = 0;
    if (fy < innerHeight * (1 - CONFIG.edgeFarY)) h.farDown = now;
    if (fy > innerHeight * CONFIG.edgeFarY) h.farUp = now;
    h.px = o.palm.x;
    h.py = o.palm.y;
    h.aim = { x: p[9].x - p[0].x, y: p[9].y - p[0].y }; // which way the hand points: wrist → middle knuckle
    h.fistPose = pose.fist;
    h.lastSeen = now;
    h.side = o.det.label === 'Left' ? 'L' : o.det.label === 'Right' ? 'R' : '?';

    // ── pinch: quick to close, slow to let go ─────────────────────────
    // Where the gap between thumb and finger was resting a moment ago (the median
    // of the last 0.6 s, leaving out the newest frames, which may be the squeeze itself).
    const before = h.gaps.filter((q) => now - q.t >= 80 && now - q.t <= 600).map((q) => q.r).sort((a, b) => a - b);
    const rest = before.length >= 3 ? before[before.length >> 1] : before.length ? before[before.length - 1] : null;
    h.gaps.push({ t: now, r: pose.ratio });
    while (h.gaps.length && now - h.gaps[0].t > 1000) h.gaps.shift();
    const squeezed = pose.ratio < CONFIG.pinchSure || (rest !== null && rest - pose.ratio >= CONFIG.pinchDrop);
    const still = h.speed < CONFIG.pinchSoftSpeed;
    if (!h.pinch) {
      const young = now - h.born < CONFIG.pinchBornMs && pose.ratio < CONFIG.pinchYoung;
      if (pose.ratio < CONFIG.pinchOn && (young || squeezed) && !pose.fist && !h.fist && now - h.born > 120) {
        h.pinch = true;
        h.pinchT = now;
        h.pinchMin = pose.ratio;
        h.pinchFrames = 0;
        h.offSince = 0;
        this.events.push({ type: 'pinchstart', hand: h });
      }
    } else {
      // A hand resting in a pinch-like shape can sit "pinched" for seconds. Squeezing
      // again from there is a new press, as long as it is not carrying or turning anything.
      const idle = !h.grab || (h.grab.type !== 'zone' && !h.grab.moved);
      if (idle && still && !h.offSince && now - h.pinchT > CONFIG.resqueezeMs && pose.ratio < CONFIG.pinchOn && rest !== null && rest - pose.ratio >= CONFIG.pinchDrop && !pose.fist) {
        this.events.push({ type: 'pinchcancel', hand: h, again: true });
        h.pinchT = now;
        h.pinchMin = pose.ratio;
        h.pinchFrames = 0;
        this.events.push({ type: 'pinchstart', hand: h });
      }
      h.pinchMin = Math.min(h.pinchMin, pose.ratio);
      // The small release only ends a pinch that is pressing something, or holding
      // nothing. A hand carrying a panel or turning a dial also relaxes to that
      // shape while it pauses (seen in the 19 Dec logs), and must not drop it.
      const g = h.grab;
      const light = !g || g.type === 'tap' || g.type === 'hold' || (g.type === 'move' && !g.moved && !!h.press?.el?.closest?.('[data-tap]'));
      const soft = Math.min(CONFIG.pinchOff, Math.max(h.pinchMin * CONFIG.pinchRiseX, h.pinchMin + CONFIG.pinchRise, CONFIG.pinchOffMin));
      if (pose.ratio > (still && light ? soft : CONFIG.pinchOff)) {
        if (!h.offSince) h.offSince = now;
        const need = h.speed > CONFIG.fastSpeed ? CONFIG.releaseMsFast : CONFIG.releaseMs;
        if (now - h.offSince >= need) {
          h.pinch = false;
          this.events.push({ type: 'pinchend', hand: h });
        }
      } else {
        h.offSince = 0;
      }
    }

    // ── closing the hand: open → fist ─────────────────────────────────
    if (!h.pinch && !pose.fist && pose.fingers >= 3) h.openAt = { t: now, x: fx, y: fy };
    // A fist can pass through a pinch-like shape on the way; a pinch that turns
    // into a fist within a moment was never meant as a pinch.
    // (On a slow camera that moment is long. Not once the pinch is dragging something.)
    const fistNow = pose.fist && (!h.pinch || (now - h.pinchT < CONFIG.fistFromPinch && !h.grab?.moved));
    if (!fistNow) {
      h.fistSince = 0;
      if (!pose.fist) h.fist = false;
    } else if (!h.fist) {
      if (!h.fistSince) h.fistSince = now;
      if (now - h.fistSince >= CONFIG.fistMs) {
        h.fist = true;
        if (h.pinch) {
          h.pinch = false;
          this.events.push({ type: 'pinchcancel', hand: h });
        }
        if (h.openAt && now - h.openAt.t < CONFIG.fistWindow)
          this.events.push({ type: 'fist', hand: h, x: h.openAt.x, y: h.openAt.y });
      }
    }
    h.open = !h.pinch && !h.fist && pose.open;
    if (h.pinch && !h.offSince) {
      h.pinchSeen = now; // seen with the fingers actually closed
      h.pinchFrames++; // …in this many camera frames
    }

    // ── two fingers up, held: the panel menu ──────────────────────────
    if (pose.victory && !h.pinch && !h.grab) {
      h.vGone = 0;
      if (!h.vSince) h.vSince = now;
      h.menuCharge = h.menuFired ? 0 : clamp01((now - h.vSince) / CONFIG.menuHold);
      if (!h.menuFired && h.menuCharge >= 1) {
        h.menuFired = true;
        h.menuCharge = 0;
        this.events.push({ type: 'menu', hand: h });
      }
    } else {
      h.vSince = 0;
      h.menuCharge = 0;
      // re-arm only after the pose has clearly gone, so a flicker can't reopen the menu
      if (!h.vGone) h.vGone = now;
      if (now - h.vGone > 300) h.menuFired = false;
    }
  }

  // Once per animation frame.
  frame(dt, now) {
    const k = 1 - Math.exp(-dt * 30);
    this.hands = this.hands.filter((h) => {
      if (h.source !== 'cam') return true;
      const gone = now - h.lastSeen;
      if (h.pinch && h.offSince && gone >= CONFIG.releaseGoneMs) {
        // it was opening its fingers when the tracker lost it: that was the release
        h.pinch = false;
        h.vx = h.vy = 0;
        this.events.push({ type: 'pinchend', hand: h });
      }
      if (gone > (h.pinch ? CONFIG.lostMsPinch : CONFIG.lostMs)) {
        if (h.pinch) {
          h.pinch = false;
          h.vx = h.vy = 0; // never throw a panel because tracking dropped out
          this.events.push({ type: 'pinchend', hand: h });
        }
        this.events.push({ type: 'lost', hand: h });
        return false;
      }
      this.checkEdge(h, now);
      h.x += (h.tx - h.x) * k;
      h.y += (h.ty - h.y) * k;
      h.trail.push({ x: h.x, y: h.y });
      if (h.trail.length > 14) h.trail.shift();
      return true;
    });
    this.checkShrug(now);
  }

  // A shrug: both hands out to the sides, level, fingers pointing away from each
  // other (palms up). Held for a moment it fires `shrug`; `shrugend` follows once
  // the pose has been gone for shrugRelease ms.
  checkShrug(now) {
    const hs = this.camHands.filter((h) => h.aim && now - h.lastSeen < 160).sort((a, b) => a.px - b.px);
    let on = false;
    if (hs.length === 2) {
      const [l, r] = hs;
      const out = (h, dir) => !h.fistPose && h.aim.x * dir > Math.abs(h.aim.y) * CONFIG.shrugFlat;
      on = r.px - l.px > innerWidth * CONFIG.shrugSpread && out(l, -1) && out(r, 1);
    }
    if (on) {
      this.shrugOff = 0;
      if (!this.shrugSince) this.shrugSince = now;
      if (!this.shrugging && now - this.shrugSince >= CONFIG.shrugHold) {
        this.shrugging = true;
        this.events.push({ type: 'shrug' });
      }
    } else {
      this.shrugSince = 0;
      if (this.shrugging) {
        if (!this.shrugOff) this.shrugOff = now;
        if (now - this.shrugOff >= CONFIG.shrugRelease) {
          this.shrugging = false;
          this.events.push({ type: 'shrugend' });
        }
      }
    }
  }

  // A hand that leaves the screen through the left, right or bottom edge while
  // moving that way is a swipe. The tracker usually loses a fast hand before it
  // gets there, so a hand that vanishes while moving steadily that way counts
  // too: at an easy speed near the edge, at a brisker one further in.
  checkEdge(h, now) {
    if (h.edged || h.edgeChecked || now - h.born < 350 || h.hist.length < 2) return;
    if (this.shrugging || this.shrugSince) return; // arms going out for a shrug are not a swipe
    const W = innerWidth;
    const H = innerHeight;
    const g = Math.min(W / 1600, H / 900);
    const hist = h.hist;
    const n = hist.length - 1;
    const b = hist[n];
    const off = b.x < 0 || b.x > W || b.y > H || b.y < 0; // still tracked, cursor already past the edge
    // One missed camera frame is not a vanished hand: wait for two or three.
    const frame = (b.t - hist[0].t) / n;
    const vanished = now - h.lastSeen >= Math.max(CONFIG.edgeGoneMs, Math.min(frame * 2.4, 300));
    if (!off && !vanished) return;

    // How long, and how fast, the hand had been going that way when last seen:
    // walk back through the track while every step is still clearly going that way.
    const run = (axis, sign) => {
      let i = n;
      while (i > 0 && ((hist[i][axis] - hist[i - 1][axis]) * sign * 1000) / Math.max(hist[i].t - hist[i - 1].t, 1) >= CONFIG.edgeStepSpeed * g) i--;
      const a = hist[i];
      const ms = b.t - a.t;
      if (ms < CONFIG.edgeMinMs) return null;
      const out = ((b[axis] - a[axis]) * sign * 1000) / ms;
      const speed = (Math.hypot(b.x - a.x, b.y - a.y) * 1000) / ms;
      return { out, speed, ms, vx: ((b.x - a.x) * 1000) / ms };
    };
    const goneFor = now - h.lastSeen;
    const sides = [
      { edge: 'left', depth: b.x, zone: W * CONFIG.edgeZoneX, near: CONFIG.edgeSpeed, far: CONFIG.edgeSpeedFar, run: run('x', -1) },
      { edge: 'right', depth: W - b.x, zone: W * CONFIG.edgeZoneX, near: CONFIG.edgeSpeed, far: CONFIG.edgeSpeedFar, run: run('x', 1) },
      { edge: 'down', depth: H - b.y, zone: H * CONFIG.edgeZoneY, near: CONFIG.edgeSpeedDown, far: CONFIG.edgeSpeedDownFar, run: run('y', 1) },
      { edge: 'up', depth: b.y, zone: H * CONFIG.edgeZoneY, near: CONFIG.edgeSpeedUp, far: CONFIG.edgeSpeedUpFar, run: run('y', -1) },
    ].filter((s) => {
      const r = s.run;
      if (!r || r.out < r.speed * 0.6 || r.speed > CONFIG.edgeSpeedMax * g) return false;
      if (s.edge === 'down' && now - h.farDown > CONFIG.edgeFarMs) return false; // it was lying low all along
      if (s.edge === 'up' && now - h.farUp > CONFIG.edgeFarMs) return false; // it was up by the top edge all along
      if (off) return s.depth <= 0 && r.out >= s.near * 0.6 * g;
      return r.out >= (s.depth <= s.zone ? s.near : s.far) * g;
    });
    if (!sides.length) return void (h.edgeChecked = vanished); // judge a disappearance once
    sides.sort((p, q) => p.depth / p.run.out - q.depth / q.run.out);
    const s = sides[0];
    // lost well inside the screen: it may be a dropout, so give it a moment to come back
    if (!off && s.depth > s.zone && goneFor < CONFIG.edgeGoneFarMs) return;
    h.edgeChecked = vanished;
    // Both hands moving apart at once is the start of a shrug, not a sideways swipe.
    const other = this.camHands.find((o) => o !== h && o.hist.length >= 2 && now - o.lastSeen < 400);
    if (other && (s.edge === 'left' || s.edge === 'right')) {
      const oa = other.hist[0];
      const ob = other.hist[other.hist.length - 1];
      const ovx = (ob.x - oa.x) / Math.max((ob.t - oa.t) / 1000, 0.03);
      const vx = s.run.vx;
      if (ovx * vx < 0 && Math.abs(ovx) > CONFIG.edgeSpeed * g * 0.5 && b.x < ob.x === vx < 0) return;
    }
    h.edged = now;
    this.events.push({ type: 'edge', hand: h, edge: s.edge, x: b.x, y: b.y, speed: Math.round(s.run.out), off, far: !off && s.depth > s.zone, depth: Math.round(s.depth), ms: Math.round(s.run.ms) });
  }

  bindMouse() {
    const m = new Hand(0, 'mouse');
    m.side = 'M';
    this.mouse = m;
    let lastMove = 0;

    const move = (e) => {
      const now = performance.now();
      if (m.seen) {
        const dt = Math.max((now - lastMove) / 1000, 1e-3);
        m.vx += ((e.clientX - m.x) / dt - m.vx) * 0.4;
        m.vy += ((e.clientY - m.y) / dt - m.vy) * 0.4;
      } else {
        m.seen = true;
        this.hands.push(m);
      }
      m.x = m.tx = m.px = e.clientX;
      m.y = m.ty = m.py = e.clientY;
      m.lastSeen = lastMove = now;
    };
    const release = () => {
      if (!m.pinch) return;
      if (performance.now() - lastMove > 70) m.vx = m.vy = 0; // stopped before letting go
      m.pinch = false;
      m.pinchAmt = 0;
      this.events.push({ type: 'pinchend', hand: m });
    };

    addEventListener('pointermove', move);
    addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || m.pinch) return;
      move(e);
      m.vx = m.vy = 0;
      m.pinch = true;
      m.pinchT = performance.now();
      m.pinchAmt = 1;
      // Remember where it happened: the pointer may move again before the next frame.
      this.events.push({ type: 'pinchstart', hand: m, x: m.x, y: m.y });
    });
    addEventListener('pointerup', (e) => e.button === 0 && release());
    addEventListener('pointercancel', release);
    addEventListener('blur', release);
    // Right-click = the panel menu, where the pointer is.
    addEventListener('contextmenu', (e) => {
      e.preventDefault();
      move(e);
      this.events.push({ type: 'menu', hand: m });
    });
  }
}
