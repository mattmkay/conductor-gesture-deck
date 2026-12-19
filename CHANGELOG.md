# Changelog

Notable changes to this project. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and versions follow [Semantic Versioning](https://semver.org/).

## [0.1.0] - 2026-12-19

First version.

- Two-hand tracking from a webcam in the browser (MediaPipe Gesture Recognizer).
- Gestures: pinch and drag to move, pinch and let go for full screen and back, two-hand resize, fist to
  minimise, two fingers up for the panel menu, shrug for the overview, swipes off the left / top / right
  edges to minimise / close / split, pinch-and-slide dials.
- Handling for lost tracking: a hand that vanishes mid-swipe counts as the swipe, grips survive dropouts.
- Eleven panels on mock data for a game-publishing studio, split view, a stack of minimised panels.
- Voice notes in the content review panel (browser speech recognition).
- Session logs, and a simulated-hands QA suite (`tools/qa.js`).
