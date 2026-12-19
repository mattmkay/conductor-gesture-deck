// Synthetic hands, for testing gestures without a camera.
//   conductor.sim.feed([{ x: 400, y: 300, pinch: 1 }])   // call ~30×/s
//   pose: 'open' (default) | 'fist' | 'two' (two fingers up)
//   spread: 0..1 swings the thumb out, for the reverse pinch
// Coordinates are screen pixels at the cursor (between thumb and index tips).

// Poses in hand units (wrist at 0,0; +y is down; thumb on the left).
const OPEN = [
  [0, 0],
  [-0.3, -0.2], [-0.55, -0.42], [-0.72, -0.62], [-0.85, -0.85],
  [-0.28, -0.95], [-0.34, -1.35], [-0.37, -1.62], [-0.4, -1.85],
  [0, -1.0], [0, -1.45], [0, -1.75], [0, -2.0],
  [0.25, -0.93], [0.3, -1.33], [0.33, -1.6], [0.35, -1.8],
  [0.47, -0.8], [0.56, -1.1], [0.61, -1.3], [0.65, -1.48],
];
const PINCH = OPEN.map((p) => [...p]);
PINCH[2] = [-0.56, -0.5];
PINCH[3] = [-0.66, -0.85];
PINCH[4] = [-0.63, -1.17];
PINCH[6] = [-0.42, -1.32];
PINCH[7] = [-0.55, -1.34];
PINCH[8] = [-0.6, -1.2];
const set = (base, moves) => {
  const out = base.map((p) => [...p]);
  for (const [i, x, y] of moves) out[i] = [x, y];
  return out;
};
// fingers folded: each tip back at its own knuckle
const FOLD = {
  index: [[6, -0.3, -1.2], [7, -0.24, -1.02], [8, -0.27, -0.86]],
  middle: [[10, 0, -1.25], [11, 0.03, -1.05], [12, 0, -0.9]],
  ring: [[14, 0.27, -1.16], [15, 0.28, -0.98], [16, 0.24, -0.84]],
  pinky: [[18, 0.48, -1.0], [19, 0.47, -0.86], [20, 0.44, -0.73]],
  thumb: [[2, -0.5, -0.45], [3, -0.4, -0.7], [4, -0.2, -0.8]],
};
const FIST = set(OPEN, [...FOLD.index, ...FOLD.middle, ...FOLD.ring, ...FOLD.pinky, ...FOLD.thumb]);
const TWO = set(OPEN, [...FOLD.ring, ...FOLD.pinky, [2, -0.4, -0.5], [3, -0.2, -0.72], [4, 0.05, -0.8]]);
// thumb swung right out: thumb and index as far apart as they go
const SPREAD = set(OPEN, [[3, -0.95, -0.52], [4, -1.3, -0.5]]);
const POSES = { open: OPEN, fist: FIST, two: TWO };

export function fakeHand({ x, y, pinch = 0, spread = 0, pose = 'open', open = true, size = 110, flip = false, rot = 0, label = flip ? 'Left' : 'Right' }) {
  const base = POSES[open ? pose : 'fist'] || OPEN;
  const pts = base.map((p, i) => [
    p[0] + (PINCH[i][0] - p[0]) * pinch + (SPREAD[i][0] - OPEN[i][0]) * spread,
    p[1] + (PINCH[i][1] - p[1]) * pinch + (SPREAD[i][1] - OPEN[i][1]) * spread,
  ]);
  // the cursor point of the open hand, so changing pose doesn't move the hand
  const mx = (OPEN[4][0] + OPEN[8][0]) / 2 + ((PINCH[4][0] + PINCH[8][0] - OPEN[4][0] - OPEN[8][0]) / 2) * pinch + ((SPREAD[4][0] - OPEN[4][0]) / 2) * spread;
  const my = (OPEN[4][1] + OPEN[8][1]) / 2 + ((PINCH[4][1] + PINCH[8][1] - OPEN[4][1] - OPEN[8][1]) / 2) * pinch + ((SPREAD[4][1] - OPEN[4][1]) / 2) * spread;
  const s = flip ? -1 : 1;
  return {
    label,
    score: 1,
    // rot (radians, clockwise on screen) turns the whole hand about the cursor
    landmarks: pts.map(([px, py]) => {
      const dx = (px - mx) * size * s;
      const dy = (py - my) * size;
      return { x: x + dx * Math.cos(rot) - dy * Math.sin(rot), y: y + dx * Math.sin(rot) + dy * Math.cos(rot) };
    }),
  };
}

export function makeSim(gestures) {
  return {
    fakeHand,
    feed(hands, now = performance.now()) {
      gestures.ingest(hands.map(fakeHand), (p) => p, now, innerWidth);
    },
  };
}
