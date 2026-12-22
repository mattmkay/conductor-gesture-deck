// Everything worth tuning lives here.
export const CONFIG = {
  // Hand model (landmarks + a small gesture classifier: fist, victory, open palm).
  // A local copy in public/models, so the deck works with no internet. It came from
  // https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task
  modelUrl: '/models/gesture_recognizer.task',
  wasmPath: '/mediapipe',
  // One detection normally takes 10–20 ms. Above this the top bar says tracking is slow.
  slowInferMs: 35,

  // How sure the palm detector must be before a new hand is accepted. Raising it
  // above ~0.4 makes the second hand go missing on GPU.
  detectConfidence: 0.3,
  // How sure the tracker must be to keep following a hand it already has. Lower
  // = it holds on through blur and odd poses instead of dropping the hand.
  // 0.3: in dim light the camera drops to 15 frames a second and smears a moving
  // hand; at 0.4 the tracker let go of it on most releases (seen in session logs).
  presenceConfidence: 0.3,
  trackingConfidence: 0.3,

  // The camera picture is zoomed by this much, so the cursor reaches the screen
  // edges while the whole hand is still inside the camera frame.
  reach: 1.16,

  // Pinch = thumb tip to index tip distance, as a fraction of hand size.
  // Closes below pinchOn; opens after staying above pinchOff for releaseMs
  // (longer while the hand is moving fast, when the picture blurs).
  pinchOn: 0.3,
  pinchOff: 0.56,
  // A relaxed hand often rests with thumb and finger nearly touching (0.2–0.45), and
  // a press is then a small squeeze: down to ~0.1 and back to rest, never wide open.
  // So a pinch is judged against what the hand was doing just before, not only
  // against fixed numbers (measured in the 22 Dec session logs: 14 presses in a row
  // were lost inside one 15-second "pinch" that never saw the fingers open).
  pinchSure: 0.15, // below this the fingers are together, whatever came before
  pinchDrop: 0.1, // …otherwise the gap must have closed by this much from where it rested
  pinchBornMs: 450, // a hand that has only just appeared has no "before"…
  pinchYoung: 0.24, // …so it is pinching if it arrives with the gap under this (arriving half closed, 0.25–0.45, is a resting hand)
  // Letting go of a button (or of nothing), with the hand more or less still: the gap
  // reopening to 1.7× its tightest (and by at least pinchRise, to at least pinchOffMin)
  // is the release. A hand that is moving, carrying a panel or turning a dial keeps
  // the stricter pinchOff: it relaxes to the same shape while it pauses.
  pinchRiseX: 1.7,
  pinchRise: 0.08,
  pinchOffMin: 0.2,
  pinchSoftSpeed: 300, // px/s: slower than this counts as still
  resqueezeMs: 600, // a pinch held still this long without moving anything can be pressed again by squeezing
  releaseMs: 90,
  releaseMsFast: 170,
  fastSpeed: 800, // px/s

  lostMs: 450, // how long a hand may vanish before its grip is released
  lostMsPinch: 800, // a pinching hand is given longer to come back, so a dropout doesn't drop what it holds
  releaseGoneMs: 150, // …unless it was already opening its fingers when it vanished: then that was the release
  tapMs: 420, // a pinch shorter than this, that barely moves, is a tap
  tapSlop: 40, // px
  // With a camera a press is slower and wobblier than a click: a pinch on a button
  // that is let go where it started presses it, however unhurried.
  tapMaxMs: 1300, // …up to this long; held longer it is a pinch on the panel instead
  tapSlopCam: 70, // px the palm may drift meanwhile (1600×900 reference)
  magnet: 56, // px: a pinch this close to a panel still grabs it

  // Closing an open hand over a panel minimises it.
  fistMs: 130, // the fist must hold this long
  fistFromPinch: 800, // ms: a closing hand often reads as a pinch first; it can still become a fist this long after
  fistWindow: 1500, // …and the hand must have been open this recently
  // Two fingers up (✌) held this long opens the panel menu.
  menuHold: 420,
  menuSelect: 120, // px the hand travels from where the menu opened to pick an item
  menuHint: 42, // px before an item lights up

  // Swiping a hand off the screen: down closes the panel it was on, left
  // minimises it, right opens the split view with it.
  // Tracking often loses a fast hand before it reaches the edge, so a hand that
  // vanishes while moving steadily left, right or down counts as that swipe.
  edgeZoneX: 0.24, // "near the edge": this fraction of the width from a side edge
  edgeZoneY: 0.3, // …or this fraction of the height from the bottom
  edgeSpeed: 420, // px/s towards a side edge when it vanishes near it (at the 1600×900 reference size)
  edgeSpeedFar: 650, // px/s when it vanishes further in
  edgeSpeedDown: 560, // px/s downwards: a hand sinking slowly is getting tired, not swiping
  edgeSpeedDownFar: 900,
  edgeSpeedUp: 560, // px/s upwards, off the top: this one closes the panel, so not too easy
  edgeSpeedUpFar: 900,
  edgeSpeedMax: 5000, // faster than this is the tracker jumping, not a hand moving
  edgeMinMs: 90, // it must have been moving that way for at least this long…
  edgeStepSpeed: 150, // …at no less than this, px/s, from one camera frame to the next
  edgeGoneMs: 130, // unseen this long counts as gone (longer when the camera is slow)
  edgeGoneFarMs: 300, // …and this long when it vanished well inside the screen: it may just be a dropout
  // A hand lying low in the picture (on the desk, on the mouse) is not swiping
  // down: a down swipe has to start from higher up.
  edgeFarY: 0.2, // …at least this fraction of the height above the bottom
  edgeFarMs: 900, // …this recently
  edgeFocusX: 0.12, // a right swipe by a hand that was on no panel takes the lit panel only if it ends this close to the edge
  onFarMs: 600, // a hand lost mid-screen acts on the panel it was on at most this long ago
  focusMs: 180, // a hand resting on a panel this long is "on" that panel
  focusSpeed: 280, // px/s: faster than this is passing over, not resting
  onMs: 1400, // a swipe acts on the panel the hand was on at most this long ago

  // Shrug (both hands out to the sides, palms up) shows the AT A GLANCE overview.
  shrugSpread: 0.3, // hands at least this fraction of the screen width apart
  shrugFlat: 0.8, // how level the hands must be: 1 = within 45° of level, lower = more lenient
  shrugHold: 200, // ms the pose must hold before the overview appears
  shrugRelease: 500, // ms without the pose before it goes away

  // Pinch a panel and let go without dragging it: it becomes the main panel and
  // fills the screen. Pinch the full-screen panel the same way: back to the dashboard.
  placeSlop: 100, // px the palm may drift between pinching and letting go and still be "in place" (1600×900 reference; about 3 cm of hand)
  placeSeenMs: 100, // the pinch must have been watched this long: one garbled camera frame is not a pinch
  placeSeenSlow: 60, // …or this long over at least two camera frames (a quick squeeze on a 15 fps camera is two frames)
  placeCueMs: 160, // after this long in place the panel says what letting go will do
  fullHold: 450, // holding a pinch this long on the full-screen panel sends it back without waiting for the release
  fullQuiet: 700, // after going full screen or back, another pinch can't flip it again for this long

  knobTravel: 440, // px of hand travel (in the panel's own scale) for a knob's full range

  minScale: 0.5, // panel scale limits, relative to its default size
  maxScale: 2.6,
};
