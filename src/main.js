import '@fontsource/rajdhani/latin-500.css';
import '@fontsource/rajdhani/latin-600.css';
import '@fontsource/rajdhani/latin-700.css';
import '@fontsource/share-tech-mono/latin-400.css';
import './style.css';
import './panels.css';

import { CONFIG } from './config.js';
import { log, sessionId } from './log.js';
import { studio } from './studio.js';
import { Tracker, unpack } from './tracker.js';
import { Gestures, readPose } from './gestures.js';
import { Workspace } from './workspace.js';
import { Hud } from './hud.js';
import { sfx } from './sfx.js';
import { makeSim } from './sim.js';
import { makeOverview } from './overview.js';
import { games } from './panels/games.js';
import { decisions } from './panels/decisions.js';
import { releases } from './panels/releases.js';
import { production } from './panels/production.js';
import { wishlists } from './panels/wishlists.js';
import { money } from './panels/money.js';
import { targets } from './panels/targets.js';
import { tuner } from './panels/tuner.js';
import { tracking } from './panels/tracking.js';
import { inbox } from './inbox.js';
import { creators } from './panels/creators.js';
import { content } from './panels/content.js';
import { marketing } from './panels/marketing.js';
import { community } from './panels/community.js';
import { team } from './panels/team.js';

const $ = (s) => document.querySelector(s);
const params = new URLSearchParams(location.search);
document.documentElement.style.setProperty('--reach', CONFIG.reach);

// ── toast ────────────────────────────────────────────────────────────────
const toastEl = $('#toast');
let toastTimer = 0;
function toast(text, ms = 1600) {
  toastEl.textContent = text;
  toastEl.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('on'), ms);
}

const video = $('#cam');
const tracker = new Tracker(video);
const gestures = new Gestures();
const overview = makeOverview($('#overview'));
const ws = new Workspace($('#stage'), $('#stack'), $('#launcher'), { gestures, tracker, toast, overview });
const hud = new Hud($('#hud'));
ws.onEvent = toast;

// The deck. Panels marked `min` start in the stack (top-left).
[games, wishlists, money, decisions, production, releases, targets, tuner, marketing, community, team, creators, content, tracking].forEach((def) => ws.add(def));
// The order around the panel menu, starting at the top and going clockwise.
ws.launchOrder = ['targets', 'tuner', 'marketing', 'community', 'team', 'creators', 'content', 'money', 'wishlists', 'production', 'tracking', 'releases', 'decisions', 'games'];

// ── boot ─────────────────────────────────────────────────────────────────
function step(id, state, text) {
  const li = $(id);
  li.dataset.state = state;
  li.querySelector('b').textContent = text;
}

const t0 = performance.now();
const modelReady = tracker.loadModel().then(
  () => {
    step('#step-model', 'ok', `READY · ${tracker.delegate}`);
    log('model', { delegate: tracker.delegate, ms: Math.round(performance.now() - t0), detectConfidence: CONFIG.detectConfidence, presenceConfidence: CONFIG.presenceConfidence, trackingConfidence: CONFIG.trackingConfidence, gpu: tracker.gpuName() });
    return true;
  },
  (err) => {
    console.error('hand model failed to load', err);
    step('#step-model', 'fail', 'UNAVAILABLE');
    log('error', { msg: 'model: ' + (err?.message || err) });
    return false;
  },
);

let engaged = false;
async function engage() {
  if (engaged) return;
  engaged = true;
  $('#engage').disabled = true;
  sfx.unlock();
  setTimeout(() => sfx.engage(), 350); // once the samples have had a moment to load

  step('#step-cam', 'wait', 'REQUESTING');
  let camOk = false;
  try {
    await tracker.startCamera({ fake: params.has('fakecam') });
    camOk = true;
    step('#step-cam', 'ok', 'ONLINE');
    const s = video.srcObject?.getVideoTracks?.()[0]?.getSettings?.() || {};
    const caps = video.srcObject?.getVideoTracks?.()[0]?.getCapabilities?.() || {};
    log('camera', { ok: true, video: [video.videoWidth, video.videoHeight], fps: s.frameRate, fake: params.has('fakecam'), exposureMode: s.exposureMode, exposureTime: s.exposureTime, exposureModes: caps.exposureMode, exposureRange: caps.exposureTime && [caps.exposureTime.min, caps.exposureTime.max, caps.exposureTime.step] });
  } catch (err) {
    console.warn('camera unavailable', err);
    step('#step-cam', 'fail', err?.name === 'NotAllowedError' ? 'BLOCKED' : 'NOT FOUND');
    log('camera', { ok: false, error: `${err?.name}: ${err?.message}` });
  }
  const modelOk = await modelReady;

  const live = camOk && modelOk;
  document.body.classList.add('live', live ? 'mode-cam' : 'mode-mouse');
  $('#st-dot').className = 'dot ' + (live ? 'on' : 'warn');
  $('#st-mode').textContent = live ? 'TRACKING' : 'MOUSE MODE';
  ws.intro();
  log('engage', { mode: live ? 'cam' : 'mouse', viewport: [innerWidth, innerHeight], scale: +ws.g.toFixed(3), reach: CONFIG.reach });
  setTimeout(() => toast(live ? 'RAISE A HAND · PINCH A PANEL TO MOVE IT' : 'NO CAMERA · MOUSE MODE', 3200), 900);
}
$('#engage').addEventListener('click', engage);
if (params.has('auto')) engage();

// ── keys ─────────────────────────────────────────────────────────────────
addEventListener('keydown', (e) => {
  if (e.repeat || e.ctrlKey || e.metaKey) return;
  const k = e.key.toLowerCase();
  if (!engaged) {
    if (k === 'enter' || k === ' ') engage();
    return;
  }
  const m = gestures.mouse;
  // the off-screen swipes, for the mouse: they act on the panel under the pointer, else the lit one
  if (k === 'arrowdown' || (k === 'escape' && ws.full)) {
    // ↓ = full screen for the panel under the pointer, ↓ again or Esc = back to the dashboard
    e.preventDefault();
    if (ws.full) ws.exitFull('key');
    else ws.enterFull((m.seen && ws.panelAt(m.x, m.y, 0)) || ws.focus, 'key');
    return;
  }
  const edge = { arrowleft: 'left', arrowright: 'right', arrowup: 'up' }[k];
  if (edge) {
    e.preventDefault();
    ws.swipe(edge, (m.seen && ws.panelAt(m.x, m.y, 0)) || ws.focus, 'key');
  } else if (k === 'o') {
    clearTimeout(overviewTimer);
    ws.setOverview(true, 'key');
  } else if (k === 'r') ws.tidy();
  else if (k === 'c') ws.minimiseAll();
  else if (k === 'x') {
    const p = ws.panelAt(m.x, m.y, 0);
    if (p) ws.minimise(p, 'key');
  } else if (k === ' ') {
    e.preventDefault();
    if (ws.launcher.owner) ws.launcher.close('key');
    else if (m.seen) ws.launcher.open(m, performance.now());
  } else if (k === 'v') document.body.classList.toggle('no-video');
  else if (k === 's') toast(sfx.toggle() ? 'SOUND OFF' : 'SOUND ON');
  else if (k === 'f') document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
});

// hold O = the shrug overview; it goes 500 ms after you let go, like the shrug
let overviewTimer = 0;
addEventListener('keyup', (e) => {
  if (e.key.toLowerCase() !== 'o') return;
  clearTimeout(overviewTimer);
  overviewTimer = setTimeout(() => ws.setOverview(false, 'key'), CONFIG.shrugRelease);
});

// ── main loop ────────────────────────────────────────────────────────────
// The video is shown mirrored with object-fit: cover and zoomed by CONFIG.reach;
// map landmarks the same way so the overlay sits exactly on the hand you see.
const cover = { ox: 0, oy: 0, w: 1, h: 1 };
const toScreen = (lm) => ({
  x: innerWidth / 2 + (cover.ox + (1 - lm.x) * cover.w - innerWidth / 2) * CONFIG.reach,
  y: innerHeight / 2 + (cover.oy + lm.y * cover.h - innerHeight / 2) * CONFIG.reach,
});

const stat = { hands: $('#st-hands'), clock: $('#st-clock'), cam: $('#st-cam') };
let slowSince = 0;
let last = performance.now();
let statAt = 0;

// What the tracker did over the last second, for the session log.
const sec = { at: 0, beat: 0, frames: 0, dets: 0, seen: [0, 0, 0], hands: new Map(), trace: [] };
function logSecond(now) {
  // every second while a hand is in view, otherwise a heartbeat every 30 s
  const active = sec.seen[1] + sec.seen[2] > 0 || gestures.camHands.length > 0;
  if (active || (sec.dets && Math.abs(now - sec.beat) >= 30000)) {
    sec.beat = now;
    const peak = tracker.inferPeak;
    tracker.inferPeak = 0;
    log('stat', {
      fps: sec.frames,
      dets: sec.dets,
      seen: sec.seen.join('/'), // detections that found 0 / 1 / 2 hands
      inferMs: +tracker.inferMs.toFixed(1), // time per detection, smoothed…
      inferMax: +peak.toFixed(1), // …and the slowest one this second
      gpuMs: +tracker.gpuPing().toFixed(1), // the graphics card answering one trivial request: over ~5 = it is busy with something else
      // every detection this second: [ms into the second, then per hand seen: id, x, y, pinch ratio ×100, 1 pinch | 2 fist | 4 open]
      trace: sec.trace,
      hands: gestures.camHands.map((h) => {
        const s = sec.hands.get(h.id);
        return {
          id: h.id,
          side: h.side,
          state: h.state,
          x: Math.round(h.x),
          y: Math.round(h.y),
          ratio: s ? [+s.r[0].toFixed(2), +s.r[1].toFixed(2)] : null, // pinch measure, min–max this second
          ratio3: s ? [+s.r3[0].toFixed(2), +s.r3[1].toFixed(2)] : null, // the same in 3D
          fingers: s ? [...s.fingers].sort().join('') : '', // extended-finger counts seen
          poses: s ? [...s.labels].join(',') : '', // what the classifier called the hand
        };
      }),
    });
  }
  sec.at = now;
  sec.frames = sec.dets = 0;
  sec.seen = [0, 0, 0];
  sec.trace = [];
  sec.hands.clear();
}

// One step of the whole deck. Also callable by hand (conductor.tick) with a
// made-up clock, which is how the gesture logic is tested without a camera.
function tick(now, { detect = true } = {}) {
  const dt = Math.max(0, Math.min((now - last) / 1000, 0.05));
  last = now;

  const dets = detect ? tracker.detect(now) : null;
  if (dets) {
    const k = Math.max(innerWidth / video.videoWidth, innerHeight / video.videoHeight);
    cover.w = video.videoWidth * k;
    cover.h = video.videoHeight * k;
    cover.ox = (innerWidth - cover.w) / 2;
    cover.oy = (innerHeight - cover.h) / 2;
    gestures.ingest(dets, toScreen, now, innerWidth);
    sec.dets++;
    sec.seen[Math.min(dets.length, 2)]++;
    const row = [Math.round(now - sec.at)];
    for (const h of gestures.camHands) if (h.lastSeen === now) row.push(h.id, Math.round(h.tx), Math.round(h.ty), Math.round(h.ratio * 100), (h.pinch ? 1 : 0) | (h.fist ? 2 : 0) | (h.open ? 4 : 0));
    sec.trace.push(row);
  }
  gestures.frame(dt, now);
  ws.update(dt, now);
  hud.draw(gestures, now);

  sec.frames++;
  for (const h of gestures.camHands) {
    let s = sec.hands.get(h.id);
    if (!s) sec.hands.set(h.id, (s = { r: [h.ratio, h.ratio], r3: [h.ratio3, h.ratio3], fingers: new Set(), labels: new Set() }));
    s.r[0] = Math.min(s.r[0], h.ratio);
    s.r[1] = Math.max(s.r[1], h.ratio);
    s.r3[0] = Math.min(s.r3[0], h.ratio3);
    s.r3[1] = Math.max(s.r3[1], h.ratio3);
    s.fingers.add(h.fingers);
    if (h.label) s.labels.add(h.label);
  }
  if (Math.abs(now - sec.at) >= 1000) logSecond(now);

  if (Math.abs(now - statAt) > 250) {
    statAt = now;
    stat.hands.textContent = gestures.camHands.length;
    // Two different ways tracking gets slow. The hand model itself taking long
    // (the graphics card is busy with something else), or the camera sending few
    // frames (dim light halves its frame rate and smears moving hands). Say which.
    const busy = tracker.cameraOn && tracker.inferMs > CONFIG.slowInferMs;
    const slow = busy || (tracker.cameraOn && tracker.hz > 1 && tracker.hz < 21);
    if (!slow) slowSince = 0;
    else if (!slowSince) slowSince = now;
    const warn = slow && now - slowSince > 3000;
    if (warn) stat.cam.firstElementChild.textContent = busy ? `TRACKING SLOW · ${Math.round(tracker.inferMs)} MS A FRAME · GRAPHICS CARD BUSY` : `CAMERA ${Math.round(tracker.hz)} FPS · NEEDS MORE LIGHT`;
    if (warn !== !stat.cam.hidden) {
      stat.cam.hidden = !warn;
      if (warn) {
        toast(busy ? 'HAND TRACKING IS SLOW · SOMETHING ELSE IS USING THE GRAPHICS CARD' : 'CAMERA IS SLOW · MORE LIGHT ON YOUR HANDS = BETTER TRACKING', 4200);
        log('camera.slow', { why: busy ? 'tracker' : 'camera', hz: +tracker.hz.toFixed(1), inferMs: +tracker.inferMs.toFixed(1), gpuMs: +tracker.gpuPing().toFixed(1) });
      }
    }
    const d = new Date();
    stat.clock.textContent = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }
}
requestAnimationFrame(function frame(now) {
  if (!window.conductor.paused) tick(now); // (tools/qa.js pauses the real clock and drives tick itself)
  requestAnimationFrame(frame);
});

// Handy in the console: conductor.sim.feed([{ x: 400, y: 300, pinch: 1 }])
window.conductor = { gestures, ws, tracker, tick, studio, sessionId, sim: makeSim(gestures), readPose, unpack, sfx, inbox };
