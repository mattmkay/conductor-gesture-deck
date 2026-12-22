# Changelog

Notable changes to this project. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Changed

- The deck is now about one small studio running four games, and every part of managing them, instead of
  a publisher with 100. The deck is always on one game; pinching a game's card, row or tab turns every
  per-game panel to it.
- PORTFOLIO became GAMES (a card per game), PIPELINE became PRODUCTION (milestones, tasks, bugs, build),
  TARGETS 2030 became STUDIO (dials that add up to a runway). WISHLISTS and MONEY now show one game.
- The saved-dials key is `conductor.studio.v1`; values saved under the old key are not carried over.

### Fixed

- Text no longer gets cut off when a panel is full screen, in a split-view slot or at its desk size:
  game cards re-stack when they are tall, long names and labels wrap, and narrow panels drop what does
  not fit instead of clipping it.
- Buttons can be pressed by a hand that rests half closed. A press used to need the fingers to spread
  wide before it counted as let go; a small squeeze that relaxes again never did, so the deck saw one
  endless pinch and ignored every press inside it. A pinch is now judged against where the fingers were
  resting just before, and a press ends when they reopen a little. A hand carrying a panel or turning a
  dial still has to open properly to let go.
- A hand that comes into view half closed no longer grabs the panel under it.
- A quick squeeze seen in only two frames of a slow (15 fps) camera now counts as a press.

### Added

- `tools/clip.js`: finds text a panel cuts off, at every size a panel can take and for every game.
- A button flashes when a press lands on it, and stays lit while a pinch is on it.
- The session log records presses that did not land (`tap.miss`) and why.
- MARKETING, COMMUNITY and TEAM panels.
- Game tabs on per-game panels when they are large enough to hit (full screen, tall split slots).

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
