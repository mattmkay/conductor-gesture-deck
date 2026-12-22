# Conductor

A dashboard you drive with your hands, in the style of the gesture interfaces in films like
*Minority Report*. Your webcam watches both hands, a neural network in the browser finds them, and
pinches, swipes and a shrug move, resize, split and tune a wall of panels.

![Conductor: a hand dragging the Wishlists panel across the dashboard](docs/screenshot.jpg)

- **Runs in the browser, on your machine.** Camera frames are analysed locally by
  [MediaPipe](https://ai.google.dev/edge/mediapipe/solutions/vision/gesture_recognizer) and never uploaded.
- **Two hands, no gloves, no depth camera.** An ordinary webcam is enough.
- **Built for unreliable tracking.** Webcams lose hands constantly; most of the work in this project is
  making gestures survive that (see [When tracking drops out](#when-tracking-drops-out)).
- **Mock data.** The deck shows an imaginary game studio running four games at once, and every part of
  managing them. Every game, creator, person and number in it is invented.

Status: an experiment, built in two days. It works well in good light and is honest about when it does not.

## Quick start

You need [Node.js](https://nodejs.org) 20.19 or newer, Chrome or Edge, and a webcam.

```
git clone https://github.com/mattmkay/conductor-gesture-deck.git
cd conductor-gesture-deck
npm install
npm run dev
```

The first `npm run dev` downloads the hand model (8 MB, from Google's MediaPipe model storage) and checks
it against a known checksum. Then open http://localhost:5183, press **ENGAGE** and allow the camera.

- No camera? It falls back to the mouse (see below).
- After the model is downloaded it runs with no internet. Only voice notes need a connection.
- Light matters more than anything else: a camera in dim light halves its frame rate and smears moving
  hands. Put a lamp on your hands.

## Privacy

- **Camera:** analysed in the browser, never uploaded, never stored.
- **Microphone:** only while VOICE NOTE is listening. It uses the browser's speech recognition, which in
  Chrome sends that audio to Google to be transcribed.
- **Session logs:** the dev server writes gesture events and timings to `logs/` on your machine. No images,
  no audio.

## Gestures

| Gesture | Does |
| --- | --- |
| Pinch (thumb + index) a panel and **drag** | move it; it glides to a stop when you let go |
| Pinch a panel and **let go** without dragging (also on a dial you do not turn, or a tab in the stack held for a moment) | that panel becomes the main one: it fills the screen, the others wait, hidden |
| Pinch the full-screen panel and let go (not on a dial or button), or hold the pinch for half a second | it shrinks back to where it was and the dashboard returns |
| Pinch the same panel with both hands | resize it (and rotate, past a small dead zone) |
| Pinch a button, a row or a tile and let go | press it. It does not have to be quick: anything under 1.3 s that is not dragged away counts. A small squeeze is enough: the fingers only have to reopen a little, not spread wide. The button flashes when the press lands |
| Rest a hand on a panel, then swipe it off the **left** edge of the screen (or just towards it, fast) | minimise that panel into a tab in the stack, top left |
| ...off the **top** edge | close that panel (no tab; reopen it from the panel menu) |
| ...off the **right** edge | split view: that panel takes the right half, the left half lists panels to put beside it |
| Swipe off the right edge again, in split view | both panels stack on the right; pick a third for the full-height left side |
| Lower your hands off the **bottom** edge | closes nothing. If exactly one panel is on the screen, that panel goes full screen |
| Pinch and drag a panel in split view onto another | the two swap places |
| Open hand over a panel, then close it into a fist | minimise |
| Pinch a tab in the stack and pull | the panel comes out in your hand; a quick pinch sends it back where it was |
| Two fingers up (✌), held for half a second | panel menu around your hand; move towards a panel to open it there |
| Pinch a dial and slide right/up or left/down | turn it; slow movement is fine, fast movement is coarse; saved when you let go |
| Shrug: both hands out to the sides, fingers pointing outward | AT A GLANCE fills the screen while you hold it; it fades out 500 ms after you stop |

The cursor is the point between your thumb and index fingertip. The panel a hand last rested on has a
brighter frame: that is the one a swipe acts on. The direction of the swipe decides what happens, not which
hand does it, and the edge you are heading for lights up with its label.

**Mouse and keyboard:** drag a panel, wheel = resize, double-click the title bar = minimise, right-click
(or Space) = panel menu, drag a dial. `↓` full screen (again, or `Esc`, to go back), `←` minimise,
`↑` close, `→` split view (each for the panel under the pointer), hold `O` = AT A GLANCE, `R` reset the
desk, `C` minimise everything, `X` minimise the panel under the mouse, `V` camera backdrop, `S` sound,
`F` browser fullscreen.

## Panels

The deck is about running a small studio with a handful of games, and every part of doing that. It is
always "on" one game: quick-pinch a card on GAMES (or a game's row or tab on another panel) and every
per-game panel turns to that game at once.

Each panel is one headline number, one or two graphs and at most one dial, and re-lays itself out for the
shape it is given (free card, tall half-screen, wide strip).

| | Panel | Shows |
| --- | --- | --- |
| 01 | GAMES | one card per game: stage, release, wishlists or revenue, and what is wrong; pinch a card to switch the deck to that game |
| 02 | NEEDS YOU | decisions across all games, one at a time: approve, defer, open the game |
| 03 | NEXT 12 WEEKS | launches, milestones and marketing dates on a timeline you can scrub |
| 04 | PRODUCTION | this game's current milestone, open tasks over time, every milestone on a line, bugs, build and crash rate |
| 05 | WISHLISTS | this game's wishlists week by week with its target on a dial, and every game against its own target |
| 06 | MONEY | this game's budget spent against work done (or revenue once live), and monthly spend against a monthly-budget dial |
| 07 | STUDIO | six studio-wide dials (ad budget, creator budget, wishlist target, freelance budget, hires, cash reserve) and the runway they add up to |
| 08 | GAME TUNER | this game's budgets, target and price on dials, with the split as a ring |
| 09 | HANDS | what the tracker sees |
| 10 | CREATOR REQUESTS | creators asking to work with the studio, best first, with a quality score and big ACCEPT / REJECT buttons |
| 11 | CONTENT REVIEW | the content team's posts one at a time: APPROVE, REJECT, and VOICE NOTE, which writes down what you say and sends it with your verdict |
| 12 | MARKETING | what a wishlist (or a sale) costs for this game, channel by channel, store page visits, and an ad-spend dial that moves the paid-ads row |
| 13 | COMMUNITY | this game's Discord growth, how positive players are, and what they keep bringing up |
| 14 | TEAM | people per game, and everyone's week split by game, with anyone planned over 100% flagged |

**AT A GLANCE** (the shrug overview) shows revenue, wishlists, one tile per game, what is waiting on you,
the next launch and the runway. Turning a dial updates every panel that depends on it at once. Dial
values and the game you were on are kept in the browser (`localStorage`, key `conductor.studio.v1`);
everything else resets on reload.

To put your own games on the deck, edit the `GAMES` list at the top of `src/studio.js` (three to five fit
best) and the `PEOPLE` list under it.

## How it works

```
webcam ─► tracker.js ─► gestures.js ─► workspace.js ─► panels/*.js
          MediaPipe      21 points      panels, stack,   one file
          in WASM/GPU    per hand →     split view,      per panel
                         pinch, fist,   full screen
                         swipe, shrug
```

- `src/tracker.js` runs the MediaPipe Gesture Recognizer on each camera frame and times it.
- `src/gestures.js` turns 21 landmarks per hand into stable hands (identity across dropouts, smoothing)
  and events: pinch start/end, fist, two-fingers, swipe off an edge, shrug.
- `src/workspace.js` owns the panels: grabbing, moving, resizing, the stack, split view, full screen.
- `src/panels/` has one file per panel; `src/charts.js` draws the graphs; `src/knob.js` is the dial.
- `src/studio.js` holds the mock studio (the games are written out by hand, their graphs come from a
  fixed seed) and `src/inbox.js` the two review queues.
- `src/config.js` holds every threshold, with a comment on each.

To add a panel: one file in `src/panels/`, added to the list in `src/main.js`, styles in `src/panels.css`.

## When tracking drops out

In room light the author's webcam delivered about 15 frames a second, and in those sessions 4 pinches in
10 ended because the hand vanished, not because it let go. So:

- **A hand that vanishes while moving is a swipe.** If it had been going left, right, up or down for at
  least about 0.1 s when last seen, that counts as the swipe: at an easy speed near the edge, at a brisker
  one anywhere on screen. Well inside the screen it waits a moment first, in case the hand comes straight
  back. A hand lying low in the picture that slips off the bottom is not a swipe, a one-frame jump of the
  tracker is not one, and a dial dragged along by a swipe goes back to its value.
- **A pinching hand keeps its grip for 0.8 s** while unseen, and carries on when it comes back. If its
  fingers were already opening when it vanished, that was the release.
- **Identities survive.** A hand found again is matched to where the lost one would be by now, and the
  same hand reported twice by the model is one hand.
- **A closing hand often reads as a pinch for a few frames first;** it can still become a fist.
- **The top bar says when tracking is slow, and why:** `CAMERA n FPS · NEEDS MORE LIGHT` when the camera
  is the limit, `TRACKING SLOW · GRAPHICS CARD BUSY` when the model is (something else is using the GPU).

## Sounds

The repository ships no sound files: the author's are cut from commercial sample packs that may not be
redistributed. Without them the deck plays small synthesised beeps. To add your own, see
[`public/sfx/README.md`](public/sfx/README.md). `S` mutes.

## Session logs

Every run writes `logs/<start time>.jsonl`: the camera and model set-up, one `stat` line a second while
hands are in view (detections that saw 0/1/2 hands, time per detection, each hand's state, and every
camera frame of that second as `[ms, hand id, x, y, pinch ratio × 100, flags]`), and every pinch, drop,
press, swipe, minimise, close, full-screen change and error, with the measurements that decided it.
Read this first when a gesture misbehaves: it usually says exactly why.

## Tuning

Everything is in `src/config.js`: how tight a pinch must be to start and how far open to let go, how
long a lost hand keeps its grip, swipe speeds and edge zones, how far a hand may drift and still count as
"in place", hold times, dial travel, and the camera zoom (`reach`: above 1 means you do not have to reach
the edge of the camera's view to reach the edge of the screen).

## Testing

There is no camera in CI, so gestures are tested with simulated hands on a made-up clock, at 15 and 30
camera frames a second: 67 scenarios (pinch-and-let-go, drags, dropouts in the middle of a pinch or
a swipe, glitch frames, button presses, split view, shrug, menu) plus a random-hands fuzz run that looks
for crashes and broken state. Open `http://localhost:5183/?fakecam&auto` in a 1600×900 window and run in
the console:

```js
(await import('/tools/qa.js')).run()                 // { checks, failed, fails }
(await import('/tools/qa.js')).fuzz({ minutes: 3 })  // { problems: [] }
```

`tools/clip.js` looks for text a panel cuts off: it puts every panel full screen, on the desk and in
both split-view slots, for each game in turn, and lists anything that does not fit. Run it the same way:

```js
(await import('/tools/clip.js')).run({ eachGame: true })  // [] when nothing is cut off
```

Simulated hands cannot tell you how a real camera behaves. After a real session, read the log.

URL flags: `?auto` skips the ENGAGE click, `?fakecam` uses a synthetic camera. In the console,
`conductor.sim.feed([{ x, y, pinch, pose, rot }], t)` then `conductor.tick(t, { detect: false })` injects
fake hands on a clock you control.

## How it was built

Conductor was built in two days by [Matt](https://github.com/mattmkay) of Mkay Productions working with
**Claude Fable 5.2** (Anthropic) in [Claude Code](https://claude.com/claude-code). Matt described what he
wanted and tried each version on his webcam; Claude wrote the code, read the session logs from those
tries, and tuned the gestures from what the logs showed. The simulated-hands test suite exists because
Claude cannot wave at a camera. Hand tracking is Google's MediaPipe; the dev server and build are Vite.

## Contributing

Issues, ideas and pull requests are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md) and the
[Code of Conduct](CODE_OF_CONDUCT.md). Security reports: [SECURITY.md](SECURITY.md).

## Licence

[MIT](LICENSE) © 2026 Mkay Productions. Third-party software and assets are listed in
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Not affiliated with or endorsed by *Minority Report*
or its owners.
